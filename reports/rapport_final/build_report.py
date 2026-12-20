"""Build the final project report (LaTeX-like academic layout) with ReportLab.

    .venv/Scripts/python.exe reports/rapport_final/build_report.py

Output: reports/rapport_final/Rapport_TourEx_ENSA_Kenitra.pdf
Logos: put the school logos in reports/logos/ as ensa_kenitra.(png|jpg) and
universite_ibn_tofail.(png|jpg); until then the cover shows labelled frames.
Figures come from reports/rapport_final/captures/ and the other reports/ folders.
"""
from pathlib import Path

from reportlab.graphics.shapes import Drawing, Line, Polygon, Rect, String
from reportlab.lib import colors
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY, TA_LEFT
from reportlab.lib.pagesizes import A4
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import cm
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (
    BaseDocTemplate, CondPageBreak, Flowable, Frame, HRFlowable, Image, KeepTogether, NextPageTemplate,
    PageBreak, PageTemplate, Paragraph, Spacer, Table, TableStyle,
)
from reportlab.platypus.tableofcontents import TableOfContents
from reportlab.lib.utils import ImageReader

ROOT = Path(__file__).resolve().parents[2]
HERE = Path(__file__).resolve().parent
CAP = HERE / "captures"
OUT = HERE / "Rapport_TourEx_ENSA_Kenitra.pdf"

# ---- Fonts: Palatino, the classic alternative to Computer Modern in LaTeX (mathpazo) ----------
FONTS = Path("C:/Windows/Fonts")
for name, file in [("Pal", "pala.ttf"), ("Pal-B", "palab.ttf"), ("Pal-I", "palai.ttf"), ("Pal-BI", "palabi.ttf")]:
    pdfmetrics.registerFont(TTFont(name, str(FONTS / file)))
pdfmetrics.registerFontFamily("Pal", normal="Pal", bold="Pal-B", italic="Pal-I", boldItalic="Pal-BI")
pdfmetrics.registerFont(TTFont("Mono", str(FONTS / "consola.ttf")))

BLUE = colors.HexColor("#1a1aff")  # \color{blue} of the model's title
GREY = colors.HexColor("#555555")
PAGE_W, PAGE_H = A4
LM = RM = 2.6 * cm
TM, BM = 2.6 * cm, 2.4 * cm
TEXT_W = PAGE_W - LM - RM

S = {
    "body": ParagraphStyle("body", fontName="Pal", fontSize=11, leading=15.2, alignment=TA_JUSTIFY, spaceAfter=7, firstLineIndent=0),
    "center": ParagraphStyle("center", fontName="Pal", fontSize=11, leading=15, alignment=TA_CENTER),
    "bullet": ParagraphStyle("bullet", fontName="Pal", fontSize=11, leading=15, alignment=TA_JUSTIFY, leftIndent=18, bulletIndent=6, spaceAfter=3),
    "chapnum": ParagraphStyle("chapnum", fontName="Pal-B", fontSize=20, leading=26, spaceBefore=40, spaceAfter=6),
    "chap": ParagraphStyle("chap", fontName="Pal-B", fontSize=25, leading=31, spaceAfter=26),
    "h1": ParagraphStyle("h1", fontName="Pal-B", fontSize=14.5, leading=19, spaceBefore=16, spaceAfter=7),
    "h2": ParagraphStyle("h2", fontName="Pal-B", fontSize=12, leading=16, spaceBefore=11, spaceAfter=5),
    "caption": ParagraphStyle("caption", fontName="Pal", fontSize=9.6, leading=12.5, alignment=TA_CENTER, spaceBefore=4, spaceAfter=12, textColor=colors.black),
    "code": ParagraphStyle("code", fontName="Mono", fontSize=8.6, leading=11.2, leftIndent=10, textColor=colors.HexColor("#222222")),
    "cell": ParagraphStyle("cell", fontName="Pal", fontSize=9.6, leading=12.4),
    "cellb": ParagraphStyle("cellb", fontName="Pal-B", fontSize=9.6, leading=12.4),
    "toc_title": ParagraphStyle("toc_title", fontName="Pal-B", fontSize=25, leading=31, spaceBefore=30, spaceAfter=28),
}

TOC_STYLES = [
    ParagraphStyle("toc0", fontName="Pal-B", fontSize=11, leading=15, spaceBefore=9),
    ParagraphStyle("toc1", fontName="Pal", fontSize=10.5, leading=14, leftIndent=18),
    ParagraphStyle("toc2", fontName="Pal", fontSize=10.5, leading=14, leftIndent=42),
]


def esc(t):
    return t.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


# ---- Numbering, TOC and list of figures ---------------------------------------------------------
class Counter:
    chapter = 0
    section = 0
    sub = 0
    figure = 0
    table = 0


class Heading(Paragraph):
    """A paragraph registered in the table of contents (and as a PDF bookmark)."""

    def __init__(self, text, style, level, toc_text=None):
        super().__init__(text, style)
        self.level = level
        self.toc_text = toc_text or text


class FigureEntry(Flowable):
    """Invisible marker registering a figure caption in the list of figures."""

    def __init__(self, text):
        super().__init__()
        self.text = text
        self.width = self.height = 0

    def draw(self):
        pass


class ReportDoc(BaseDocTemplate):
    def __init__(self, path):
        super().__init__(str(path), pagesize=A4, leftMargin=LM, rightMargin=RM, topMargin=TM, bottomMargin=BM,
                         title="TourEx : plateforme décisionnelle et collaborative au service de l'étudiant voyageur",
                         author="ENSA Kénitra", subject="Rapport de projet")
        frame = Frame(LM, BM, TEXT_W, PAGE_H - TM - BM, id="f", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
        self.addPageTemplates([
            PageTemplate("cover", [frame], onPage=lambda c, d: None),
            PageTemplate("front", [frame], onPage=self.front_page),
            PageTemplate("main", [frame], onPage=self.main_page, onPageEnd=self.main_page_end),
        ])
        self.current_chapter = ""
        self.front_offset = 0
        self.main_start = None
        self._n = 0

    def handle_documentBegin(self):
        self.main_start = None
        self.current_chapter = ""
        self._n = 0
        self._chapter_page = False
        super().handle_documentBegin()

    def front_page(self, c, d):
        roman = ["i", "ii", "iii", "iv", "v", "vi", "vii", "viii", "ix", "x"]
        c.setFont("Pal", 10)
        c.drawCentredString(PAGE_W / 2, 1.4 * cm, roman[min(d.page - 2, 9)])

    def main_page(self, c, d):
        if self.main_start is None:
            self.main_start = d.page
        c.setFont("Pal", 10)
        c.drawCentredString(PAGE_W / 2, 1.4 * cm, str(d.page - self.main_start + 1))

    def main_page_end(self, c, d):
        # drawn at the end of the page, once we know whether a chapter opened on it
        if not self._chapter_page and self.current_chapter:
            c.setFont("Pal-I", 9.5)
            c.drawString(LM, PAGE_H - 1.6 * cm, self.current_chapter.replace("&nbsp;", " "))
            c.setLineWidth(1.3)
            c.line(LM, PAGE_H - 1.8 * cm, PAGE_W - RM, PAGE_H - 1.8 * cm)
        self._chapter_page = False

    def page_label(self):
        return self.page - (self.main_start or 1) + 1

    def afterFlowable(self, f):
        if isinstance(f, Heading):
            self._n += 1
            key = f"h{self._n}"
            self.canv.bookmarkPage(key)
            self.canv.addOutlineEntry(f.toc_text.replace("&nbsp;", " "), key, level=f.level, closed=f.level > 0)
            self.notify("TOCEntry", (f.level, f.toc_text, self.page_label(), key))
            if f.level == 0:
                self._chapter_page = True
                self.current_chapter = f.toc_text
        elif isinstance(f, FigureEntry):
            self._n += 1
            key = f"f{self._n}"
            self.canv.bookmarkPage(key)
            self.notify("FigEntry", (0, f.text, self.page_label(), key))


class FigureList(TableOfContents):
    def notify(self, kind, stuff):
        if kind == "FigEntry":
            self.addEntry(*stuff)


def make_toc(fig=False):
    toc = FigureList() if fig else TableOfContents()
    toc.levelStyles = [ParagraphStyle("lof", fontName="Pal", fontSize=10.3, leading=14, leftIndent=0)] if fig else TOC_STYLES
    toc.dotsMinLevel = 0 if fig else 1
    return toc


# ---- Content helpers ----------------------------------------------------------------------------
story = []


def p(text):
    story.append(Paragraph(text, S["body"]))


def bullets(items):
    for it in items:
        story.append(Paragraph(it, S["bullet"], bulletText="•"))
    story.append(Spacer(1, 4))


def chapter(title, numbered=True):
    story.append(NextPageTemplate("main"))
    story.append(PageBreak())
    Counter.section = 0
    Counter.figure = 0
    Counter.table = 0
    if numbered:
        Counter.chapter += 1
        story.append(Paragraph(f"Chapitre {Counter.chapter}", S["chapnum"]))
        story.append(Heading(title, S["chap"], 0, f"{Counter.chapter}&nbsp;&nbsp;{title}"))
    else:
        story.append(Spacer(1, 40))
        story.append(Heading(title, S["chap"], 0, title))


def section(title):
    Counter.section += 1
    Counter.sub = 0
    num = f"{Counter.chapter}.{Counter.section}"
    story.append(CondPageBreak(3.5 * cm))
    story.append(Heading(f"{num}&nbsp;&nbsp;&nbsp;{title}", S["h1"], 1, f"{num}&nbsp;&nbsp;{title}"))


def subsection(title):
    Counter.sub += 1
    num = f"{Counter.chapter}.{Counter.section}.{Counter.sub}"
    story.append(CondPageBreak(2.5 * cm))
    story.append(Heading(f"{num}&nbsp;&nbsp;&nbsp;{title}", S["h2"], 2, f"{num}&nbsp;&nbsp;{title}"))


def figure(path, caption, width=TEXT_W, max_h=15.5 * cm):
    path = Path(path)
    iw, ih = ImageReader(str(path)).getSize()
    w = width
    h = w * ih / iw
    if h > max_h:
        h = max_h
        w = h * iw / ih
    Counter.figure += 1
    label = f"Figure {Counter.chapter}.{Counter.figure}"
    img = Image(str(path), width=w, height=h)
    img.hAlign = "CENTER"
    framed = Table([[img]], style=[("BOX", (0, 0), (-1, -1), 0.4, colors.HexColor("#bbbbbb")),
                                   ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0),
                                   ("TOPPADDING", (0, 0), (-1, -1), 0), ("BOTTOMPADDING", (0, 0), (-1, -1), 0)])
    story.append(KeepTogether([Spacer(1, 4), framed, FigureEntry(f"{label}&nbsp;&nbsp;{caption}"),
                               Paragraph(f"<b>{label}</b> – {caption}", S["caption"])]))


