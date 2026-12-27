import argparse
import json
from pathlib import Path

from pdf_text import als_markdown, extrahiere_pdf

PROJEKT_ORDNER = Path(__file__).resolve().parent
STANDARD_AUSGABE = PROJEKT_ORDNER / "daten" / "aufbereitet"


def main():
    parser = argparse.ArgumentParser(
        description="Extrahiert PDF-Text mit Seiten- und Textblock-IDs für die Webapp."
    )
    parser.add_argument("pdf", type=Path, help="Pfad zur Wahlprogramm-PDF")
    parser.add_argument(
        "--ausgabeordner",
        type=Path,
        default=STANDARD_AUSGABE,
        help=f"Zielordner (Standard: {STANDARD_AUSGABE})",
    )
    argumente = parser.parse_args()

    if not argumente.pdf.is_file():
        parser.error(f"PDF-Datei nicht gefunden: {argumente.pdf}")

    daten = extrahiere_pdf(argumente.pdf)
    argumente.ausgabeordner.mkdir(parents=True, exist_ok=True)
    json_pfad = argumente.ausgabeordner / f"{argumente.pdf.stem}.json"
    markdown_pfad = argumente.ausgabeordner / f"{argumente.pdf.stem}.md"

    json_pfad.write_text(
        json.dumps(daten, ensure_ascii=False, indent=2) + "\n",
        encoding="utf-8",
    )
    markdown_pfad.write_text(als_markdown(daten), encoding="utf-8")

    print(f"Fertig: {daten['seiten_anzahl']} PDF-Seiten, {len(daten['absaetze'])} Textblöcke.")
    print(f"Für die Webapp: {json_pfad}")
    print(f"Zum Prüfen:     {markdown_pfad}")
    if daten["seiten_ohne_text"]:
        seiten = ", ".join(str(nr) for nr in daten["seiten_ohne_text"])
        print(f"Warnung: Auf diesen Seiten wurde kein Text gefunden: {seiten}.")
        print("Falls es Scans sind, kann dieses Skript sie nicht ohne OCR lesen.")
    if not daten["absaetze"]:
        print("Es wurde kein maschinenlesbarer Text gefunden; die Webapp kann die Datei nicht analysieren.")


if __name__ == "__main__":
    main()
