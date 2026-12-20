"""Reproducible end-to-end build for Tourism Experience Analytics."""
from pathlib import Path
import json, shutil, sys, platform
import pandas as pd
import numpy as np
import matplotlib
matplotlib.use('Agg')
import matplotlib.pyplot as plt
import seaborn as sns
import joblib
from sklearn.model_selection import train_test_split
from sklearn.compose import ColumnTransformer
from sklearn.preprocessing import OneHotEncoder
from sklearn.pipeline import Pipeline
from sklearn.ensemble import RandomForestRegressor, RandomForestClassifier, HistGradientBoostingRegressor
from sklearn.dummy import DummyRegressor, DummyClassifier
from sklearn.metrics import mean_absolute_error, mean_squared_error, r2_score, accuracy_score, precision_recall_fscore_support, classification_report, confusion_matrix

ROOT=Path(__file__).resolve().parent
sys.path.insert(0,str(ROOT/'app'))
from features import ATTRACTION_GEO_FIX, RATING_CATS, MODE_CATS, NUMS, add_features  # noqa: E402
RAW=ROOT/'data'/'raw'/'Tourism Dataset'; PRO=ROOT/'data'/'processed'; REP=ROOT/'reports'; MOD=ROOT/'models'
for d in [PRO,REP/'data_understanding',REP/'data_quality',REP/'eda'/'figures',REP/'regression'/'figures',REP/'classification',MOD/'regression',MOD/'classification',MOD/'recommendation',ROOT/'notebooks']:
    d.mkdir(parents=True,exist_ok=True)
SEED=42

def read(name, sub=''):
    return pd.read_excel(RAW/sub/f'{name}.xlsx')
def dump(obj,path):
    with open(path,'w',encoding='utf-8') as f: json.dump(obj,f,indent=2,default=str)
def safe_name(s): return str(s).lower().replace(' ','_')

def audit(tables):
    rows=[]; details={}
    for n,df in tables.items():
        key=df.columns[0]
        info={'shape':list(df.shape),'columns':list(df.columns),'dtypes':{c:str(t) for c,t in df.dtypes.items()},'missing':df.isna().sum().to_dict(),'duplicates':int(df.duplicated().sum()),'key':key,'key_unique':bool(df[key].is_unique),'unique':df.nunique(dropna=False).to_dict()}
        details[n]=info
        rows.append({'dataset':n,'rows':len(df),'columns':len(df.columns),'duplicate_rows':info['duplicates'],'key':key,'key_unique':info['key_unique'],'missing_cells':int(df.isna().sum().sum())})
    pd.DataFrame(rows).to_csv(REP/'data_understanding'/'dataset_audit_summary.csv',index=False)
    dump(details,REP/'data_understanding'/'dataset_profiles.json')

def fk_report(t):
    checks=[('transaction','UserId','user','UserId'),('transaction','AttractionId','item','AttractionId'),('transaction','VisitMode','mode','VisitModeId'),('user','CityId','city','CityId'),('user','CountryId','country','CountryId'),('user','RegionId','region','RegionId'),('user','ContinentId','continent','ContinentId'),('city','CountryId','country','CountryId'),('country','RegionId','region','RegionId'),('region','ContinentId','continent','ContinentId'),('item','AttractionTypeId','type','AttractionTypeId'),('item','AttractionCityId','city','CityId')]
    out=[]
    for a,ak,b,bk in checks:
        missing=~t[a][ak].isin(t[b][bk])
        out.append({'relationship':f'{a}.{ak} -> {b}.{bk}','orphan_rows':int(missing.sum()),'valid':bool(not missing.any())})
    pd.DataFrame(out).to_csv(REP/'data_understanding'/'foreign_key_validation.csv',index=False)

