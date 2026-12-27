import json
import os
import sys
import unittest
from io import BytesIO
from pathlib import Path
from unittest.mock import patch

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

import pymupdf

from api.extract import MAX_PDF_BYTES, handler as ExtractHandler


class FakeHandler(ExtractHandler):
    def __init__(self, body, headers):
        self.rfile = BytesIO(body)
        self.wfile = BytesIO()
        self.headers = headers
        self.status_code = None
        self.response_headers = {}

    def send_response(self, status_code, message=None):
        self.status_code = status_code

    def send_header(self, name, value):
        self.response_headers[name] = value

    def end_headers(self):
        pass


def create_pdf():
    document = pymupdf.open()
    document.new_page().insert_text((72, 72), "Ein extrahierter Textblock.", fontsize=11)
    pdf_bytes = document.tobytes()
    document.close()
    return pdf_bytes


def create_handler(body, origin="http://localhost:4173", content_type="application/pdf", content_length=None):
    headers = {
        "Origin": origin,
        "Content-Type": content_type,
        "Content-Length": str(len(body) if content_length is None else content_length),
    }
    return FakeHandler(body, headers)


class ExtractApiTests(unittest.TestCase):
    def test_extracts_pdf_and_returns_structured_text_blocks(self):
        request = create_handler(create_pdf())
        with patch.dict(os.environ, {"NODE_ENV": "development"}):
            request.do_POST()

        self.assertEqual(request.status_code, 200)
        self.assertEqual(request.response_headers["Cache-Control"], "no-store")
        response = json.loads(request.wfile.getvalue())
        self.assertEqual(response["seiten_anzahl"], 1)
        self.assertEqual(response["absaetze"][0]["id"], "S1-A1")
        self.assertEqual(response["absaetze"][0]["text"], "Ein extrahierter Textblock.")

    def test_rejects_untrusted_origins_and_oversized_files(self):
        untrusted = create_handler(create_pdf(), origin="https://attacker.example")
        oversized = create_handler(
            b"",
            origin="https://app.example",
            content_length=MAX_PDF_BYTES + 1,
        )
        with patch.dict(
            os.environ,
            {"NODE_ENV": "production", "APP_ALLOWED_ORIGIN": "https://app.example"},
            clear=False,
        ):
            untrusted.do_POST()
            oversized.do_POST()

        self.assertEqual(untrusted.status_code, 403)
        self.assertEqual(oversized.status_code, 413)

    def test_reports_unreadable_or_scanned_pdfs(self):
        invalid_pdf = create_handler(b"not a PDF")
        scanned_pdf_document = pymupdf.open()
        scanned_pdf_document.new_page()
        scanned_pdf = scanned_pdf_document.tobytes()
        scanned_pdf_document.close()
        scanned_pdf_request = create_handler(scanned_pdf)

        with patch.dict(os.environ, {"NODE_ENV": "development"}):
            invalid_pdf.do_POST()
            scanned_pdf_request.do_POST()

        self.assertEqual(invalid_pdf.status_code, 400)
        self.assertEqual(scanned_pdf_request.status_code, 422)


if __name__ == "__main__":
    unittest.main()
