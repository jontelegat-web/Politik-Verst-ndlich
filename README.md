# Politik Verständlich

Eine deutschsprachige Website zum Nachlesen von Wahlprogrammen. Beim PDF-Upload extrahiert eine Python-Funktion auf Vercel die Textblöcke automatisch. Die Website zeigt den Text mit PDF-Seiten und IDs an und schickt ihn erst bei einer Analyse über einen Vercel-Endpunkt an Google Gemini.

## Auf Vercel veröffentlichen

1. Dieses GitHub-Repository in Vercel importieren. Vercel erkennt das Vite-Frontend sowie `api/analyze.js` und `api/extract.py`; PyMuPDF ist in `requirements.txt` eingetragen.
2. In Vercel unter **Project Settings → Environment Variables** diese Variablen eintragen:

   | Variable | Verwendung |
   |---|---|
   | `GEMINI_API_KEY` | Geheimer Gemini-Key; wird ausschließlich von der Serverfunktion gelesen |
   | `GEMINI_MODEL` | Optional; Standard ist `gemini-flash-latest` |
   | `APP_ALLOWED_ORIGIN` | Optional; genaue Website-Adresse, zum Beispiel `https://dein-projekt.vercel.app` |

   Eine lokale `.env`-Datei wird nicht automatisch zu Vercel hochgeladen. Trage `GEMINI_API_KEY` dort direkt als geheime Umgebungsvariable ein. Lade `.env` niemals ins Repository hoch.

3. Speichere die Variablen und starte in Vercel einen neuen Deployment-Build.

Neue Pushes auf den verbundenen GitHub-Branch lösen danach automatisch ein Deployment auf Vercel aus. GitHub Pages wird für diese Version nicht verwendet.

## Lokal prüfen

```powershell
npm ci
npm test
npm run build
```

Den Python-Extraktor kannst du so testen:

```powershell
python -m unittest discover -s tests -p "test_*.py"
```

## Datenschutz und Nutzung

- Der Gemini-Key wird nur auf dem Server verwendet; es gibt kein API-Key-Feld in der Website.
- Die Website und der Analyse-Endpunkt sind öffentlich; es gibt weder Anmeldung noch CAPTCHA. Besucher oder automatisierte Anfragen können euer gemeinsames Gemini-Kontingent verbrauchen. Die Prüfung der Website-Adresse ersetzt keinen Zugangsschutz. Beobachte und begrenze die API-Nutzung bei Google und Vercel.
- Beim Upload wird die PDF zur Textextraktion an Vercel gesendet und dort nur während der Anfrage verarbeitet, nicht dauerhaft gespeichert. Für die Gemini-Analyse werden anschließend die extrahierten Textblöcke und die Frage an Google Gemini gesendet.
- Wichtige Aussagen immer anhand der angezeigten Textblöcke und im PDF überprüfen.

## Automatischer Ablauf

Wähle in der Website direkt die PDF aus. Die Python-Funktion auf Vercel extrahiert den Text und die PDF-Seiten. Danach zeigt die Website die Textblöcke an und schaltet die Fragen frei. Die PDF darf wegen des Vercel-Limits höchstens 4 MB groß sein.

Die IDs bezeichnen automatisch erkannte PDF-Textblöcke, nicht zwingend gedruckte Absätze. Der Text wird nicht nachträglich umformuliert; die Lesereihenfolge liefert PyMuPDF. Scans ohne Textebene benötigen OCR. Spalten, Tabellen und ungewöhnliche Layouts können die Lesereihenfolge beeinflussen. Prüfe wichtige Fundstellen deshalb immer im PDF.

## Optional: Textdateien lokal erzeugen

Wenn du zusätzlich eine Markdown- und JSON-Datei zum Prüfen möchtest, installiere PyMuPDF:

```powershell
python -m pip install -r requirements.txt
```

Dann das PDF mit seinem Pfad an das Skript übergeben:

```powershell
python vorbereiten.py "C:\Pfad\zum\Wahlprogramm.pdf"
```

Das Skript erstellt in `daten\aufbereitet` zwei Dateien:

- `.md`: lesbare Textkopie mit einer Überschrift pro PDF-Seite, Textblock-IDs wie `S12-A3` und extrahierten Zeilenumbrüchen.
- `.json`: dieselben strukturierten Textblöcke wie die automatische Web-Extraktion.

Das Skript übernimmt alle von PyMuPDF gefundenen Textblöcke und entfernt keine wiederkehrenden Kopf- oder Fußzeilen. Die PDF-Seiten werden vollständig nummeriert, auch wenn eine Seite keinen auslesbaren Text enthält.