def drawing_figure(d, caption):
    Counter.figure += 1
    label = f"Figure {Counter.chapter}.{Counter.figure}"
    story.append(KeepTogether([Spacer(1, 4), d, FigureEntry(f"{label}&nbsp;&nbsp;{caption}"),
                               Paragraph(f"<b>{label}</b> – {caption}", S["caption"])]))


def table(rows, widths, caption=None, header=True):
    data = [[Paragraph(str(c), S["cellb"] if header and i == 0 else S["cell"]) for c in r] for i, r in enumerate(rows)]
    t = Table(data, colWidths=widths, repeatRows=1 if header else 0)
    style = [
        ("LINEABOVE", (0, 0), (-1, 0), 1.1, colors.black),
        ("LINEBELOW", (0, -1), (-1, -1), 1.1, colors.black),
        ("VALIGN", (0, 0), (-1, -1), "TOP"),
        ("TOPPADDING", (0, 0), (-1, -1), 3.5), ("BOTTOMPADDING", (0, 0), (-1, -1), 3.5),
    ]
    if header:
        style.append(("LINEBELOW", (0, 0), (-1, 0), 0.6, colors.black))
    t.setStyle(TableStyle(style))
    items = [Spacer(1, 4), t]
    if caption:
        Counter.table += 1
        items.append(Paragraph(f"<b>Tableau {Counter.chapter}.{Counter.table}</b> – {caption}", S["caption"]))
    story.append(KeepTogether(items))


def code(lines):
    story.append(Table([[Paragraph(esc(l).replace(" ", "&nbsp;") or "&nbsp;", S["code"])] for l in lines],
                       colWidths=[TEXT_W],
                       style=[("BACKGROUND", (0, 0), (-1, -1), colors.HexColor("#f4f4f4")),
                              ("BOX", (0, 0), (-1, -1), 0.4, colors.HexColor("#cccccc")),
                              ("TOPPADDING", (0, 0), (-1, -1), 0.6), ("BOTTOMPADDING", (0, 0), (-1, -1), 0.6)]))
    story.append(Spacer(1, 8))


# ---- Cover --------------------------------------------------------------------------------------
def logo(name, label):
    for ext in ("png", "jpg", "jpeg"):
        f = ROOT / "reports/logos" / f"{name}.{ext}"
        if f.exists():
            iw, ih = ImageReader(str(f)).getSize()
            h = 2.6 * cm
            w = min(4.2 * cm, h * iw / ih)
            return Image(str(f), width=w, height=w * ih / iw, mask="auto")
    box = Table([[Paragraph(f"<font size=8 color='#888888'>{label}</font>", S["center"])]], colWidths=[3.6 * cm], rowHeights=[2.4 * cm])
    box.setStyle(TableStyle([("BOX", (0, 0), (-1, -1), 0.6, colors.HexColor("#aaaaaa")), ("VALIGN", (0, 0), (-1, -1), "MIDDLE")]))
    return box


def sc(text, size):
    """Small capitals, as LaTeX \\textsc."""
    out = []
    for word in text.split(" "):
        if not word:
            continue
        out.append(f"<font size={size}>{word[0].upper()}</font><font size={size * 0.78:.1f}>{word[1:].upper()}</font>")
    return " ".join(out)


def cover():
    inst = Paragraph(
        "<b>Royaume du Maroc</b><br/><b>Université Ibn Tofail</b><br/><br/>"
        "<b>École Nationale des Sciences Appliquées</b><br/><b>de Kénitra</b>",
        ParagraphStyle("inst", parent=S["center"], fontSize=11.5, leading=15),
    )
    head = Table([[logo("ensa_kenitra", "Logo ENSA Kénitra"), inst, logo("universite_ibn_tofail", "Logo Université Ibn Tofail")]],
                 colWidths=[4.3 * cm, TEXT_W - 8.6 * cm, 4.3 * cm])
    head.setStyle(TableStyle([("VALIGN", (0, 0), (-1, -1), "MIDDLE"), ("ALIGN", (0, 0), (0, 0), "LEFT"), ("ALIGN", (2, 0), (2, 0), "RIGHT")]))
    big = ParagraphStyle("big", parent=S["center"], fontSize=15, leading=21)
    story.extend([
        head, Spacer(1, 2.0 * cm),
        Paragraph(sc("Rapport de projet", 17), big), Spacer(1, 0.7 * cm),
        Paragraph("<b>Présenté dans le cadre du module</b>", big),
        Paragraph(sc("Business Intelligence for Big Data", 15), big),
        Spacer(1, 1.3 * cm),
        HRFlowable(width="100%", thickness=1.6, color=colors.black, spaceAfter=14),
        Paragraph("<font color='#1a1aff'><b>TourEx : plateforme décisionnelle et collaborative au service de l'étudiant voyageur</b></font>",
                  ParagraphStyle("t", parent=S["center"], fontSize=21, leading=28)),
        Spacer(1, 8),
        HRFlowable(width="100%", thickness=1.6, color=colors.black, spaceBefore=6),
        Spacer(1, 1.2 * cm),
        Paragraph("<i>Réalisé par</i>", S["center"]), Spacer(1, 3),
    ])
    for n in ["Hakim Rahho", "Ahmed Cherki", "Ferdaouss Abazy", "Salwa Bertal", "Jilali Elhamidi"]:
        story.append(Paragraph(sc(n, 13.5), ParagraphStyle("n", parent=S["center"], leading=19)))
    story.extend([
        Spacer(1, 1.0 * cm),
        Paragraph("<i>Encadré par</i>", S["center"]),
        Paragraph(sc("Pr. Habiba Chaoui", 13.5), ParagraphStyle("n2", parent=S["center"], leading=19)),
        Spacer(1, 1.4 * cm),
        Paragraph("Année universitaire 2026 – 2027", S["center"]),
    ])


# ---- Architecture diagram -----------------------------------------------------------------------
# ---- Diagrams and photos for "Pourquoi des données sur l'Indonésie ?" ----------------------------
PHOTOS = HERE / "photos"


def photo_pair(left, right, caption, credits):
    """Two photos side by side in one figure, with their licence credits under the caption."""
    gap = 0.4 * cm
    w = (TEXT_W - gap) / 2
    cells = []
    for f in (left, right):
        iw, ih = ImageReader(str(f)).getSize()
        cells.append(Image(str(f), width=w, height=w * ih / iw))
    t = Table([cells], colWidths=[w + gap / 2, w + gap / 2])
    t.setStyle(TableStyle([("ALIGN", (0, 0), (-1, -1), "CENTER"), ("VALIGN", (0, 0), (-1, -1), "MIDDLE"),
                           ("LEFTPADDING", (0, 0), (-1, -1), 0), ("RIGHTPADDING", (0, 0), (-1, -1), 0)]))
    Counter.figure += 1
    label = f"Figure {Counter.chapter}.{Counter.figure}"
    story.append(KeepTogether([Spacer(1, 4), t, FigureEntry(f"{label}&nbsp;&nbsp;{caption}"),
                               Paragraph(f"<b>{label}</b> – {caption}<br/><font size=7.5 color='#555555'>{credits}</font>",
                                         S["caption"])]))


def _arrow(d, x1, y1, x2, y2, color="#333333"):
    import math
    d.add(Line(x1, y1, x2, y2, strokeColor=colors.HexColor(color), strokeWidth=1.1))
    a = math.atan2(y2 - y1, x2 - x1)
    s = 6
    d.add(Polygon([x2, y2, x2 - s * math.cos(a - 0.4), y2 - s * math.sin(a - 0.4),
                   x2 - s * math.cos(a + 0.4), y2 - s * math.sin(a + 0.4)],
                  fillColor=colors.HexColor(color), strokeColor=None))


def demarche_diagram():
    """Problème vécu -> données réelles -> profil proche -> plateforme -> transfert au Maroc."""
    steps = [
        ("1. Problème vécu", ["Nous, étudiants :", "quel lieu choisir,", "avec qui voyager ?"], "#fde8e8"),
        ("2. Données réelles", ["52 930 visites notées", "Indonésie, 2013–2022", "153 pays d'origine"], "#fff4d6"),
        ("3. Profil proche", ["voyages entre amis", "ou en solo :", "15 470 visites (29 %)"], "#e8eefc"),
        ("4. Plateforme", ["TourEx : rapports,", "carte, messagerie,", "événements, IA"], "#eaf6ea"),
        ("5. Transfert", ["mêmes outils pour", "Chefchaouen,", "Merzouga, Agadir…"], "#f3e8fd"),
    ]
    n = len(steps)
    gap = 0.45 * cm
    bw = (TEXT_W - gap * (n - 1)) / n
    bh = 2.9 * cm
    d = Drawing(TEXT_W, bh + 1.0 * cm)
    y = 0.6 * cm
    for i, (title, lines, fill) in enumerate(steps):
        x = i * (bw + gap)
        d.add(Rect(x, y, bw, bh, rx=6, ry=6, fillColor=colors.HexColor(fill),
                   strokeColor=colors.HexColor("#444444"), strokeWidth=0.7))
        d.add(String(x + bw / 2, y + bh - 15, title, fontName="Pal-B", fontSize=9, textAnchor="middle"))
        for j, l in enumerate(lines):
            d.add(String(x + bw / 2, y + bh - 32 - j * 11.5, l, fontName="Pal", fontSize=7.6, textAnchor="middle"))
        if i < n - 1:
            _arrow(d, x + bw + 2, y + bh / 2, x + bw + gap - 2, y + bh / 2)
    # brace under steps 2-4 : what this report validates
    x0, x1 = bw + gap, 4 * bw + 3 * gap
    d.add(Line(x0, 0.35 * cm, x1, 0.35 * cm, strokeColor=colors.HexColor("#1a1aff"), strokeWidth=0.9))
    d.add(Line(x0, 0.35 * cm, x0, 0.5 * cm, strokeColor=colors.HexColor("#1a1aff"), strokeWidth=0.9))
    d.add(Line(x1, 0.35 * cm, x1, 0.5 * cm, strokeColor=colors.HexColor("#1a1aff"), strokeWidth=0.9))
    d.add(String((x0 + x1) / 2, 0.02 * cm, "validé dans ce projet sur données réelles", fontName="Pal-I",
                 fontSize=8, fillColor=colors.HexColor("#1a1aff"), textAnchor="middle"))
    return d


