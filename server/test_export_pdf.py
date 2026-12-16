"""Regression tests for member review PDFs. Run python server/test_export_pdf.py."""
import tempfile
import json
import unittest
from pathlib import Path

import pymupdf
from export_pdf import export_report_to_pdf, member_ratings


class MemberReportTest(unittest.TestCase):
    def test_explicit_ratings_only(self):
        self.assertEqual(member_ratings("R1 — High payment amount\nR2: low visibility"), {"1": set(), "2": set()})
        self.assertEqual(member_ratings("R1: High\nR1: High\nR2 — Low risk"), {"1": {"high"}, "2": {"low"}})
        self.assertEqual(member_ratings("R1: High\nR1: Low"), {"1": {"high", "low"}})
        self.assertEqual(member_ratings("### R1\n## New section\nSeverity: Low"), {"1": set()})

    def test_rendered_multiline_ratings(self):
        review = {
            "title": "Clause clash", "date": "2026-12-16", "files": ["agreement.txt", "order.txt"],
            "highlights": ["Overview", "Payments", "* **Affected Party:** Both", "Confirm deadline"],
            "sections": ["Two files", "Payment terms",
                         "### Risk R1: Payment contradiction\n* **Severity:** High\n"
                         "### Risk R2: Precedence\n- **Severity:** Medium", "Confirm deadline"],
            "sources": ["[1] within 30 days", "[2] within 60 days"],
        }
        with tempfile.TemporaryDirectory() as folder:
            source = Path(folder) / "review.json"
            output = Path(folder) / "review.pdf"
            source.write_text(json.dumps({"member_review": review}), encoding="utf-8")
            export_report_to_pdf(str(source), str(output))
            with pymupdf.open(output) as document:
                text = " ".join(" ".join(page.get_text() for page in document).split())
            self.assertIn("1 High Risks", text)
            self.assertIn("1 Medium Risks", text)
            self.assertNotIn("**Affected Party", text)
            self.assertIn("within 30 days", text)
            self.assertIn("within 60 days", text)


if __name__ == "__main__":
    unittest.main()