def clean(tables):
    log=[]; cleaned={}
    for n,df in tables.items():
        before=len(df); x=df.copy(); x.columns=[c.strip() for c in x.columns]
        # Only remove exact duplicate rows: documented, lossless deduplication.
        x=x.drop_duplicates().copy()
        cleaned[n]=x
        log.append({'dataset':n,'before_rows':before,'after_rows':len(x),'rows_affected':before-len(x),'reason':'Removed exact duplicate records only' if before!=len(x) else 'No rows removed'})
        x.to_csv(PRO/f'{n}_clean.csv',index=False)
    pd.DataFrame(log).to_csv(REP/'data_quality'/'cleaning_log.csv',index=False)
    return cleaned

def integrate(t):
    tx=t['transaction'].copy()
    # Transactions store the visit-mode key; expose the human-readable label for analysis and classification.
    if pd.api.types.is_numeric_dtype(tx['VisitMode']):
        tx=tx.merge(t['mode'][['VisitModeId','VisitMode']].rename(columns={'VisitMode':'VisitModeLabel'}),left_on='VisitMode',right_on='VisitModeId',how='left')
        tx['VisitMode']=tx['VisitModeLabel']
        tx=tx.drop(columns=['VisitModeId','VisitModeLabel'])
    # User geography
    uc=t['city'].rename(columns={'CityId':'UserCityId','CityName':'UserCity','CountryId':'UserCityCountryId'})[['UserCityId','UserCity','UserCityCountryId']]
    countries=t['country'][['CountryId','Country','RegionId']].rename(columns={'Country':'UserCountry','RegionId':'UserRegionLookupId'})
    regions=t['region'][['RegionId','Region','ContinentId']].rename(columns={'RegionId':'UserRegionLookupId','Region':'UserRegion','ContinentId':'UserContinentLookupId'})
    continents=t['continent'].rename(columns={'ContinentId':'UserContinentLookupId','Continent':'UserContinent'})
    u=t['user'].merge(uc,left_on='CityId',right_on='UserCityId',how='left').merge(countries,on='CountryId',how='left').merge(regions,on='UserRegionLookupId',how='left').merge(continents,on='UserContinentLookupId',how='left')
    u=u[['UserId','UserCity','UserCountry','UserRegion','UserContinent']]
    # Attraction geography
    ac=t['city'].rename(columns={'CityId':'AttractionCityId','CityName':'AttractionCity','CountryId':'AttractionCountryId'})[['AttractionCityId','AttractionCity','AttractionCountryId']]
    i=t['item'].merge(t['type'],on='AttractionTypeId',how='left').merge(ac,on='AttractionCityId',how='left').merge(t['country'][['CountryId','Country','RegionId']],left_on='AttractionCountryId',right_on='CountryId',how='left').merge(t['region'][['RegionId','Region','ContinentId']],on='RegionId',how='left').merge(t['continent'],on='ContinentId',how='left')
    # Item.AttractionCityId does not follow City-table numbering: use the real locations from the addresses.
    fix=i['AttractionCityId'].map(ATTRACTION_GEO_FIX); known=fix.notna()
    for k,col in enumerate(['AttractionCity','Country','Region','Continent']): i.loc[known,col]=fix[known].str[k]
    i=i.rename(columns={'Country':'AttractionCountry','Region':'AttractionRegion','Continent':'AttractionContinent'})[['AttractionId','Attraction','AttractionType','AttractionCity','AttractionCountry','AttractionRegion','AttractionContinent','AttractionAddress']]
    master=tx.merge(u,on='UserId',how='left',validate='many_to_one').merge(i,on='AttractionId',how='left',validate='many_to_one')
    master.to_csv(PRO/'master_dataset.csv',index=False)
    pd.DataFrame([{'column':c,'description':('Visit rating target (1 to 5)' if c=='Rating' else 'Visit-mode classification target' if c=='VisitMode' else 'Integrated tourism field')} for c in master.columns]).to_csv(PRO/'data_dictionary.csv',index=False)
    dump({'transaction_rows_before':len(tx),'master_rows':len(master),'row_multiplication':len(master)-len(tx),'duplicate_rows':int(master.duplicated().sum()),'missing_by_column':master.isna().sum().to_dict()},REP/'data_quality'/'master_validation.json')
    return master