def questions_diagram():
    """The same student questions, answered with Bali data, transposable to Morocco."""
    rows = [
        ("Ce lieu célèbre vaut-il le trajet ?", "Kuta Beach : 21,3 % de déçus", "une plage très connue"),
        ("Existe-t-il une pépite peu visitée ?", "Bromo : 4,67 / 5, peu fréquenté", "Chefchaouen hors saison"),
        ("Quand partir pour éviter la foule ?", "pic en août, creux en février", "vacances d'été, ponts, Aïd"),
        ("Avec qui partager le trajet ?", "messagerie et événements", "mêmes modules"),
    ]
    cw = [TEXT_W * 0.36, TEXT_W * 0.32, TEXT_W * 0.32]
    rh = 1.05 * cm
    head = 0.75 * cm
    H = head + rh * len(rows) + 4
    d = Drawing(TEXT_W, H)
    heads = [("Question de l'étudiant", "#eeeeee"), ("Réponse avec les données de Bali", "#fff4d6"),
             ("Même question au Maroc", "#f3e8fd")]
    x = 0
    for (h, fill), w in zip(heads, cw):
        d.add(Rect(x + 2, H - head, w - 4, head - 2, rx=4, ry=4, fillColor=colors.HexColor(fill),
                   strokeColor=colors.HexColor("#444444"), strokeWidth=0.6))
        d.add(String(x + w / 2, H - head + 8, h, fontName="Pal-B", fontSize=8.8, textAnchor="middle"))
        x += w
    for i, row in enumerate(rows):
        y = H - head - (i + 1) * rh
        x = 0
        for k, (txt, w) in enumerate(zip(row, cw)):
            d.add(Rect(x + 2, y + 3, w - 4, rh - 6, rx=4, ry=4, fillColor=colors.white,
                       strokeColor=colors.HexColor("#999999"), strokeWidth=0.5))
            d.add(String(x + w / 2, y + rh / 2 - 3, txt, fontName="Pal-I" if k == 0 else "Pal", fontSize=8.2,
                         textAnchor="middle"))
            if k < 2:
                _arrow(d, x + w - 4, y + rh / 2, x + w + 3, y + rh / 2, "#777777")
            x += w
    return d


def deception_chart():
    """Share of 1–2 star ratings among friends + solo travellers, by attraction."""
    data = [("Bromo Tengger Semeru", 0.5), ("Waterbom Bali", 1.5), ("Sacred Monkey Forest", 3.8),
            ("Tegenungan Waterfall", 8.5), ("Yogyakarta Palace", 11.1), ("Seminyak Beach", 11.6),
            ("Kuta Beach", 21.3)]
    label_w = 4.2 * cm
    bar_max = TEXT_W - label_w - 1.6 * cm
    rh = 0.62 * cm
    H = rh * len(data) + 0.9 * cm
    d = Drawing(TEXT_W, H)
    vmax = 25.0
    for i, (name, v) in enumerate(data):
        y = H - (i + 1) * rh - 0.1 * cm
        d.add(String(label_w - 6, y + 4, name, fontName="Pal", fontSize=8.5, textAnchor="end"))
        color = "#c0392b" if v >= 10 else ("#e0a400" if v >= 5 else "#2e8b57")
        w = bar_max * v / vmax
        d.add(Rect(label_w, y, w, rh * 0.62, fillColor=colors.HexColor(color), strokeColor=None))
        d.add(String(label_w + w + 4, y + 4, f"{v:.1f} %".replace(".", ","), fontName="Pal-B", fontSize=8.5))
    # axis
    d.add(Line(label_w, 0.55 * cm, label_w + bar_max, 0.55 * cm, strokeColor=colors.HexColor("#888888"), strokeWidth=0.5))
    for t in (0, 5, 10, 15, 20, 25):
        x = label_w + bar_max * t / vmax
        d.add(Line(x, 0.5 * cm, x, 0.6 * cm, strokeColor=colors.HexColor("#888888"), strokeWidth=0.5))
        d.add(String(x, 0.15 * cm, f"{t} %", fontName="Pal", fontSize=7.5, textAnchor="middle"))
    return d


def architecture():
    d = Drawing(TEXT_W, 9.2 * cm)
    W = TEXT_W

    def box(x, y, w, h, title, lines, fill):
        d.add(Rect(x, y, w, h, rx=5, ry=5, fillColor=colors.HexColor(fill), strokeColor=colors.HexColor("#333333"), strokeWidth=0.7))
        d.add(String(x + w / 2, y + h - 14, title, fontName="Pal-B", fontSize=9.5, textAnchor="middle"))
        for i, l in enumerate(lines):
            d.add(String(x + w / 2, y + h - 27 - i * 11, l, fontName="Pal", fontSize=8, textAnchor="middle"))

    def arrow(x1, y1, x2, y2, label=""):
        d.add(Line(x1, y1, x2, y2, strokeColor=colors.HexColor("#333333"), strokeWidth=0.9))
        import math
        a = math.atan2(y2 - y1, x2 - x1)
        s = 5
        d.add(Polygon([x2, y2, x2 - s * math.cos(a - 0.4), y2 - s * math.sin(a - 0.4), x2 - s * math.cos(a + 0.4), y2 - s * math.sin(a + 0.4)],
                      fillColor=colors.HexColor("#333333"), strokeColor=None))
        if label:
            d.add(String((x1 + x2) / 2, (y1 + y2) / 2 + 4, label, fontName="Pal-I", fontSize=7.5, textAnchor="middle"))

    bw, bh = 4.3 * cm, 2.3 * cm
    # top row
    box(0, 6.6 * cm, bw, bh, "Dataset (Excel / CSV)", ["Transactions, utilisateurs,", "attractions, villes, pays"], "#f2f2f2")
    box((W - bw) / 2, 6.6 * cm, bw, bh, "Pipeline Python", ["nettoyage, modèle en étoile,", "ML, scripts de seed"], "#e8eefc")
    box(W - bw, 6.6 * cm, bw, bh, "OpenStreetMap", ["Nominatim (géocodage)", "tuiles de la carte"], "#eaf6ea")
    # middle
    box((W - bw) / 2, 3.3 * cm, bw, bh, "MongoDB Atlas", ["tourism_analytics", "tourism_dataset (M0, Paris)"], "#fff4d6")
    box(W - bw, 3.3 * cm, bw, bh, "Hugging Face Spaces", ["Guide TourEx (RAG + Gemini)", "Planificateur TourEx"], "#fbe9f1")
    # bottom
    box(0, 0, bw * 1.25, bh, "Serveur TanStack Start", ["fonctions serveur (Node)", "driver MongoDB, validation"], "#e8eefc")
    box(W - bw * 1.25, 0, bw * 1.25, bh, "Navigateur (React 19)", ["tableau de bord, rapports,", "messagerie, carte, chat"], "#eef0f3")

    arrow(bw, 6.6 * cm + bh / 2, (W - bw) / 2, 6.6 * cm + bh / 2, "lecture")
    arrow(W / 2, 6.6 * cm, W / 2, 3.3 * cm + bh, "chargement")
    arrow(W - bw, 6.6 * cm + bh / 2 - 8, (W + bw) / 2, 6.6 * cm + bh / 2 - 8, "")
    arrow((W - bw) / 2, 3.3 * cm + 10, bw * 0.7, bh, "requêtes / agrégations")
    arrow(bw * 1.25, bh / 2, W - bw * 1.25, bh / 2, "HTML + données (SSR)")
    arrow(W - bw / 2, 3.3 * cm, W - bw * 0.9, bh + 2, "")
    d.add(String(W - bw * 0.62, 2.7 * cm, "via le serveur", fontName="Pal-I", fontSize=7.5, textAnchor="middle"))
    return d


# =================================================================================================
cover()

# ---- Front matter -------------------------------------------------------------------------------
OLD = ROOT / "reports/rapport_final/anciennes_figures"
EDA = ROOT / "reports/eda/figures"
MCP = ROOT / "reports/mongodb_mcp"

story.append(NextPageTemplate("front"))
story.append(PageBreak())
story.append(Paragraph("Remerciements", S["toc_title"]))
p("Nous remercions chaleureusement <b>Pr. Habiba Chaoui</b> pour son encadrement, sa disponibilité et ses conseils "
  "tout au long de ce projet. Elle nous a demandé de partir d'un problème réel, qui nous concerne directement : "
  "cette exigence a orienté tout le travail vers nous-mêmes, étudiants et voyageurs.")
p("Nous remercions également l'ensemble du corps enseignant de l'<b>École Nationale des Sciences Appliquées de "
  "Kénitra</b> et de l'<b>Université Ibn Tofail</b> pour la qualité de la formation reçue, ainsi que nos familles pour "
  "leur soutien constant.")

story.append(PageBreak())
story.append(Paragraph("Résumé", S["toc_title"]))
p("Comme beaucoup d'étudiants, nous voyageons avec un petit budget, souvent pour la première fois dans une ville, et "
  "sans savoir dans quel quartier loger, quel lieu vaut vraiment le déplacement, ni si un endroit est fréquentable. "
  "L'information existe, mais elle est éparpillée entre avis, forums et réseaux sociaux.")
p("Ce projet part de ce problème. Il exploite un jeu de données réel de <b>52 930 visites</b> réalisées par "
  "<b>33 530 voyageurs</b> venus de <b>153 pays</b> sur <b>30 attractions</b> indonésiennes (Bali, Yogyakarta, "
  "Malang). Les données sont modélisées et déployées dans <b>MongoDB Atlas</b>, explorées avec Atlas Charts, puis "
  "exploitées par <b>TourEx</b>, une application web React qui réunit un tableau de bord, des rapports à filtres "
  "croisés, une carte OpenStreetMap, une messagerie entre voyageurs, des événements de groupe et deux assistants "
  "d'intelligence artificielle.")
