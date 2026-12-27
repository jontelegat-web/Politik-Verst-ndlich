import re
from pathlib import Path

import pymupdf

FORMAT = "politik-verstaendlich-text-v1"


def extrahiere_pdf(pfad, name=None):
    """Extrahiert alle Textblöcke und behält PDF-Seiten und Zeilenumbrüche bei."""
    if isinstance(pfad, bytes):
        pdf_name = name or "Wahlprogramm"
        dokument = pymupdf.open(stream=pfad, filetype="pdf")
    else:
        pdf_pfad = Path(pfad)
        pdf_name = pdf_pfad.stem
        dokument = pymupdf.open(pdf_pfad)

    absaetze = []
    seiten_ohne_text = []

    with dokument:
        if dokument.needs_pass:
            raise ValueError("Das PDF ist passwortgeschützt. Bitte wähle ein ungeschütztes PDF.")

        seiten_anzahl = dokument.page_count
        for seiten_nr, seite in enumerate(dokument, 1):
            anzahl_vor_seite = len(absaetze)
            for block in seite.get_text("blocks", sort=True):
                x0, y0, x1, y1, text, _block_nr, block_typ = block
                if block_typ != 0:
                    continue

                text = text.rstrip("\r\n")
                if not text.strip():
                    continue

                absatz_nr = len(absaetze) - anzahl_vor_seite + 1
                absaetze.append(
                    {
                        "id": f"S{seiten_nr}-A{absatz_nr}",
                        "seite": seiten_nr,
                        "absatz": absatz_nr,
                        "text": text,
                        "bbox": [round(float(wert), 2) for wert in (x0, y0, x1, y1)],
                    }
                )

            if len(absaetze) == anzahl_vor_seite:
                seiten_ohne_text.append(seiten_nr)

    return {
        "format": FORMAT,
        "name": pdf_name,
        "seiten_anzahl": seiten_anzahl,
        "seiten_ohne_text": seiten_ohne_text,
        "absaetze": absaetze,
    }


def _codezaun(text):
    laengen = {
        zeichen: max(
            (len(lauf.group()) for lauf in re.finditer(re.escape(zeichen) + r"+", text)),
            default=0,
        )
        for zeichen in ("`", "~")
    }
    zeichen = min(laengen, key=laengen.get)
    return zeichen * max(3, laengen[zeichen] + 1)


def als_markdown(daten):
    """Schreibt eine lesbare Textkopie mit expliziten Seiten- und Block-IDs."""
    zeilen = [
        f"# Extrahierter Programmtext: {daten['name']}",
        "",
        f"PDF-Seiten: {daten['seiten_anzahl']}",
        f"Textblöcke: {len(daten['absaetze'])}",
        "",
        (
            "Die IDs bezeichnen automatisch erkannte PDF-Textblöcke, nicht zwingend "
            "gedruckte Absätze. Der Text wird nicht umformuliert; die Lesereihenfolge "
            "liefert PyMuPDF. Scans ohne Textebene benötigen OCR."
        ),
        "",
    ]

    for seiten_nr in range(1, daten["seiten_anzahl"] + 1):
        zeilen.extend([f"## PDF-Seite {seiten_nr}", ""])
        seitenbloecke = [a for a in daten["absaetze"] if a["seite"] == seiten_nr]
        if not seitenbloecke:
            zeilen.extend(["_Kein auslesbarer Text auf dieser PDF-Seite._", ""])
            continue

        for absatz in seitenbloecke:
            bereich = ", ".join(f"{wert:.2f}" for wert in absatz["bbox"])
            zaun = _codezaun(absatz["text"])
            zeilen.extend(
                [
                    f"### [{absatz['id']}] · Textblock {absatz['absatz']}",
                    f"PDF-Bereich (Punkte): {bereich}",
                    "",
                    zaun + "text",
                    absatz["text"],
                    zaun,
                    "",
                ]
            )

    return "\n".join(zeilen).rstrip() + "\n"