def eda(m):
    sns.set_theme(style='whitegrid')
    charts=[('visits_by_year',m['VisitYear'].value_counts().sort_index(),'Visits by year'),('visit_mode_distribution',m['VisitMode'].value_counts(),'Visit mode distribution'),('rating_distribution',m['Rating'].value_counts().sort_index(),'Rating distribution'),('top_attractions',m['Attraction'].value_counts().head(15).sort_values(),'Most visited attractions'),('attraction_type_popularity',m['AttractionType'].value_counts().head(15).sort_values(),'Attraction type popularity')]
    for fn,s,title in charts:
        plt.figure(figsize=(10,5)); s.plot(kind='barh' if fn in ['top_attractions','attraction_type_popularity'] else 'bar',color='#147d8a'); plt.title(title); plt.ylabel('Visits' if 'rating' not in fn else 'Count'); plt.tight_layout(); plt.savefig(REP/'eda'/'figures'/f'{fn}.png',dpi=150); plt.close()
    summary=m.groupby('Attraction',dropna=False).agg(visits=('TransactionId','size'),average_rating=('Rating','mean')).sort_values('visits',ascending=False)
    summary.head(30).to_csv(REP/'eda'/'attraction_summary.csv')
    insights=business_insights(m)
    dump(insights,REP/'eda'/'business_insights.json')

def business_insights(m):
    """Data-driven insights: every evidence line is computed from the master dataset."""
    n=len(m); top=m.Attraction.value_counts(); top3=top.head(3)
    by_type=m.groupby('AttractionType').Rating.agg(['mean','size']); by_type=by_type[by_type['size']>=200].sort_values('mean')
    countries=m.UserCountry.value_counts(); months=m.VisitMonth.value_counts().sort_index()
    modes=m.VisitMode.value_counts(normalize=True); visits_per_user=m.groupby('UserId').size()
    month_name=lambda x: pd.Timestamp(2000,int(x),1).strftime('%B')
    return [
        {'observation':'Demand is highly concentrated on a few attractions',
         'evidence':f"The top 3 attractions ({', '.join(top3.index)}) receive {top3.sum()/n:.1%} of all {n:,} visits.",
         'business_implication':'Popularity is a safe cold-start signal, but promoting lesser-known sites would spread visitor load.'},
        {'observation':'Visitors are largely satisfied',
         'evidence':f"Average rating {m.Rating.mean():.2f}/5; {(m.Rating>=4).mean():.1%} of ratings are 4-5 and {(m.Rating<=2).mean():.1%} are 1-2. Lowest-rated type: {by_type.index[0]} ({by_type['mean'].iloc[0]:.2f}).",
         'business_implication':'Focus quality actions on the lowest-rated attraction types rather than on overall satisfaction.'},
        {'observation':'A few origin markets dominate',
         'evidence':f"{countries.index[0]} ({countries.iloc[0]/n:.1%}), {countries.index[1]} ({countries.iloc[1]/n:.1%}) and {countries.index[2]} ({countries.iloc[2]/n:.1%}) generate {countries.head(3).sum()/n:.1%} of visits.",
         'business_implication':'Target marketing budgets and language support at these markets first.'},
        {'observation':'Visits are seasonal',
         'evidence':f"Peak month: {month_name(months.idxmax())} ({months.max():,} visits); lowest: {month_name(months.idxmin())} ({months.min():,}).",
         'business_implication':'Plan staffing and pricing around the peak, and run promotions in the low season.'},
        {'observation':'Couples and families are the core segments',
         'evidence':', '.join(f"{k} {v:.1%}" for k,v in modes.items())+'.',
         'business_implication':'Design offers for couples and families; Business travel is too rare to model reliably.'},
        {'observation':'Most visitors appear only once',
         'evidence':f"{(visits_per_user==1).mean():.1%} of {len(visits_per_user):,} visitors have a single recorded visit; {(visits_per_user>1).mean():.1%} return.",
         'business_implication':'Personalised models only help returning visitors; new visitors need popularity-based recommendations.'},
    ]