p("L'analyse montre par exemple que <b>21,3 %</b> des voyageurs venus entre amis ou seuls notent Kuta Beach 1 ou 2 "
  "sur 5, contre 0,5 % pour le parc national de Bromo : savoir à l'avance ce que des voyageurs comme nous ont vécu "
  "change réellement les choix d'un étudiant.")
p("<b>Mots-clés :</b> Business Intelligence, Big Data, MongoDB Atlas, Atlas Charts, agrégation, React, OpenStreetMap, "
  "étudiant voyageur, satisfaction, RAG, Hugging Face.")

story.append(PageBreak())
story.append(Paragraph("Table des matières", S["toc_title"]))
story.append(make_toc())
story.append(PageBreak())
story.append(Paragraph("Liste des figures", S["toc_title"]))
story.append(make_toc(fig=True))

# ---- Introduction -------------------------------------------------------------------------------
chapter("Introduction générale", numbered=False)
p("Préparer un voyage quand on est étudiant, c'est poser une série de questions très concrètes. Dans quel quartier "
  "loger sans se ruiner ? Ce lieu est-il sûr le soir ? Cette plage célèbre vaut-elle vraiment le trajet, ou est-elle "
  "surpeuplée ? Comment rejoindre le site depuis la gare ? Qui d'autre y va ce week-end, pour partager un taxi ?")
p("Ces questions, nous nous les sommes posées nous-mêmes, lors de stages, d'excursions ou de vacances. Les réponses "
  "existent, mais elles sont dispersées : des milliers d'avis à lire un par un, des forums anciens, des conseils "
  "contradictoires. Et une fois sur place, on reste souvent seul, sans contact avec ceux qui ont fait le même voyage "
  "la semaine précédente.")
p("Du côté des offices du tourisme, la situation est symétrique : chaque visite laisse une trace (date, lieu, mode de "
  "voyage, note), mais ces traces restent dans des fichiers isolés, rarement transformées en décisions, et jamais "
  "rendues utiles aux voyageurs eux-mêmes.")
p("Dans le cadre du module <b>Business Intelligence for Big Data</b>, nous avons voulu relier ces deux mondes : "
  "transformer un grand historique de visites en une plateforme qui aide le voyageur à décider et à ne pas rester "
  "seul, et qui aide le gestionnaire à comprendre et à améliorer l'expérience. Le rapport s'organise ainsi :")
bullets([
    "le <b>chapitre 1</b> part de notre expérience d'étudiants voyageurs pour poser la problématique ;",
    "le <b>chapitre 2</b> décrit les données, leur qualité et leur déploiement dans MongoDB Atlas ;",
    "le <b>chapitre 3</b> montre l'exploration visuelle des données avec Atlas Charts ;",
    "le <b>chapitre 4</b> présente l'architecture et les choix technologiques ;",
    "le <b>chapitre 5</b> détaille, module par module, le fonctionnement de TourEx et son intérêt ;",
    "le <b>chapitre 6</b> présente les assistants d'intelligence artificielle ;",
    "le <b>chapitre 7</b> discute les résultats, les modèles prédictifs, les limites et les perspectives.",
])

# ---- Chapter 1 ----------------------------------------------------------------------------------
chapter("Contexte et problématique")
section("Introduction")
p("Ce chapitre part d'une situation que nous connaissons : celle de l'étudiant qui voyage. Il confronte ensuite ces "
  "besoins aux données disponibles, puis formule la problématique et les objectifs du projet.")

section("Le point de départ : nous, étudiants voyageurs")
p("Notre encadrante nous a demandé de traiter un problème réel, qui a un lien direct avec nous. En listant nos "
  "propres voyages, nous avons retrouvé les mêmes difficultés :")
table([
    ["Situation vécue", "Question qu'on se pose", "Ce qui manque aujourd'hui"],
    ["Arrivée dans une ville inconnue", "Quel quartier, quel lieu est fréquentable ?",
     "un avis de voyageurs qui nous ressemblent, pas une moyenne générale"],
    ["Budget limité, peu de temps", "Quels sites valent vraiment le déplacement ?",
     "un classement fiable, qui ne se laisse pas tromper par trois avis enthousiastes"],
    ["Voyage seul ou en petit groupe", "Qui d'autre y va ? Peut-on partager un taxi ?",
     "un moyen de contacter ceux qui ont fait ou vont faire le même trajet"],
    ["Envie de sortir en groupe", "Y a-t-il une activité organisée ce week-end ?",
     "un calendrier d'événements par lieu et par public"],
    ["Question culturelle ou pratique sur place", "Que faut-il savoir avant d'entrer dans ce temple ?",
     "une réponse immédiate, dans sa langue, fondée sur des sources fiables"],
    ["Préparation de l'itinéraire", "Comment organiser trois jours avec ce budget ?",
     "un plan jour par jour adapté au budget et au style de voyage"],
], [3.7 * cm, 4.6 * cm, TEXT_W - 8.3 * cm], "Situations réelles d'étudiants voyageurs et besoins non couverts")
p("Ces besoins ont un point commun : ils ne demandent pas plus d'information, mais une information <b>triée, "
  "fiable et adaptée au profil du voyageur</b>, plus la possibilité de <b>parler à d'autres voyageurs</b>.")

section("Contexte des données")
subsection("Le jeu de données")
p("Pour travailler sur des chiffres réels, nous utilisons un jeu de données issu d'une plateforme d'avis "
  "touristiques. Il couvre les années 2013 à 2022 et décrit des visites d'attractions en Indonésie : <b>Bali</b> "
  "concentre 45 170 visites (85 %), <b>Yogyakarta</b> 6 931 et <b>Malang</b> 829. Chaque visite associe un voyageur "
  "(ville, pays, continent), une attraction (nom, type, ville), un mode de voyage et une note de 1 à 5.")
table([
    ["Indicateur", "Valeur", "Commentaire"],
    ["Visites", "52 930", "une ligne par visite notée"],
    ["Voyageurs distincts", "33 530", "68 % n'ont noté qu'une seule visite"],
    ["Pays d'origine", "153", "Australie, Royaume-Uni et États-Unis : 49,7 % des visites"],
    ["Attractions", "30", "3 attractions reçoivent 48,1 % des visites"],
    ["Note moyenne", "4,16 / 5", "79,2 % de notes 4–5, 6,2 % de notes 1–2"],
    ["Voyages entre amis ou en solo", "15 470", "29 % des visites : le profil le plus proche de l'étudiant"],
    ["Période", "2013 – 2022", "pic en 2016 (12 823 visites), effondrement en 2020–2021"],
], [4.4 * cm, 2.4 * cm, TEXT_W - 6.8 * cm], "Chiffres clés du jeu de données (calculés sur MongoDB Atlas)")
subsection("Les acteurs")
bullets([
    "<b>L'étudiant voyageur</b> (et plus largement tout voyageur) : il prépare son voyage, cherche des lieux fiables, "
    "échange avec d'autres voyageurs et participe à des activités de groupe.",
    "<b>Le gestionnaire</b> (office du tourisme, association étudiante, organisateur d'excursions) : il suit la "
    "fréquentation et la satisfaction, repère les lieux à problème et organise des événements.",
    "<b>Les services d'IA</b> : un guide culturel (RAG) et un planificateur d'itinéraires.",
])

section("Pourquoi des données sur l'Indonésie ?")
p("Une question se pose naturellement : quel rapport entre des visites à Bali et des étudiants de Kénitra ? La "
  "réponse tient en quatre points, résumés par le schéma suivant.")
drawing_figure(demarche_diagram(), "Démarche du projet : d'un problème vécu à une plateforme transférable")
subsection("Un terrain de validation, pas une cible")
p("Le module <b>Business Intelligence for Big Data</b> demande de travailler sur un vrai jeu de données, volumineux "
  "et complet. Il n'existe pas de jeu public équivalent sur les voyages des étudiants marocains. Les 52 930 visites "
  "notées en Indonésie, sur dix ans et par des voyageurs de 153 pays, servent donc de <b>terrain de validation</b> : "
  "elles prouvent que la méthode fonctionne sur des données réelles, et non sur des exemples inventés.")
photo_pair(PHOTOS / "bali_tegalalang.jpg", PHOTOS / "bali_monkey_forest.jpg",
           "Deux attractions du jeu de données : Tegalalang Rice Terrace et Sacred Monkey Forest Sanctuary (Bali)",
           "Photos : Thomas Fuhrmann, CC BY-SA 4.0 ; Jorge Franganillo, CC BY 2.0 — Wikimedia Commons")
subsection("Le profil étudiant retrouvé dans les données")
p("Le dataset ne contient pas de colonne « étudiant ». Les voyageurs venus <b>entre amis</b> ou <b>seuls</b> sont "
  "ceux qui nous ressemblent le plus : petit budget, petit groupe, souvent une première visite. Ils représentent "
  "15 470 visites, soit 29 % du total. Isoler ce profil change déjà la lecture des lieux, comme le montre la part de "
  "notes 1 ou 2 qu'ils attribuent :")
drawing_figure(deception_chart(), "Part de voyageurs déçus (notes 1–2) parmi les voyageurs venus entre amis ou seuls")
subsection("Bali, une destination de jeunes voyageurs")
p("Bali est l'une des destinations les plus connues des routards et des jeunes voyageurs. Les questions qu'on s'y "
  "pose sont exactement celles que nous nous posons au Maroc : la plage célèbre vaut-elle le trajet, existe-t-il un "
  "lieu moins connu mais mieux noté, quand partir pour éviter la foule, avec qui partager les frais.")
drawing_figure(questions_diagram(), "Les mêmes questions d'étudiant, à Bali et au Maroc")
subsection("Une plateforme transférable au Maroc")
p("Rien dans TourEx n'est propre à l'Indonésie : les rapports, la carte, la messagerie et les événements reposent "
  "sur une structure générique (un voyageur, un lieu, une date, un mode de voyage, une note). Avec des avis sur "
  "Chefchaouen, Merzouga, Essaouira ou Agadir, la même plateforme fonctionnerait sans modifier le code. C'est la "
  "première perspective du projet.")
photo_pair(PHOTOS / "maroc_chefchaouen.jpg", PHOTOS / "maroc_merzouga.jpg",
           "Destinations marocaines prisées des étudiants, cibles d'un futur déploiement : Chefchaouen et Merzouga",
           "Photos : Fbrandao.1963, CC BY-SA 4.0 ; Mustang Joe, CC0 — Wikimedia Commons")

