import json
import os
from http.server import BaseHTTPRequestHandler
from urllib.parse import urlsplit

import pymupdf

from pdf_text import extrahiere_pdf

MAX_PDF_BYTES = 4_000_000
MAX_PARAGRAPHS = 20_000
MAX_PARAGRAPH_CHARACTERS = 40_000
MAX_DOCUMENT_CHARACTERS = 1_000_000
MAX_RESPONSE_BYTES = 4_000_000


class RequestError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def _hostname(value):
    try:
        url = urlsplit(value if "://" in value else f"https://{value}")
        if url.scheme not in ("http", "https"):
            return None
        return url.hostname.lower() if url.hostname else None
    except ValueError:
        return None


def _origin_is_allowed(origin):
    if not origin:
        return False

    request_host = _hostname(origin)
    if not request_host:
        return False

    allowed_hosts = set()
    for value in (
        os.getenv("VERCEL_URL"),
        os.getenv("VERCEL_PROJECT_PRODUCTION_URL"),
        os.getenv("APP_ALLOWED_ORIGIN"),
    ):
        host = _hostname(value) if value else None
        if host:
            allowed_hosts.add(host)
    if request_host in allowed_hosts:
        return True
    return os.getenv("NODE_ENV") != "production" and request_host in ("localhost", "127.0.0.1")


def _send_json(response, status, body, headers=None):
    payload = json.dumps(body, ensure_ascii=False).encode("utf-8")
    response.send_response(status)
    response.send_header("Content-Type", "application/json; charset=utf-8")
    response.send_header("Cache-Control", "no-store")
    response.send_header("Content-Length", str(len(payload)))
    for name, value in (headers or {}).items():
        response.send_header(name, value)
    response.end_headers()
    response.wfile.write(payload)


def _validate_extraction(extraction):
    text_blocks = extraction["absaetze"]
    if not text_blocks:
        raise RequestError(422, "Im PDF wurde kein maschinenlesbarer Text gefunden. Scans benötigen OCR.")
    if len(text_blocks) > MAX_PARAGRAPHS:
        raise RequestError(413, "Das PDF enthält zu viele Textblöcke für die Website.")

    total_characters = 0
    for block in text_blocks:
        if len(block["text"]) > MAX_PARAGRAPH_CHARACTERS:
            raise RequestError(413, "Ein Textblock ist zu lang für die Website.")
        total_characters += len(block["text"])
        if total_characters > MAX_DOCUMENT_CHARACTERS:
            raise RequestError(413, "Der extrahierte Programmtext ist zu lang für eine Analyse.")


class handler(BaseHTTPRequestHandler):
    def do_POST(self):
        if not _origin_is_allowed(self.headers.get("Origin")):
            _send_json(self, 403, {"error": "Diese Website darf keine PDF-Extraktion anfragen."})
            return

        content_type = self.headers.get("Content-Type", "").split(";", 1)[0].strip().lower()
        if content_type != "application/pdf":
            _send_json(self, 415, {"error": "Bitte sende eine PDF-Datei."})
            return

        try:
            content_length = int(self.headers.get("Content-Length", ""))
        except ValueError:
            _send_json(self, 400, {"error": "Die PDF-Anfrage enthält keine gültige Dateigröße."})
            return
        if content_length < 1:
            _send_json(self, 400, {"error": "Die PDF-Datei ist leer."})
            return
        if content_length > MAX_PDF_BYTES:
            _send_json(self, 413, {"error": "Die PDF darf höchstens 4 MB groß sein."})
            return

        pdf_bytes = self.rfile.read(content_length)
        if len(pdf_bytes) != content_length:
            _send_json(self, 400, {"error": "Die PDF-Datei wurde nicht vollständig übertragen."})
            return

        try:
            extraction = extrahiere_pdf(pdf_bytes)
            _validate_extraction(extraction)
            payload = json.dumps(extraction, ensure_ascii=False).encode("utf-8")
            if len(payload) > MAX_RESPONSE_BYTES:
                raise RequestError(413, "Der extrahierte Text ist zu groß für die Website.")
        except RequestError as error:
            _send_json(self, error.status, {"error": str(error)})
            return
        except (pymupdf.FileDataError, ValueError):
            _send_json(self, 400, {"error": "Die PDF konnte nicht gelesen werden. Prüfe die Datei und ihren Passwortschutz."})
            return

        self.send_response(200)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(payload)))
        self.end_headers()
        self.wfile.write(payload)

    def do_GET(self):
        _send_json(self, 405, {"error": "Diese Anfrage ist nicht erlaubt."}, {"Allow": "POST"})