TEST_FROM_YEAR=2018  # temporal split: train on visits before 2018, test on 2018 onwards
def temporal_split(f): return f[f.VisitYear<TEST_FROM_YEAR], f[f.VisitYear>=TEST_FROM_YEAR]
def make_pipeline(model,cats,nums):
    return Pipeline([('preprocessing',ColumnTransformer([('categorical',OneHotEncoder(handle_unknown='ignore'),cats),('numeric','passthrough',nums)])),('model',model)])
def model_frame(m):
    f=add_features(m)
    for c in set(RATING_CATS+MODE_CATS+FEATURES)-{'VisitYear','VisitMonth'}: f[c]=f[c].fillna('Unknown').astype(str)
    return f
def oversample(X,y):
    """Random oversampling of minority classes, applied to training data only."""
    rng=np.random.default_rng(SEED); counts=y.value_counts(); idx=[]
    for cls,n in counts.items(): idx.extend(rng.choice(y.index[y==cls],counts.max(),replace=n<counts.max()))
    return X.loc[idx],y.loc[idx]

FEATURES=['VisitYear','VisitMonth','UserContinent','UserRegion','UserCountry','UserCity','AttractionType','AttractionCity','AttractionCountry','AttractionRegion','AttractionContinent']
def prep_pipeline(model):
    cats=[c for c in FEATURES if c not in ['VisitYear','VisitMonth']]
    return Pipeline([('preprocessing',ColumnTransformer([('categorical',OneHotEncoder(handle_unknown='ignore'),cats),('numeric','passthrough',['VisitYear','VisitMonth'])])),('model',model)])
ORIGINAL_CATS=[c for c in FEATURES if c not in ['VisitYear','VisitMonth']]
def rf_reg(): return RandomForestRegressor(n_estimators=60,min_samples_leaf=2,random_state=SEED,n_jobs=-1)
def rf_clf(): return RandomForestClassifier(n_estimators=60,min_samples_leaf=2,class_weight='balanced',random_state=SEED,n_jobs=-1)
def split_info(tr,te): return {'split':f'temporal: train VisitYear<{TEST_FROM_YEAR} ({len(tr):,} rows), test VisitYear>={TEST_FROM_YEAR} ({len(te):,} rows)','deployment':'selected model refit on all visits after evaluation'}
def regression(f):
    tr,te=temporal_split(f); y='Rating'
    candidates={'baseline_mean':(DummyRegressor(strategy='mean'),ORIGINAL_CATS,['VisitYear','VisitMonth']),
                'rf_original_features':(rf_reg(),ORIGINAL_CATS,['VisitYear','VisitMonth']),
                'rf_improved_features':(rf_reg(),RATING_CATS,NUMS)}
    results=[]
    for n,(model,cats,nums) in candidates.items():
        p=make_pipeline(model,cats,nums); p.fit(tr[cats+nums],tr[y]); pred=np.clip(p.predict(te[cats+nums]),1,5)
        results.append({'model':n,'MAE':mean_absolute_error(te[y],pred),'MSE':mean_squared_error(te[y],pred),'RMSE':mean_squared_error(te[y],pred)**.5,'R2':r2_score(te[y],pred)})
        print(f'  regression {n}: R2={results[-1]["R2"]:.3f}')
    res=pd.DataFrame(results).sort_values('RMSE'); res.to_csv(REP/'regression'/'model_comparison.csv',index=False)
    best='rf_improved_features'; final=make_pipeline(rf_reg(),RATING_CATS,NUMS).fit(f[RATING_CATS+NUMS],f[y])
    joblib.dump(final,MOD/'regression'/'rating_model.pkl',compress=3)
    metrics=res.set_index('model').loc[best].to_dict()
    dump({'selected_model':best,'categorical_features':RATING_CATS,'numeric_features':NUMS,'target':'Rating','random_state':SEED,**split_info(tr,te),'metrics':metrics,'application_prediction_behavior':'Clip output to the valid 1 to 5 rating range.'},MOD/'regression'/'model_metadata.json'); dump({'model':best,**metrics},REP/'regression'/'metrics.json')