section("Problématique")
p("Une lecture rapide des données donne une image rassurante : 4,16 sur 5 et près de huit voyageurs sur dix "
  "satisfaits. C'est exactement l'information trompeuse qu'un étudiant trouve en ligne. L'analyse révèle plusieurs "
  "problèmes réels.")
subsection("La moyenne cache les lieux qui déçoivent")
p("Dès qu'on regarde les voyageurs qui nous ressemblent (venus <b>entre amis ou seuls</b>), les écarts sont forts, "
  "comme l'a montré la figure 1.3 : la part de notes 1 ou 2 va de 0,5 % pour le parc national de Bromo à 21,3 % "
  "pour Kuta Beach.")
p("Plus d'<b>un voyageur sur cinq</b> de notre profil a été déçu par Kuta Beach, l'une des plages les plus connues de "
  "Bali, alors que la moyenne générale du lieu ne semble pas alarmante. Pour un étudiant au budget serré, cette "
  "information vaut un trajet évité. À l'échelle des types, les <b>plages</b> plafonnent à 3,85 sur 5 et les "
  "<b>sites historiques</b> à 3,54, contre 4,65 pour les parcs aquatiques.")
subsection("La sécurité et l'ambiance d'un lieu ne sont pas mesurées")
p("Les questions « ce quartier est-il sûr ? » ou « est-ce bondé ? » sont les premières que nous nous posons, mais "
  "aucune base ne les mesure directement : notre jeu de données ne contient ni criminalité, ni affluence horaire. "
  "Nous le disons honnêtement : TourEx ne prétend pas noter la sécurité. Il apporte en revanche deux réponses "
  "indirectes mais réelles : la <b>part de voyageurs déçus</b> par profil, qui signale un lieu à aborder avec "
  "prudence, et la <b>possibilité de demander directement</b> à un voyageur qui y est allé, ou au guide culturel.")
subsection("Des voyageurs isolés et peu fidèles")
p("<b>68 % des voyageurs n'ont noté qu'une seule visite.</b> Aucun lien n'existe entre des personnes qui ont pourtant "
  "visité les mêmes lieux : impossible de partager un conseil, un taxi ou une sortie. Pour un étudiant qui voyage "
  "seul, c'est la difficulté principale ; pour le gestionnaire, c'est une clientèle qu'il ne revoit jamais.")
subsection("Une demande concentrée et saisonnière")
p("Trois attractions reçoivent près de la moitié des visites, avec un pic en août, période des vacances étudiantes. "
  "Les lieux les plus connus sont donc aussi les plus chargés au moment où nous voyageons, tandis que des sites mieux "
  "notés, comme Bromo ou Ullen Sentalu Museum (4,30 pour les voyageurs entre amis ou seuls), restent peu visités.")
subsection("Des données difficiles à exploiter")
p("Les données arrivent sous forme de neuf fichiers tabulaires à joindre. Les indicateurs sont recalculés à la main, "
  "chaque comparaison demande un nouvel export, et les pays ne disposent d'aucune coordonnée géographique.")
p("D'où notre question centrale :")
story.append(Table([[Paragraph("<i>Comment transformer un grand historique de visites touristiques en une plateforme "
                               "qui aide l'étudiant voyageur à choisir des lieux fiables et à ne pas voyager seul, "
                               "tout en donnant au gestionnaire les moyens de comprendre et d'améliorer "
                               "l'expérience ?</i>",
                               ParagraphStyle("q", parent=S["body"], alignment=TA_CENTER))]],
                   colWidths=[TEXT_W - 1 * cm],
                   style=[("BOX", (0, 0), (-1, -1), 0.6, colors.black), ("LEFTPADDING", (0, 0), (-1, -1), 12),
                          ("RIGHTPADDING", (0, 0), (-1, -1), 12), ("TOPPADDING", (0, 0), (-1, -1), 8)]))
story.append(Spacer(1, 10))

section("Objectifs")
table([
    ["Besoin réel", "Réponse apportée", "Module"],
    ["Savoir quels lieux déçoivent des voyageurs comme moi", "Filtres par mode de voyage, notes fiables, points clés", "Rapports"],
    ["Voir d'où viennent les voyageurs satisfaits", "Carte OpenStreetMap colorée par note ajustée", "Carte des pays"],
    ["Demander conseil à quelqu'un qui y est allé", "Conversations entre voyageurs, attractions en commun", "Messagerie"],
    ["Sortir en groupe, partager les frais", "Événements par attraction et par public", "Événements"],
    ["Avoir une réponse culturelle ou pratique sur place", "Guide culturel fondé sur des sources (RAG)", "Assistant IA"],
    ["Préparer un itinéraire avec un petit budget", "Plan jour par jour, audio et PDF", "Planificateur IA"],
    ["Suivre et améliorer l'expérience (gestionnaire)", "Indicateurs, satisfaction, alertes automatiques", "Tableau de bord"],
], [5.0 * cm, 6.8 * cm, TEXT_W - 11.8 * cm], "Des besoins réels aux modules de la plateforme")

section("Démarche")
p("Le projet a suivi une démarche itérative : préparation et contrôle des données, déploiement dans MongoDB Atlas, "
  "exploration avec Atlas Charts, puis construction de TourEx par incréments, chaque "
  "module étant testé sur les vraies données. Les retours de chaque itération (par exemple, une carte où presque tous "
  "les pays étaient de la même couleur) ont directement fait évoluer la conception.")

section("Conclusion")
p("La problématique ne se limite pas à afficher des chiffres : il s'agit de rendre visibles les lieux que la moyenne "
  "cache, d'être honnête sur ce que les données ne mesurent pas, et de remettre les voyageurs en relation. Le "
  "chapitre suivant décrit les données qui rendent cela possible.")

# ---- Chapter 2 ----------------------------------------------------------------------------------
chapter("Données et base MongoDB Atlas")
section("Introduction")
p("Ce chapitre présente le modèle des données, leur contrôle qualité, leur déploiement dans un cluster MongoDB "
  "Atlas et les nouvelles collections créées pour les modules collaboratifs.")

section("Le modèle en étoile du dataset")
figure(OLD / "p05_7.png", "Schéma en étoile du dataset : la table de faits transaction et ses dimensions", width=TEXT_W * 0.9)
p("Le dataset suit un schéma en étoile, plus précisément en flocon. La table <b>transaction</b> est la table de "
  "faits : chaque ligne est une visite, avec une seule mesure, la note. Ses clés étrangères renvoient aux dimensions "
  "voyageur, attraction et mode de visite ; la ville, le pays, la région et le continent du voyageur forment une "
  "hiérarchie géographique. Toute analyse revient à agréger la note, ou à compter les visites, selon une ou "
  "plusieurs dimensions : c'est le cœur d'une démarche de Business Intelligence.")

section("Contrôle qualité")
table([
    ["Contrôle", "Résultat"],
    ["Lignes en double", "0 dans les 10 tables"],
    ["Unicité des clés primaires", "vérifiée dans les 10 tables"],
    ["Valeurs manquantes après fusion", "8 sur 52 930 lignes (ville du voyageur)"],
    ["Clés étrangères", "11 relations sur 12 parfaites ; 4 voyageurs pointent vers une ville absente"],
    ["Lignes après jointures", "52 930, aucune multiplication"],
], [5.5 * cm, TEXT_W - 5.5 * cm], "Résultats de l'audit de qualité")
p("Aucune ligne n'a été supprimée. Les figures suivantes donnent une première lecture des données.")
figure(EDA / "rating_distribution.png", "Distribution des notes : une majorité de 4 et 5", width=TEXT_W * 0.62)
figure(EDA / "visits_by_year.png", "Visites par année : pic en 2016 et chute liée à la pandémie", width=TEXT_W * 0.62)
figure(EDA / "visit_mode_distribution.png", "Modes de voyage : couples et familles dominent, amis et solo font 29 %", width=TEXT_W * 0.62)
figure(EDA / "top_attractions.png", "Attractions les plus visitées : une demande très concentrée", width=TEXT_W * 0.8)
figure(EDA / "attraction_type_popularity.png", "Popularité des types d'attractions", width=TEXT_W * 0.8)

section("Déploiement dans MongoDB Atlas")
subsection("Architecture du chargement")
figure(OLD / "p07_10.png", "Des fichiers du projet au cluster Atlas, puis à l'analyse", width=TEXT_W * 0.9)
p("Les scripts Python se connectent au cluster par Internet avec une chaîne <font face='Mono' size=9>mongodb+srv://</font> "
  "stockée dans un fichier <font face='Mono' size=9>.env</font> local, exclu du dépôt Git, puis écrivent les données "
  "avec <font face='Mono' size=9>pymongo</font>. La mise en place suit six étapes : création du cluster gratuit M0, "
  "d'un utilisateur de base de données, autorisation de l'adresse IP, récupération de la chaîne de connexion, "
  "enregistrement dans le fichier <font face='Mono' size=9>.env</font> et test par la commande "
  "<font face='Mono' size=9>ping</font>.")
subsection("Les six étapes du déploiement")
figure(OLD / "p12_21.png", "Les six étapes du déploiement, du fichier source au cluster", width=TEXT_W * 0.9)
table([
    ["Script", "Base créée", "Contenu"],
    ["push_dataset_to_mongodb.py", "tourism_dataset", "les 9 tables sources, les tables dérivées, les rapports et un catalogue"],
    ["load_to_mongodb.py", "tourism_analytics", "visites imbriquées, voyageurs, attractions, historique des expériences"],
], [4.6 * cm, 3.2 * cm, TEXT_W - 7.8 * cm], "Scripts de déploiement")
p("Les deux scripts s'exécutent en moins d'une minute et peuvent être relancés sans créer de doublons : chaque "
  "collection est supprimée puis rechargée par lots de 5 000 documents, puis les index sont créés et le nombre de "
  "documents vérifié.")
subsection("Le cluster en fonctionnement")
figure(OLD / "p08_12.png", "Vue d'ensemble du projet Atlas : Cluster0 actif et pic d'écriture lors du chargement")
p("Le pic de débit en écriture (176,9 opérations par seconde) correspond à l'envoi des documents par les scripts. "
  "Le cluster est un <b>M0 gratuit</b> hébergé chez AWS à Paris, en <b>replica set de trois nœuds</b> : un nœud "
  "primaire reçoit les écritures, deux secondaires en gardent une copie et prennent le relais en cas de panne.")
