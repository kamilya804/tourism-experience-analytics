# Résumé

**TourEx : plateforme décisionnelle et collaborative au service de l'étudiant voyageur**

## 1. Le point de départ

Étudiants à petit budget, nous ne savons pas quel lieu vaut le déplacement ni avec qui partir. L'information existe, mais elle est éparpillée entre avis, forums et réseaux sociaux.

**Question centrale :** comment transformer un grand historique de visites en une plateforme qui aide l'étudiant à choisir des lieux fiables et à ne pas voyager seul, tout en aidant le gestionnaire à améliorer l'expérience ?

**Les données :** 52 930 visites réelles, 33 530 voyageurs, 153 pays d'origine et 30 attractions en Indonésie, de 2013 à 2022.

**Pourquoi l'Indonésie ?** Il n'existe pas de jeu public équivalent sur les étudiants marocains. Ces données servent donc à valider la méthode, avant de viser le Maroc.

**Où est l'étudiant dans les données ?** Il n'y a pas de colonne « étudiant ». Nous avons choisi le profil le plus proche : les voyageurs venus entre amis ou en solo, soit 15 470 visites (29 %).

## 2. L'architecture

```text
Fichiers Excel / CSV (9 tables)
        │
        ▼
Pipeline Python ◄── OpenStreetMap (coordonnées des pays)
contrôle, jointures, modèles
        │
        ▼
MongoDB Atlas (cloud, Paris)
tourism_dataset + tourism_analytics
        │
        ▼
Serveur TanStack Start ◄──► IA sur Hugging Face
validation et requêtes      guide + planificateur
        │
        ▼
Navigateur (React 19)
tableau de bord, rapports, carte, messagerie, chat
```

**La règle clé :** le navigateur ne parle jamais directement à la base ni à l'IA. Tout passe par le serveur, qui vérifie les entrées et garde la chaîne de connexion secrète.

| Besoin | Technologie | Pourquoi |
|---|---|---|
| Base de données | MongoDB Atlas | Documents JSON, agrégations puissantes |
| Préparation | Python, pandas, scikit-learn | Standard de l'analyse de données |
| Site web | React, TanStack Start | Interface et serveur dans un même projet |
| Validation | Zod, TypeScript | Chaque entrée est vérifiée |
| Carte | Leaflet, OpenStreetMap | Libre et gratuit |
| IA | FastAPI, Gemini, ChromaDB | Services séparés du site |

## 3. Les données

### Le schéma en étoile (en flocon, plus précisément)

- **Table de faits `transaction` :** une ligne par visite, avec une seule mesure, la note de 1 à 5. Le mois et l'année y sont gardés directement.
- **Dimensions :** voyageur, attraction et mode de visite. La géographie forme une hiérarchie : ville → pays → région → continent. C'est elle qui donne la forme de flocon.

Chaque question revient à croiser les notes ou le nombre de visites avec une ou plusieurs dimensions. Par exemple : « Quelle note les amis et les solos donnent-ils à chaque plage ? »

### La qualité

Aucun doublon, aucune ligne supprimée, et toujours 52 930 lignes après les jointures. Il manque seulement la ville du voyageur sur 8 lignes.

### Les deux bases MongoDB Atlas

- **`tourism_dataset` :** les tables d'origine, reliées entre elles.
- **`tourism_analytics` :** la base du site. Chaque visite est un document complet, donc sans jointure à faire :

```json
{
  "user": { "country": "Australia" },
  "attraction": { "name": "Sacred Monkey Forest Sanctuary" },
  "visit": { "year": 2016, "month": 2, "mode": "Solo" },
  "rating": 4
}
```

| Collection | Contenu |
|---|---|
| `visits` | Les visites notées, avec voyageur et attraction |
| `users` | Les voyageurs et leur localisation |
| `attractions` | Les 30 attractions et leurs statistiques |
| `events` | Les événements de groupe |
| `messages` | Les annonces du tableau de bord |
| `conversations`, `direct_messages` | La messagerie entre voyageurs |
| `countries`, `cities` | Les coordonnées pour la carte |

Des **index** accélèrent les recherches fréquentes.

## 4. Les modules

- **Tableau de bord :** une seule requête résume les 52 930 visites. Les alertes sont automatiques, par exemple pour un lieu très visité mais noté sous 3,7.
- **Rapports :** des filtres croisés comme dans Power BI, une comparaison avec l'année précédente et un lien partageable. Une note basée sur moins de 50 visites est masquée.
- **Carte :** un point par pays, dont la taille montre les visites et la couleur la satisfaction. La note est ajustée pour qu'un pays avec un seul avis 5/5 ne passe pas en tête.
- **Messagerie :** on voit le profil de l'autre et les attractions visitées en commun, pour juger si son avis nous correspond.
- **Événements :** des sorties de groupe, pour partager les frais et ne pas partir seul.

## 5. L'intelligence artificielle

- **Guide culturel (RAG) :** il cherche les 3 extraits les plus proches de la question dans ChromaDB, puis Gemini rédige la réponse à partir de ces extraits. Il accepte la voix et répond aussi en audio.
- **Planificateur :** il crée un itinéraire jour par jour selon la durée, le budget et les goûts, en texte, audio et PDF.
- **Modèles prédictifs :** ils sont entraînés sur les visites d'avant 2018 et testés sur 2018-2022. Les résultats sont limités : il vaut mieux montrer l'avis réel de voyageurs semblables qu'une note prédite peu fiable.

## 6. Ce que les données révèlent

**La moyenne cache la vérité :** la note générale est de 4,16/5, mais les écarts sont forts dès qu'on regarde notre profil.

| Constat | Action |
|---|---|
| Kuta Beach : 21,3 % de déçus chez les amis et solos | Aborder avec prudence |
| Bromo : 0,5 % de déçus pour le même profil, mais peu visité | Pépite à découvrir |
| 3 attractions = 48,1 % des visites | Mieux répartir les flux |
| Pic en août | Réserver tôt ou partir hors saison |
| 68 % des voyageurs n'ont qu'une visite | Créer une communauté |

## 7. Limites et suite

- **Limites :** pas de données sur la sécurité ni sur l'affluence, une seule destination, et des premiers messages et événements créés pour la démonstration.
- **Suite :** données marocaines (Chefchaouen, Merzouga, Agadir), comptes utilisateurs, notifications en temps réel et recommandations personnalisées.

## 8. La puissance du projet

TourEx relie toute la chaîne : **donnée brute → base cloud → analyse → décision → échange entre voyageurs**.

Il sert deux publics : l'étudiant choisit mieux, et le gestionnaire voit quoi améliorer. Sa structure (un voyageur, un lieu, une date, un mode, une note) n'a rien de propre à l'Indonésie : avec des avis marocains, la même plateforme est prévue pour fonctionner sans changer le code.

> **À retenir :** TourEx ne dit pas seulement quel lieu est connu, il montre ce que des voyageurs comme nous y ont vraiment vécu.
