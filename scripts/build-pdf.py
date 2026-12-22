#!/usr/bin/env python3
"""Typeset a frozen edition into a print-ready PDF (6x9in, mirrored margins, embedded fonts).

    python3 scripts/build-pdf.py edition-1.json internet-bible-edition-1.pdf

Input is the JSON from /editions/<n>/export.json or scripts/export-edition.mjs.
Requires: pip install reportlab   (fonts: assets/fonts, Liberation Serif, SIL OFL)
Glyphs the font cannot draw (for example emoji) are dropped and reported so nothing prints as a blank box.
"""
import json, os, sys
from xml.sax.saxutils import escape
from reportlab.lib.enums import TA_CENTER, TA_JUSTIFY
from reportlab.lib.pagesizes import inch
from reportlab.lib.styles import ParagraphStyle
from reportlab.lib.units import inch as IN
from reportlab.pdfbase import pdfmetrics
from reportlab.pdfbase.ttfonts import TTFont
from reportlab.platypus import (BaseDocTemplate, Frame, NextPageTemplate, PageBreak, PageTemplate,
                                Paragraph, Spacer, Flowable, KeepTogether)
from reportlab.platypus.tableofcontents import TableOfContents

HERE = os.path.dirname(os.path.abspath(__file__))
FONTS = os.path.join(HERE, "..", "assets", "fonts")
for name, file in [("Serif", "LiberationSerif-Regular.ttf"), ("Serif-Bold", "LiberationSerif-Bold.ttf"),
                   ("Serif-Italic", "LiberationSerif-Italic.ttf"), ("Serif-BoldItalic", "LiberationSerif-BoldItalic.ttf")]:
    pdfmetrics.registerFont(TTFont(name, os.path.join(FONTS, file)))
pdfmetrics.registerFontFamily("Serif", normal="Serif", bold="Serif-Bold", italic="Serif-Italic", boldItalic="Serif-BoldItalic")
_cmap = pdfmetrics.getFont("Serif").face.charToGlyph
dropped = {}

def clean(text: str) -> str:
    out = []
    for ch in text:
        if ch in "\n\t" or ord(ch) in _cmap:
            out.append(ch)
        else:
            dropped[ch] = dropped.get(ch, 0) + 1
    return escape("".join(out).replace("\n", " "))

PAGE = (6 * IN, 9 * IN)
INNER, OUTER, TOP, BOTTOM = 0.85 * IN, 0.7 * IN, 0.75 * IN, 0.85 * IN   # inner = gutter side

S = {
    "title": ParagraphStyle("title", fontName="Serif", fontSize=34, leading=40, alignment=TA_CENTER, spaceBefore=2.0 * IN),
    "tag": ParagraphStyle("tag", fontName="Serif-Italic", fontSize=13, leading=18, alignment=TA_CENTER, spaceBefore=10),
    "legal": ParagraphStyle("legal", fontName="Serif", fontSize=9, leading=12.5, spaceAfter=7),
    "contents_h": ParagraphStyle("ch", fontName="Serif", fontSize=18, leading=22, alignment=TA_CENTER, spaceAfter=16),
    "book": ParagraphStyle("book", fontName="Serif", fontSize=26, leading=30, alignment=TA_CENTER, spaceBefore=1.4 * IN, spaceAfter=4, wordSpace=2),
    "sub": ParagraphStyle("sub", fontName="Serif-Italic", fontSize=13, leading=17, alignment=TA_CENTER, spaceAfter=18),
    "chapter": ParagraphStyle("chapter", fontName="Serif", fontSize=12, leading=16, alignment=TA_CENTER, spaceBefore=18, spaceAfter=10, keepWithNext=1),
    "verse": ParagraphStyle("verse", fontName="Serif", fontSize=10.5, leading=14.6, alignment=TA_JUSTIFY, leftIndent=20, bulletIndent=0, bulletFontName="Serif-Bold", bulletFontSize=7.5, spaceAfter=5.5, allowWidows=0, allowOrphans=0),
}

class Marker(Flowable):
    """Zero-size flowable: records the physical page where the numbered body begins."""
    def __init__(self, kind): super().__init__(); self.kind = kind; self.width = self.height = 0
    def draw(self): pass