figure(OLD / "p09_16.png", "Métriques après chargement : 11 connexions sur 500 et 212,63 Mo de données")

section("Modélisation en documents")
p("Plutôt que de reproduire les jointures relationnelles, chaque visite de la base "
  "<font face='Mono' size=9>tourism_analytics</font> est un document autonome qui embarque les informations utiles du "
  "voyageur et de l'attraction. Une agrégation n'a ainsi besoin d'aucune jointure pour répondre à « la note moyenne "
  "des voyageurs venus entre amis, par attraction ».")
code([
    '{ "user":       { "id": 63656, "city": "Coffs Harbour", "country": "Australia",',
    '                  "region": "Australia", "continent": "Australia & Oceania" },',
    '  "attraction": { "id": 640, "name": "Sacred Monkey Forest Sanctuary",',
    '                  "type": "Nature & Wildlife Areas", "city": "Bali" },',
    '  "visit":      { "year": 2016, "month": 2, "mode": "Solo" },',
    '  "rating": 4 }',
])
table([
    ["Collection", "Docs", "Rôle"],
    ["visits", "52 930", "faits : une visite notée, avec voyageur et attraction embarqués"],
    ["users", "33 530", "voyageurs et leur localisation"],
    ["attractions", "30", "attractions avec statistiques précalculées"],
    ["events", "15", "événements organisés autour des attractions (créés depuis l'application)"],
    ["messages", "7", "fil d'annonces visible sur le tableau de bord"],
    ["conversations", "6", "une conversation par paire de voyageurs (non-lus, étiquette, favoris)"],
    ["direct_messages", "16", "messages privés, éventuellement avec une attraction partagée"],
    ["countries", "153", "coordonnées des pays (index géographique 2dsphere)"],
    ["cities", "à la demande", "coordonnées des villes recherchées sur la carte (cache)"],
], [3.3 * cm, 2.1 * cm, TEXT_W - 5.4 * cm], "Collections de la base tourism_analytics")
p("Des index soutiennent les requêtes fréquentes : <font face='Mono' size=9>user.id</font>, "
  "<font face='Mono' size=9>attraction.id</font>, <font face='Mono' size=9>visit.mode</font>, "
  "<font face='Mono' size=9>(visit.year, visit.month)</font> sur les visites, "
  "<font face='Mono' size=9>(member_ids, updated_at)</font> sur les conversations et un index "
  "<font face='Mono' size=9>2dsphere</font> sur les pays.")

section("Vérification dans Atlas Data Explorer")
figure(OLD / "p14_24.png", "Data Explorer : les bases du cluster, leur taille et leurs index")
figure(OLD / "p14_26.png", "Data Explorer : collections de tourism_dataset, documents et index")
p("Le Data Explorer confirme que les bases sont en place. Les données sont compressées sur le disque : "
  "<font face='Mono' size=9>tourism_dataset</font> occupe 11,29 Mo de stockage pour 36,42 Mo de données. Une jointure "
  "<font face='Mono' size=9>$lookup</font> de contrôle retrouve, pour une visite donnée, l'attraction et son type : "
  "les collections sont bien reliées.")

section("Le cluster exploré avec le serveur MCP")
p("Le cluster a aussi été inspecté en langage naturel avec le serveur MCP MongoDB, qui permet à un assistant "
  "d'interroger Atlas en lecture seule. La question posée était : comment le cluster utilise-t-il la base, la "
  "mémoire et le processeur, et quelles sont ses instances ?")
figure(MCP / "mcp_session_requete.png", "Session : question en langage naturel et appels successifs au serveur MCP")
figure(MCP / "mcp_reponse_serveur.png", "Réponse : inventaire de l'organisation, du projet et du cluster", width=TEXT_W * 0.8)
figure(MCP / "mcp_bases_donnees.png", "Synthèse des bases de données du cluster produite à partir de db-stats", width=TEXT_W * 0.8)
p("Le diagnostic confirme un cluster M0 de trois nœuds, environ 183 Mo utilisés sur 512 Mo, et aucune requête lente "
  "selon le Performance Advisor. Un cluster M0 ne dispose pas de mémoire ni de processeur réservés : il partage des "
  "machines avec d'autres utilisateurs, ce qui explique les limites de débit observées.")

section("Coordonnées géographiques ajoutées au dataset")
p("Le dataset nomme les pays mais ne donne aucune coordonnée. Un script interroge le géocodeur OpenStreetMap "
  "Nominatim (une requête par seconde, conformément à ses conditions), vérifie que chaque résultat est bien un pays, "
  "et enregistre les positions dans le fichier <font face='Mono' size=9>country_coordinates.csv</font> (relié par "
  "<font face='Mono' size=9>CountryId</font>) et dans la collection <font face='Mono' size=9>countries</font>. Ce "
  "contrôle a révélé une erreur instructive : « Georgia » renvoyait d'abord un aéroport de l'État américain de "
  "Géorgie ; la recherche est désormais restreinte au code pays <font face='Mono' size=9>ge</font>.")

section("Conclusion")
p("La base répond en une seule agrégation aux questions des voyageurs et du gestionnaire, et elle accueille "
  "désormais les données produites par les utilisateurs eux-mêmes : événements, conversations et messages.")

# ---- Chapter 3 : Atlas Charts -------------------------------------------------------------------
chapter("Exploration visuelle avec Atlas Charts")
section("Introduction")
p("Avant de construire notre propre application, nous avons exploré les données avec <b>Atlas Charts</b>, l'outil "
  "de visualisation intégré à MongoDB Atlas. Il propose deux modes : un mode Classic, où l'on glisse les champs, et "
  "un mode Natural Language, où une question en anglais est traduite en graphique par une IA générative.")

section("Le mode Classic, et le piège de la mauvaise mesure")
figure(OLD / "p17_31.png", "Mode Classic sur la collection user : somme des UserId par tranche de RegionId")
p("Ce premier essai additionne des identifiants (somme de <font face='Mono' size=9>UserId</font>), ce qui ne mesure "
  "rien. La bonne construction est un comptage des voyageurs par région, ou mieux, la collection "
  "<font face='Mono' size=9>visits</font> qui contient le nom de la région. Cet exemple montre qu'un graphique "
  "techniquement correct peut être faux sur le fond : en Business Intelligence, il faut toujours vérifier la mesure.")

section("Le mode Natural Language")
figure(OLD / "p17_33.png", "Mode Natural Language : zone de prompt, bouton Generate et prompts suggérés")
p("On écrit une question en citant si possible les champs, puis le bouton Generate envoie la question à un modèle "
  "d'IA générative. Le processus se déroule en quatre temps :")
bullets([
    "<b>Lecture du schéma</b> : Atlas échantillonne la collection pour connaître les champs et leurs types.",
    "<b>Traduction</b> : la question devient une configuration de graphique et un pipeline d'agrégation.",
    "<b>Exécution</b> : le pipeline tourne dans le cluster, sur toutes les données ou sur un échantillon.",
    "<b>Ajustement</b> : on reformule, on note le résultat, ou on bascule en mode Classic pour corriger.",
])
figure(OLD / "p18_36.png", "« How does the average rating vary by type and location.continent? »")
p("La question produit un graphique à barres groupées : la note moyenne pour chacun des 17 types d'attraction. Un "
  "seul continent apparaît, l'Asie, ce qui confirme la correction de localisation des attractions effectuée pendant "
  "la préparation.")
figure(OLD / "p18_38.png", "« What are the top 5 cities in each country based on total visits? »")
p("Le résultat, environ 45 000 visites pour Bali contre environ 7 000 pour Yogyakarta et 800 pour Malang, correspond "
  "aux chiffres calculés par nos scripts Python (45 170, 6 931 et 829) : l'IA et nos calculs concordent.")

section("Vérifier la donnée derrière chaque graphique")
figure(OLD / "p19_41.png", "Infobulle au survol : valeur exacte, région et type de chaque barre")
p("Un graphique généré par une IA doit pouvoir être vérifié. Au survol, l'infobulle affiche la valeur exacte : "
  "pour les régions de plus de 1 000 visites, les plages d'Asie du Sud-Est obtiennent 3,867. Nous avons recalculé "
  "cette valeur en Python et retrouvé exactement 3,867.")
figure(OLD / "p19_43.png", "Chart Sample Documents : 20 documents utilisés pour construire le graphique")
p("Le menu du graphique ouvre un échantillon de 20 documents JSON utilisés pour le calcul, qui montre la structure "
  "réelle des données (identifiant, nom, type, sous-documents de localisation et de statistiques).")

section("Conclusion")
p("Atlas Charts est efficace pour explorer et vérifier, mais il reste un outil d'analyste : il ne permet ni de "
  "filtrer par profil de voyageur en un clic, ni de mettre les voyageurs en relation. C'est ce qui nous a conduits à "
  "construire notre propre application web.")

# ---- Chapter 4 ----------------------------------------------------------------------------------
chapter("Architecture et choix technologiques")
section("Introduction")
p("Ce chapitre présente l'évolution de l'application, son architecture et les raisons de nos choix.")

section("Architecture générale")
drawing_figure(architecture(), "Architecture de la plateforme TourEx")
p("Le navigateur n'accède jamais directement à MongoDB ni aux services externes. Toutes les lectures et écritures "
  "passent par des <b>fonctions serveur</b> qui valident les entrées, interrogent Atlas et renvoient uniquement les "
  "données nécessaires. La chaîne de connexion reste ainsi côté serveur, dans un fichier non versionné.")

section("Choix technologiques")
table([
    ["Besoin", "Technologie", "Justification"],
    ["Base de données", "MongoDB Atlas", "documents JSON adaptés aux visites embarquées, agrégations puissantes, hébergement géré"],
    ["Préparation, ML", "Python, pandas, scikit-learn", "écosystème standard de l'analyse de données"],
    ["Application web", "React 19, TanStack Start", "rendu côté serveur, fonctions serveur typées, routage par fichiers"],
    ["Validation", "Zod, TypeScript strict", "chaque entrée est vérifiée avant d'atteindre la base"],
    ["Interface", "Tailwind CSS, shadcn/ui", "composants accessibles, design homogène"],
    ["Graphiques", "SVG faits main", "fidélité au design et rendu serveur sans bibliothèque lourde"],
    ["Cartographie", "Leaflet, OpenStreetMap", "cartes libres, sans clé d'API ni coût"],
    ["IA", "FastAPI, Gemini, ChromaDB (Hugging Face)", "services de RAG et de planification déployés séparément"],
], [3.0 * cm, 4.2 * cm, TEXT_W - 7.2 * cm], "Choix technologiques")

