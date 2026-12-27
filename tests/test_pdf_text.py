import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pymupdf

from pdf_text import als_markdown, extrahiere_pdf


class PdfTextTests(unittest.TestCase):
    def test_extracts_page_scoped_text_blocks_without_rewriting_text(self):
        with tempfile.TemporaryDirectory() as temporary_directory:
            pdf_path = Path(temporary_directory) / "programm.pdf"
            document = pymupdf.open()
            page = document.new_page()
            page.insert_text((72, 72), "Wort-\nzeile mit Zeilenumbruch.", fontsize=11)
            page.insert_text((72, 120), "Zweiter Textblock.", fontsize=11)
            document.new_page()
            document.save(pdf_path)
            document.close()

            extraction = extrahiere_pdf(pdf_path)

        self.assertEqual(extraction["seiten_anzahl"], 2)
        self.assertEqual(extraction["seiten_ohne_text"], [2])
        self.assertEqual(
            [block["id"] for block in extraction["absaetze"]],
            ["S1-A1", "S1-A2"],
        )
        self.assertIn("Wort-", extraction["absaetze"][0]["text"])
        self.assertIn("zeile mit Zeilenumbruch.", extraction["absaetze"][0]["text"])
        self.assertEqual(len(extraction["absaetze"][0]["bbox"]), 4)

        markdown = als_markdown(extraction)
        self.assertIn("## PDF-Seite 1", markdown)
        self.assertIn("## PDF-Seite 2", markdown)
        self.assertIn("[S1-A1]", markdown)
        self.assertIn("_Kein auslesbarer Text auf dieser PDF-Seite._", markdown)

    def test_markdown_code_fence_does_not_conflict_with_extracted_backticks(self):
        markdown = als_markdown(
            {
                "name": "Programm",
                "seiten_anzahl": 1,
                "absaetze": [
                    {
                        "id": "S1-A1",
                        "seite": 1,
                        "absatz": 1,
                        "text": "Text mit ``` innerhalb des Blocks.",
                        "bbox": [0, 0, 10, 10],
                    }
                ],
            }
        )

        self.assertIn("~~~text\nText mit ``` innerhalb des Blocks.\n~~~", markdown)


if __name__ == "__main__":
    unittest.main()