class BookDoc(BaseDocTemplate):
    def __init__(self, path, meta, **kw):
        super().__init__(path, pagesize=PAGE, title=meta["title"], author="The Internet Bible contributors", subject=meta["subject"], **kw)
        self.body_start = 10**6
        self.meta = meta
        w, h = PAGE
        def frame(inner_left):
            x = INNER if inner_left else OUTER
            return Frame(x, BOTTOM, w - INNER - OUTER, h - TOP - BOTTOM, id="f", leftPadding=0, rightPadding=0, topPadding=0, bottomPadding=0)
        self.addPageTemplates([
            PageTemplate(id="front", frames=[frame(True)], onPage=self.draw_front),
            PageTemplate(id="body", frames=[frame(True)], onPage=self.draw_body),
        ])

    def folio(self, canv, text):
        canv.setFont("Serif", 9.5); canv.drawCentredString(PAGE[0] / 2, BOTTOM * 0.45, text)

    def draw_front(self, canv, doc):
        pass  # title and legal pages carry no folio

    def draw_body(self, canv, doc):
        n = doc.page - self.body_start + 1
        if n >= 1:
            self.folio(canv, str(n))
            canv.setFont("Serif", 8); canv.setFillGray(0.35)
            canv.drawString(INNER if n % 2 else OUTER, PAGE[1] - TOP * 0.55, "THE INTERNET BIBLE")
            canv.setFillGray(0)

    def afterFlowable(self, f):
        if isinstance(f, Marker) and f.kind == "body":
            self.body_start = self.page
        if isinstance(f, Paragraph):
            st = f.style.name
            if st in ("book", "chapter"):
                text = f.getPlainText()
                if st == "book":
                    self.cur_book = text
                key = f"{st}-{self.cur_book}-{text}"  # deterministic: identical on every pass, so the contents settle
                self.canv.bookmarkPage(key)
                self.canv.addOutlineEntry(text, key, level=0 if st == "book" else 1, closed=(st == "chapter"))
                if st == "book":
                    self.notify("TOCEntry", (0, text, self.page - self.body_start + 1, key))
    cur_book = ""

def build(src, dst):
    data = json.load(open(src, encoding="utf-8"))
    ed, verses = data["edition"], data["verses"]
    meta = {"title": f"The Internet Bible — {ed['name']}", "subject": "A community-created parody. Something we all build together."}
    doc = BookDoc(dst, meta)
    toc = TableOfContents()
    toc.levelStyles = [ParagraphStyle("t0", fontName="Serif", fontSize=11, leading=20, leftIndent=0, rightIndent=24)]
    toc.dotsMinLevel = 0

    story = [
        Paragraph("The Internet Bible", S["title"]), Paragraph(clean(ed["name"]), S["tag"]),
        Paragraph("Something we all build together.", S["tag"]), PageBreak(),
        Spacer(1, 3.4 * IN),
        Paragraph("The Internet Bible is a community-created parody. It is not an authentic religious text and claims no religious authority.", S["legal"]),
        Paragraph(clean(f"{ed['name']}. Frozen {ed['frozen_at'][:10]}. {ed['verse_count']} verses in {ed['chapter_count']} chapters, written by anonymous contributors and kept by community vote. Verse references are permanent; a verse removed by the community leaves its number unused."), S["legal"]),
        Paragraph(clean(f"Content fingerprint (SHA-256 of the accepted text): {ed['content_hash']}"), S["legal"]),
        PageBreak(), Paragraph("Contents", S["contents_h"]), toc, NextPageTemplate("body"), PageBreak(), Marker("body"),
    ]

    cur_book = cur_ch = None
    first_book = True
    for v in verses:
        if v["book_slug"] != cur_book:
            if not first_book: story.append(PageBreak())
            first_book = False
            cur_book, cur_ch = v["book_slug"], None
            story.append(Paragraph(clean(v["book_title"]).upper(), S["book"]))
            if v.get("book_subtitle"): story.append(Paragraph(clean(v["book_subtitle"]), S["sub"]))
        if v["chapter"] != cur_ch:
            cur_ch = v["chapter"]
            story.append(Paragraph(f"CHAPTER {cur_ch}", S["chapter"]))
        story.append(Paragraph(clean(v["body"]), S["verse"], bulletText=str(v["verse"])))
    doc.multiBuild(story, maxPasses=6)
    return dropped

if __name__ == "__main__":
    if len(sys.argv) != 3:
        sys.exit("usage: build-pdf.py <edition.json> <out.pdf>")
    lost = build(sys.argv[1], sys.argv[2])
    if lost:
        print("WARNING: dropped characters the print font cannot draw:", {repr(k): n for k, n in lost.items()}, file=sys.stderr)
    print("wrote", sys.argv[2])