section("Organisation du code")
p("Chaque module suit la même séparation : un fichier de <b>modèle</b> (types, calculs, formats), un fichier de "
  "<b>fonctions serveur</b> (requêtes MongoDB) et un fichier de <b>composants</b> (affichage). Par exemple, toute la "
  "logique des rapports (mesures, échelles, points clés) vit dans <font face='Mono' size=9>report-model.ts</font> ; les "
  "composants ne font que l'afficher. Cette organisation a permis de supprimer les redondances et de partager les "
  "mêmes calculs entre le serveur et le navigateur.")

section("Conclusion")
p("L'architecture sépare clairement données, logique et affichage, et garde les secrets côté serveur. Le chapitre "
  "suivant montre comment chaque module en tire parti.")

# ---- Chapter 5 ----------------------------------------------------------------------------------
chapter("Réalisation : les modules de TourEx")
section("Introduction")
p("Ce chapitre présente chaque module : ce qu'il montre, comment il fonctionne et ce qu'il apporte, d'abord au "
  "voyageur puis au gestionnaire. Toutes les captures ont été prises sur l'application connectée à la base Atlas.")

section("Tableau de bord")
figure(CAP / "dashboard.png", "Tableau de bord TourEx (données réelles de MongoDB Atlas)", max_h=16.5 * cm)
subsection("Fonctionnement")
p("À l'ouverture, une seule fonction serveur exécute une agrégation <font face='Mono' size=9>$facet</font> sur les "
  "52 930 visites : totaux, satisfaction par semestre, visites par mois, attraction favorite par mode de voyage et "
  "dernières visites. Ces résultats historiques sont mis en cache dix minutes ; les événements et les messages sont "
  "relus à chaque chargement pour rester à jour.")
bullets([
    "<b>Indicateurs</b> : voyageurs uniques, visites, note moyenne et événements à venir.",
    "<b>Satisfaction</b> : part des visites notées 4 ou 5, par semestre, sur une fenêtre de quatre ans.",
    "<b>Attractions à la une</b> : la plus visitée, la mieux notée (au moins 500 visites), le coup de cœur des "
    "familles et l'attraction à surveiller.",
    "<b>Alertes</b> : calculées automatiquement (événements du jour, attraction très visitée mais sous 3,7 sur 5, "
    "baisse de fréquentation depuis le pic).",
])
subsection("Intérêt")
p("Pour le voyageur, la carte « Satisfaction à surveiller » signale d'emblée les lieux décevants, comme Kuta Beach "
  "(3,42 sur 2 765 visites). Pour le gestionnaire, l'écran résume l'état de la destination sans export ni calcul "
  "manuel, et les alertes transforment la donnée en action.")

section("Gestion des événements")
figure(ROOT / "reports/dashboard_react/nouvel_evenement.png", "Création d'un événement depuis le calendrier", width=TEXT_W * 0.9)
p("Le bouton « + » du programme ouvre un formulaire : titre, date, horaires, attraction, public visé et organisateur. "
  "Le serveur vérifie les champs (l'heure de fin doit suivre l'heure de début), contrôle que l'attraction et "
  "l'organisateur existent dans la base, puis enregistre l'événement dans <font face='Mono' size=9>events</font>. Le "
  "calendrier, le programme du jour et les activités récentes se mettent à jour aussitôt.")
p("<b>Intérêt pour l'étudiant :</b> une sortie de groupe vers un volcan ou un temple éloigné coûte moins cher à "
  "plusieurs, et se fait plus sereinement. Un événement « Amis » ou « Solo » permet de rejoindre d'autres voyageurs "
  "plutôt que de partir seul. Pour une association étudiante ou un office du tourisme, c'est un moyen d'animer les "
  "lieux moins connus et de répartir les flux.")

section("Rapports à filtres croisés")
figure(CAP / "rapports.png", "Page Rapports : indicateurs, répartitions et points clés", max_h=16.5 * cm)
subsection("Fonctionnement")
p("La page Rapports est le cœur analytique de la plateforme. Une agrégation calcule, pour les filtres actifs, des "
  "<b>sommes brutes</b> (visites, voyageurs distincts, somme des notes, visites satisfaites) par mode, pays, type "
  "d'attraction et période. Toutes les mesures en sont dérivées : la page passe de « Visites » à « Note moyenne » "
  "sans nouvelle requête.")
bullets([
    "<b>Filtres croisés</b> : année, mode, pays et type, depuis les menus ou d'un clic sur un graphique. Comme dans "
    "Power BI, le graphique du critère filtré garde toutes ses valeurs et met la sélection en évidence.",
    "<b>Filtres dans l'URL</b> : un rapport filtré se partage par un simple lien "
    "(<font face='Mono' size=9>/rapports?year=2019&amp;mode=Friends&amp;m=rating</font>).",
    "<b>Comparaison N-1</b> : dès qu'une année est choisie, chaque indicateur est comparé à l'année précédente.",
    "<b>Fiabilité</b> : une note calculée sur moins de 50 visites est masquée, avec une mention. Trois avis "
    "enthousiastes ne suffisent pas à classer un lieu en tête.",
    "<b>Bon graphique pour la bonne mesure</b> : anneau pour les volumes, barres pour les notes et pourcentages.",
    "<b>Points clés</b> : des constats calculés automatiquement (profil dominant, écart entre pays, type le plus "
    "apprécié, période de pointe).",
])
figure(CAP / "rapports_filtre.png", "Rapport filtré : familles en 2019, mesure « note moyenne »", max_h=16.5 * cm)
subsection("Intérêt")
p("Le rapport filtré ci-dessus montre ce que la moyenne globale cache : en 2019, les familles donnent 4,36 sur 5 "
  "(+0,34 point par rapport à 2018) et 86 % d'entre elles sont satisfaites ; les parcs aquatiques atteignent 96 % de "
  "satisfaits contre 69 % pour les cascades. Il suffit de choisir le mode « Amis » ou « Solo » pour obtenir la même "
  "lecture pour un groupe d'étudiants : c'est la réponse directe à la question « quels lieux valent le "
  "déplacement pour des voyageurs comme nous ? ».")

section("Messagerie entre voyageurs")
figure(CAP / "messagerie.png", "Messagerie : dossiers, conversations, discussion et profil du voyageur")
subsection("Fonctionnement")
p("La messagerie reprend l'organisation d'une boîte de réception en quatre colonnes :")
bullets([
    "<b>Dossiers et étiquettes</b> : boîte de réception, non lus, favoris, et étiquettes de voyage (Excursion, "
    "Transport, Hébergement, Restaurants, Bons plans).",
    "<b>Conversations</b> : recherche, badge de non-lus, aperçu du dernier message.",
    "<b>Discussion</b> : bulles, séparateurs par jour, partage d'une attraction sous forme de carte.",
    "<b>Profil</b> : calculé en direct depuis les visites du correspondant (nombre de visites, note moyenne donnée, "
    "type de voyage préféré, <b>attractions visitées en commun</b>, dernières visites).",
])
p("Chaque paire de voyageurs a une conversation unique, identifiée par leurs deux numéros triés. À l'envoi, le "
  "serveur vérifie que les deux voyageurs existent, enregistre le message, met à jour le dernier message et "
  "incrémente le compteur de non-lus du destinataire en une seule opération atomique. Ouvrir la conversation remet "
  "ce compteur à zéro ; la page se rafraîchit toutes les cinq secondes.")
figure(CAP / "messagerie_partage.jpg", "Côté destinataire : le message reçu et une attraction partagée en réponse", width=TEXT_W * 0.95)
subsection("Intérêt")
p("C'est la réponse la plus directe aux questions que les données ne mesurent pas : « le quartier est-il calme le "
  "soir ? », « faut-il réserver ? », « quelqu'un partage un taxi depuis la gare ? ». Le profil montre les attractions "
  "visitées en commun et la note moyenne donnée par le correspondant, ce qui permet de juger si son avis correspond "
  "à nos attentes. Pour le gestionnaire, ces échanges révèlent les besoins réels des voyageurs.")

section("Carte de la satisfaction par pays")
figure(CAP / "carte.png", "Carte OpenStreetMap : pays d'origine colorés selon la note ajustée")
subsection("Fonctionnement")
p("La carte (Leaflet et tuiles OpenStreetMap) place un point par pays d'origine. La taille du point dépend du nombre "
  "de visites, la couleur de la satisfaction. Les statistiques sont recalculées à partir de la collection "
  "<font face='Mono' size=9>visits</font> et jointes aux coordonnées de <font face='Mono' size=9>countries</font> : "
  "la carte est toujours synchrone avec la base, et les filtres par année et par mode s'appliquent.")
p("<b>Pourquoi une note ajustée ?</b> Un pays avec une seule visite notée 5 obtiendrait une moyenne parfaite et "
  "passerait devant l'Australie et ses 13 322 visites. Nous utilisons une moyenne bayésienne, qui complète chaque pays "
  "par dix visites fictives à la moyenne générale :")
story.append(Paragraph("note ajustée = (somme des notes + 10 × moyenne générale) / (nombre de visites + 10)",
                       ParagraphStyle("f", parent=S["center"], fontName="Pal-I", spaceAfter=10)))
p("<b>Pourquoi une échelle équilibrée ?</b> Avec des seuils fixes (vert de 4 à 5, jaune de 2 à 4, rouge sous 2), "
  "presque tous les pays sont verts : aucun pays n'a une moyenne inférieure à 2. Par défaut, la carte répartit donc "
  "les pays classés en trois tiers égaux. L'échelle fixe reste disponible, et les pays de moins de cinq visites sont "
  "affichés en gris.")
figure(CAP / "carte_france.jpg", "Recherche d'un pays : fiche, répartition des notes et villes principales", width=TEXT_W * 0.95)
p("La recherche porte sur les pays et les villes des voyageurs. Sélectionner un pays affiche sa fiche et ses villes "
  "principales ; sélectionner une ville la géolocalise une fois avec Nominatim, enregistre ses coordonnées dans la "
  "collection <font face='Mono' size=9>cities</font> et zoome dessus.")