def classification(f):
    tr,te=temporal_split(f); y='VisitMode'
    candidates={'baseline_most_frequent':(DummyClassifier(strategy='most_frequent'),ORIGINAL_CATS,['VisitYear','VisitMonth'],False),
                'rf_original_features':(rf_clf(),ORIGINAL_CATS,['VisitYear','VisitMonth'],False),
                'rf_improved_features':(rf_clf(),MODE_CATS,NUMS,False),
                'rf_improved_oversampled':(rf_clf(),MODE_CATS,NUMS,True)}
    results=[]; preds={}
    for n,(model,cats,nums,over) in candidates.items():
        X,Y=(oversample(tr[cats+nums],tr[y]) if over else (tr[cats+nums],tr[y]))
        p=make_pipeline(model,cats,nums); p.fit(X,Y); pr=p.predict(te[cats+nums]); preds[n]=pr
        prec,rec,f1,_=precision_recall_fscore_support(te[y],pr,average='macro',zero_division=0)
        results.append({'model':n,'accuracy':accuracy_score(te[y],pr),'macro_precision':prec,'macro_recall':rec,'macro_f1':f1})
        print(f'  classification {n}: macro_f1={f1:.3f}')
    res=pd.DataFrame(results).sort_values('macro_f1',ascending=False); res.to_csv(REP/'classification'/'model_comparison.csv',index=False)
    best=res[res.model.str.startswith('rf_improved')].iloc[0]['model']; over=candidates[best][3]
    X,Y=(oversample(f[MODE_CATS+NUMS],f[y]) if over else (f[MODE_CATS+NUMS],f[y]))
    final=make_pipeline(rf_clf(),MODE_CATS,NUMS).fit(X,Y); joblib.dump(final,MOD/'classification'/'visit_mode_model.pkl',compress=3)
    pr=preds[best]; labels=sorted(f[y].unique())
    pd.DataFrame(classification_report(te[y],pr,output_dict=True,zero_division=0)).T.to_csv(REP/'classification'/'classification_report.csv')
    cm=confusion_matrix(te[y],pr,labels=labels); plt.figure(figsize=(7,6)); sns.heatmap(cm,annot=True,fmt='d',xticklabels=labels,yticklabels=labels,cmap='Blues'); plt.xlabel('Predicted'); plt.ylabel('Actual'); plt.tight_layout(); plt.savefig(REP/'classification'/'confusion_matrix.png',dpi=150); plt.close()
    metrics=res.set_index('model').loc[best].to_dict()
    dump({'selected_model':best,'categorical_features':MODE_CATS,'numeric_features':NUMS,'target':'VisitMode','random_state':SEED,**split_info(tr,te),'oversampling':bool(over),'metrics':metrics},MOD/'classification'/'model_metadata.json'); dump({'model':best,**metrics},REP/'classification'/'metrics.json')
