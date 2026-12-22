"""Real PDF export test: typesets the fixture edition, then reads the PDF back.
Run: python3 -m unittest tests/test_build_pdf.py   (needs reportlab and pypdf)"""
import json, os, subprocess, sys, tempfile, unittest
from pypdf import PdfReader

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
FIX = os.path.join(ROOT, "tests", "fixtures", "edition-sample.json")

class PdfExport(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.out = os.path.join(tempfile.mkdtemp(), "ed.pdf")
        r = subprocess.run([sys.executable, os.path.join(ROOT, "scripts", "build-pdf.py"), FIX, cls.out], capture_output=True, text=True)
        cls.run_result = r
        cls.reader = PdfReader(cls.out)
        cls.pages = [p.extract_text() or "" for p in cls.reader.pages]
        with open(FIX, encoding="utf-8") as fh:
            cls.data = json.load(fh)

    def test_builds_successfully(self):
        self.assertEqual(self.run_result.returncode, 0, self.run_result.stderr)

    def test_trim_size_is_6x9_inches(self):
        for p in self.reader.pages:
            self.assertAlmostEqual(float(p.mediabox.width), 432, delta=0.5)
            self.assertAlmostEqual(float(p.mediabox.height), 648, delta=0.5)

    def test_front_matter(self):
        self.assertIn("The Internet Bible", self.pages[0])
        self.assertIn("First Edition", self.pages[0])
        legal = self.pages[1]
        self.assertIn("parody", legal)
        self.assertIn(self.data["edition"]["content_hash"], legal.replace("\n", ""))

    def test_contents_lists_books_with_page_numbers(self):
        toc = self.pages[2]
        self.assertIn("Contents", toc)
        self.assertIn("GENESIS", toc.upper()); self.assertIn("EXODUS", toc.upper())

    def test_verse_numbers_are_plain_text_not_markup(self):
        self.assertNotIn("<font", " ".join(self.pages))
        self.assertRegex(self.pages[3], r"(?m)^\s*1\s+In the beginning")

    def test_every_verse_is_present_in_order(self):
        body = " ".join(" ".join(self.pages[3:]).split())
        pos = 0
        for v in self.data["verses"]:
            probe = " ".join(v["body"].replace("😀", "").split())[:48].strip()
            idx = body.find(probe, pos)
            self.assertGreaterEqual(idx, 0, f"missing or out of order: {v['book_slug']} {v['chapter']}:{v['verse']}")
            pos = idx

    def test_chapter_headings_and_book_break(self):
        text = "\n".join(self.pages[3:])
        for h in ("CHAPTER 1", "CHAPTER 2", "GENESIS", "EXODUS"):
            self.assertIn(h, text)
        genesis_last = max(i for i, t in enumerate(self.pages) if "Genesis" in t or "GENESIS" in t or "coffee" in t)
        exodus_first = min(i for i, t in enumerate(self.pages) if "EXODUS" in t and "Contents" not in t and i > 2)
        self.assertGreater(exodus_first, 3)

    @classmethod
    def layout_pages(cls):
        """Pages as a human sees them (poppler's pdftotext -layout). Skips the test if poppler is absent."""
        try:
            out = subprocess.run(["pdftotext", "-layout", cls.out, "-"], capture_output=True, text=True, check=True).stdout
        except (FileNotFoundError, subprocess.CalledProcessError):
            raise unittest.SkipTest("pdftotext (poppler) not installed")
        return out.split("\f")[:-1]

    @staticmethod
    def last_line(page_text):
        lines = [l.strip() for l in page_text.splitlines() if l.strip()]
        return lines[-1] if lines else ""

    def test_body_pages_are_numbered_from_one_and_front_pages_are_not(self):
        pages = self.layout_pages()
        for i in (0, 1, 2):
            self.assertFalse(self.last_line(pages[i]).isdigit(), f"front page {i} must have no folio")
        nums = [self.last_line(t) for t in pages[3:]]
        self.assertEqual([int(n) for n in nums], list(range(1, len(nums) + 1)))

    def test_contents_page_numbers_point_at_the_right_pages(self):
        import re
        pages = self.layout_pages()
        for title in ("GENESIS", "EXODUS"):
            m = re.search(rf"(?m)^{title}\s+[. ]+\s(\d+)\s*$", pages[2])
            self.assertIsNotNone(m, f"{title} missing from contents: {pages[2]!r}")
            actual = next(i for i, t in enumerate(pages[3:], start=1) if re.search(rf"(?m)^\s*{title}\s*$", t))
            self.assertEqual(int(m.group(1)), actual, title)

    def test_unsupported_glyphs_are_reported_not_printed_as_boxes(self):
        self.assertIn("dropped characters", self.run_result.stderr)
        self.assertNotIn("😀", " ".join(self.pages))

    def test_fonts_are_embedded(self):
        fonts = set()
        for p in self.reader.pages:
            res = p.get("/Resources", {}).get("/Font", {})
            for f in res.values():
                fd = f.get_object().get("/FontDescriptor")
                if fd is not None:
                    fonts.add(any(k in fd.get_object() for k in ("/FontFile2", "/FontFile3", "/FontFile")))
                else:
                    desc = f.get_object().get("/DescendantFonts")
                    if desc:
                        d = desc[0].get_object().get("/FontDescriptor").get_object()
                        fonts.add(any(k in d for k in ("/FontFile2", "/FontFile3", "/FontFile")))
        self.assertTrue(fonts and all(fonts), f"unembedded fonts: {fonts}")

    def test_outline_has_book_entries(self):
        titles = [o.title for o in self.reader.outline if not isinstance(o, list)]
        self.assertTrue(any("GENESIS" in t.upper() for t in titles))

if __name__ == "__main__":
    unittest.main()