figure(CAP / "carte_melbourne.jpg", "Zoom sur une ville : Melbourne, 2 224 visites et 83 % de satisfaits", width=TEXT_W * 0.95)
subsection("Intérêt")
p("Pour un étudiant marocain, la carte répond à une question simple : les voyageurs de mon pays, ou de pays proches, "
  "ont-ils été satisfaits ? Pour le gestionnaire, elle rend la géographie des marchés lisible : les grands marchés "
  "(Australie, Royaume-Uni, États-Unis) sont jaunes, donc perfectibles, ce qui oriente l'accueil linguistique et la "
  "communication.")

section("Conclusion")
p("Chaque module répond à un besoin réel : les rapports et la carte pour choisir des lieux fiables, les événements "
  "et la messagerie pour ne pas voyager seul, le tableau de bord pour piloter. Le chapitre suivant présente les "
  "assistants d'intelligence artificielle.")

# ---- Chapter 6 ----------------------------------------------------------------------------------
chapter("Assistants d'intelligence artificielle")
section("Introduction")
p("Deux services d'IA, développés séparément et déployés sur Hugging Face Spaces, sont intégrés à TourEx dans un "
  "panneau « Assistant de voyage » accessible depuis toutes les pages.")

section("Guide TourEx : le guide culturel")
figure(CAP / "chat_guide.jpg", "Assistant de voyage, onglet Guide TourEx", width=TEXT_W * 0.95)
p("Le guide repose sur une architecture <b>RAG</b> (Retrieval-Augmented Generation) : la question est transformée "
  "en vecteur, les trois extraits les plus proches sont retrouvés dans une base ChromaDB, puis Gemini rédige une "
  "réponse fondée sur ces extraits, dans la langue de la question. Le service renvoie aussi des images et une version "
  "audio, et accepte les questions vocales. Pour l'étudiant, c'est la réponse immédiate à « que faut-il savoir avant "
  "de visiter ce lieu ? » : tenue, horaires, coutumes, météo du jour.")

section("Planificateur TourEx : l'itinéraire sur mesure")
figure(CAP / "chat_planner.jpg", "Onglet Planificateur TourEx : génération d'un itinéraire", width=TEXT_W * 0.95)
p("Le planificateur génère un itinéraire jour par jour (texte, audio et PDF) à partir de la destination, de la durée, "
  "du <b>budget</b>, du style de voyage et des préférences, avec des options d'hébergement écologique et de "
  "transport doux. Une discussion s'ouvre ensuite avec un « compagnon » qui reçoit le plan, l'heure locale et, si le "
  "voyageur l'accepte, sa position GPS : à 15 heures, il proposera un café plutôt qu'un déjeuner.")

section("Intégration sécurisée")
p("Les appels passent par des fonctions serveur de TourEx : l'adresse des services reste en un seul endroit, les "
  "questions sont validées avant l'envoi, et le navigateur ne communique jamais directement avec les services "
  "externes. Le visiteur choisit librement l'onglet adapté à son besoin : une question culturelle ou pratique pour le "
  "guide, un itinéraire et un accompagnement en temps réel pour le planificateur.")

section("Conclusion")
p("Les assistants complètent la plateforme du côté du voyageur : avant le départ, ils construisent un itinéraire "
  "adapté au budget ; sur place, ils répondent aux questions culturelles et pratiques, par écrit ou à la voix.")

# ---- Chapter 7 ----------------------------------------------------------------------------------
chapter("Résultats, limites et perspectives")
section("Principaux constats")
table([
    ["Constat", "Valeur", "Pour le voyageur", "Pour le gestionnaire"],
    ["Lieux décevants pour amis et solo", "Kuta Beach : 21,3 % de notes 1–2", "aborder avec prudence, demander conseil", "plan qualité ciblé"],
    ["Pépites peu visitées", "Bromo 4,67 ; Ullen Sentalu 4,30", "sorties de groupe à prévoir", "promouvoir ces sites"],
    ["Demande concentrée", "3 attractions = 48,1 % des visites", "éviter les heures de pointe", "répartir les flux"],
    ["Saisonnalité", "pic en août", "réserver tôt l'été", "promotions de basse saison"],
    ["Faible fidélité", "68 % de voyageurs à visite unique", "rejoindre la communauté", "messagerie, événements"],
], [3.6 * cm, 4.0 * cm, 3.8 * cm, TEXT_W - 11.4 * cm], "Principaux constats et actions associées")

section("Modèles prédictifs")
p("Deux modèles ont été entraînés pour aller au-delà de la description. L'évaluation est chronologique : "
  "entraînement sur les visites antérieures à 2018 (38 745 visites) et test sur 2018 à 2022 (14 185 visites), ce qui "
  "reproduit l'usage réel : prédire l'avenir à partir du passé. Les variables d'historique n'utilisent que les mois "
  "précédents, pour que le modèle ne voie jamais la réponse.")
table([
    ["Modèle (mode de visite)", "Accuracy", "Macro F1"],
    ["Référence : toujours « Couples »", "43,5 %", "0,121"],
    ["Random Forest, variables d'origine", "35,9 %", "0,263"],
    ["Random Forest, variables enrichies", "39,5 %", "0,281"],
    ["Random Forest, variables enrichies et suréchantillonnage", "42,5 %", "0,309"],
], [9.0 * cm, 2.6 * cm, TEXT_W - 11.6 * cm], "Prédiction du mode de visite (test 2018 à 2022)")
figure(ROOT / "reports/classification/confusion_matrix.png", "Matrice de confusion du modèle de mode de visite retenu", width=TEXT_W * 0.6)
p("Le modèle retenu améliore le macro F1 de 17 % par rapport au modèle d'origine. La référence obtient une bonne "
  "accuracy en répondant toujours « Couples », mais ne reconnaît jamais les autres segments ; la matrice montre que "
  "notre modèle confond surtout couples, familles et amis, des profils qui visitent les mêmes lieux.")
table([
    ["Modèle (note)", "MAE", "RMSE", "R²"],
    ["Référence : toujours la moyenne", "0,811", "1,030", "0,000"],
    ["Random Forest, variables d'origine", "0,811", "1,045", "−0,029"],
    ["Random Forest, variables enrichies", "0,811", "1,013", "0,034"],
], [8.0 * cm, 2.2 * cm, 2.2 * cm, TEXT_W - 12.4 * cm], "Prédiction de la note (test 2018 à 2022)")
p("La prédiction de la note reste limitée : avec seulement la date, l'origine et l'attraction, on dispose de peu "
  "d'information sur l'avis d'une personne. C'est un enseignement important : il vaut mieux montrer au voyageur la "
  "satisfaction mesurée de voyageurs semblables que lui promettre une note prédite peu fiable.")

section("Sécurité")
bullets([
    "La chaîne de connexion MongoDB n'est jamais envoyée au navigateur ; elle est lue côté serveur depuis un fichier "
    "non versionné.",
    "Chaque entrée est validée (Zod) et chaque identifiant vérifié dans la base avant toute écriture.",
    "Les paramètres d'URL sont analysés de façon défensive : une valeur invalide est ignorée.",
    "Le contenu affiché dans les infobulles de la carte est échappé.",
])

section("Limites")
bullets([
    "<b>Pas de mesure directe de la sécurité</b> : le dataset ne contient ni criminalité ni affluence ; la plateforme "
    "s'appuie sur la satisfaction des voyageurs et sur leurs échanges.",
    "<b>Données collaboratives initiales</b> : les premiers événements et conversations ont été créés pour la "
    "démonstration, à partir de voyageurs et d'attractions réels.",
    "<b>Destination unique</b> : les données portent sur l'Indonésie, pas encore sur le Maroc.",
])

section("Perspectives")
bullets([
    "Appliquer la plateforme aux destinations marocaines prisées des étudiants, avec des données locales.",
    "Ajouter des indicateurs de sécurité et d'affluence issus de sources ouvertes, et des signalements des voyageurs.",
    "Authentification des voyageurs et des gestionnaires, avec des rôles et un profil « étudiant ».",
    "Notifications en temps réel (change streams MongoDB ou WebSocket).",
    "Recommandations d'attractions et de compagnons de voyage fondées sur les attractions communes.",
    "Déploiement sur un hébergement Node.js et sur un cluster Atlas dédié.",
])

# ---- Conclusion ---------------------------------------------------------------------------------
chapter("Conclusion générale", numbered=False)
p("Ce projet est parti de nos propres voyages d'étudiants : ne pas savoir quel lieu vaut le déplacement, quel "
  "endroit aborder avec prudence, ni avec qui partager le trajet. En déployant 52 930 visites réelles dans MongoDB "
  "Atlas et en construisant TourEx au-dessus, nous avons montré que ces questions trouvent des réponses dans les "
  "données, à condition de regarder au-delà de la moyenne.")
p("La plateforme sert deux publics. Le voyageur dispose de rapports filtrés selon son profil, d'une carte, d'une "
  "messagerie, d'événements de groupe et d'assistants d'IA. Le gestionnaire dispose d'un tableau de bord, d'alertes "
  "et d'analyses qui transforment les données en décisions : c'est l'objectif même de la Business Intelligence "
  "appliquée au Big Data.")
p("Au-delà du résultat, ce projet nous a appris à confronter chaque choix aux données réelles et à être honnêtes sur "
  "leurs limites : corriger une moyenne biaisée par les petits échantillons, rééquilibrer une échelle de couleurs, "
  "vérifier un graphique généré par une IA, ou reconnaître qu'aucune donnée ne mesure la sécurité.")

chapter("Webographie", numbered=False)
for ref in [
    "MongoDB, <i>Documentation MongoDB Atlas, Atlas Charts et pipeline d'agrégation</i>, mongodb.com/docs.",
    "TanStack, <i>TanStack Start et TanStack Router</i>, tanstack.com.",
    "OpenStreetMap Foundation, <i>Nominatim Usage Policy</i> et <i>Tile Usage Policy</i>, osmfoundation.org.",
    "Leaflet, <i>An open-source JavaScript library for interactive maps</i>, leafletjs.com.",
    "Hugging Face, <i>Spaces documentation</i>, huggingface.co/docs/hub/spaces.",
    "FastAPI, <i>Concurrency and async / await</i>, fastapi.tiangolo.com.",
    "Google, <i>Gemini API documentation</i>, ai.google.dev.",
]:
    story.append(Paragraph(ref, S["bullet"], bulletText="•"))

doc = ReportDoc(OUT)
doc.multiBuild(story)
print(OUT)