def recommendations(m):
    a=m.groupby(['AttractionId','Attraction','AttractionType','AttractionCity','AttractionCountry'],dropna=False).agg(interactions=('TransactionId','size'),mean_rating=('Rating','mean')).reset_index(); global_mean=m.Rating.mean(); min_int=max(3,int(a.interactions.quantile(.5))); a['recommendation_score']=(a['interactions']/(a['interactions']+min_int)*a['mean_rating']+min_int/(a['interactions']+min_int)*global_mean); a['reason']='Popularity and smoothed average rating'; a.sort_values('recommendation_score',ascending=False).to_csv(MOD/'recommendation'/'popular_recommendations.csv',index=False)
    content=m[['AttractionId','Attraction','AttractionType','AttractionCity','AttractionCountry']].drop_duplicates(); content.to_csv(MOD/'recommendation'/'attraction_catalog.csv',index=False)
    n_users=m.UserId.nunique(); n_items=m.AttractionId.nunique(); n_int=len(m); sparsity=1-n_int/(n_users*n_items); dump({'approach':'Co-visits (item-to-item collaborative filtering, app/recommender.py), shrunk towards popularity because interactions are sparse.','users':int(n_users),'attractions':int(n_items),'interactions':int(n_int),'sparsity':float(sparsity),'cold_start':'Return ranked popularity list and optionally filter by attraction type or location.','offline_evaluation':'scripts/evaluate_recommendations.py hides each visitor\'s last new attraction; results in reports/recommendation/. Order within a month follows TransactionId.'},MOD/'recommendation'/'metadata.json')
def notebooks():
    try: import nbformat
    except ImportError: return
    names=['01_Data_Understanding','02_Data_Cleaning_Preprocessing','03_Data_Integration','04_EDA_Visualization','05_Regression_Rating_Prediction','06_Classification_Visit_Mode','07_Recommendation_System']
    for idx,n in enumerate(names,1):
        if (ROOT/'notebooks'/f'{n}.ipynb').exists(): continue  # never overwrite hand-edited notebooks
        nb=nbformat.v4.new_notebook(); nb.cells=[nbformat.v4.new_markdown_cell(f'# {n.replace("_"," ")}\n\n**Input:** saved project data.  \n**Processing:** reproducible stage implemented in `run_pipeline.py`.  \n**Output:** shared project artifacts.  \n**Next dependency:** next numbered notebook or Streamlit app.'),nbformat.v4.new_code_cell("# Run from project root to reproduce all stages\n!python run_pipeline.py")]; nbformat.write(nb,ROOT/'notebooks'/f'{n}.ipynb')
SOURCE_TABLES=['transaction','user','city','country','region','continent','mode','type','item']
def main():
    if not RAW.exists():
        print(f'Raw Excel folder not found ({RAW}): rebuilding from the cleaned tables in data/processed/.')
        master=integrate({n:pd.read_csv(PRO/f'{n}_clean.csv') for n in SOURCE_TABLES}); return build(master)
    tables={n:read(src,sub) for n,src,sub in [('transaction','Transaction',''),('user','User',''),('city','City',''),('country','Country',''),('region','Region',''),('continent','Continent',''),('mode','Mode',''),('type','Type',''),('item','Item',''),('updated_item','Updated_Item','Additional_Data_for_Attraction_Sites')]}
    audit(tables); fk_report(tables)
    # Updated item compatibility is reported, never merged automatically.
    primary=tables['item']; updated=tables['updated_item']; dump({'item_shape':list(primary.shape),'updated_item_shape':list(updated.shape),'same_columns':list(primary.columns)==list(updated.columns),'shared_attraction_ids':int(primary.AttractionId.isin(updated.AttractionId).sum()),'decision':'Updated_Item is retained as a separate supplemental source and is not merged automatically.'},REP/'data_understanding'/'updated_item_assessment.json')
    clean_tables=clean({k:v for k,v in tables.items() if k!='updated_item'}); master=integrate(clean_tables); build(master)
def build(master):
    print('EDA and insights'); eda(master)
    f=model_frame(master)
    print('Rating regression'); regression(f)
    print('Visit-mode classification'); classification(f)
    print('Recommendations'); recommendations(master); notebooks()
    dump({'python':sys.version,'platform':platform.platform(),'pandas':pd.__version__,'numpy':np.__version__,'random_state':SEED},REP/'reproducibility.json')
if __name__=='__main__': main()
