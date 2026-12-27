# Politik Verständlich

Eine deutschsprachige Website zum Nachlesen von Wahlprogrammen. Die PDF-Datei wird im Browser ausgelesen. Für eine Analyse schickt die Website den extrahierten Text über einen Vercel-Endpunkt an Google Gemini; jede Fundstelle wird vor der Anzeige mit dem ausgewählten Programm abgeglichen.

## Auf Vercel veröffentlichen

1. Dieses GitHub-Repository in Vercel importieren. Vercel erkennt Vite und die Serverfunktion in `api/analyze.js`.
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

## Datenschutz und Nutzung

- Der Gemini-Key wird nur auf dem Server verwendet; es gibt kein API-Key-Feld in der Website.
- Die Website und der Analyse-Endpunkt sind öffentlich; es gibt weder Anmeldung noch CAPTCHA. Besucher oder automatisierte Anfragen können euer gemeinsames Gemini-Kontingent verbrauchen. Die Prüfung der Website-Adresse ersetzt keinen Zugangsschutz. Beobachte und begrenze die API-Nutzung bei Google und Vercel.
- Das PDF wird nicht hochgeladen. Beim Start einer Analyse werden sein ausgelesener Volltext und die Frage über Vercel an Google Gemini gesendet.
- Wichtige Aussagen immer anhand der angezeigten Originalabsätze überprüfen.
