# Politik Verständlich

Eine deutschsprachige Website zum Nachlesen von Wahlprogrammen. Die PDF-Datei wird im Browser ausgelesen. Für eine Analyse schickt die Website den extrahierten Text über einen geschützten Vercel-Endpunkt an Google Gemini; jede Fundstelle wird vor der Anzeige mit dem ausgewählten Programm abgeglichen.

## Auf Vercel veröffentlichen

1. Dieses GitHub-Repository in Vercel importieren. Vercel erkennt Vite und die Serverfunktion in `api/analyze.js`.
2. In Cloudflare Turnstile eine Website für deine Vercel-Adresse anlegen und Website-Key sowie Secret-Key notieren.
3. In Vercel unter **Project Settings → Environment Variables** diese Variablen eintragen:

   | Variable | Verwendung |
   |---|---|
   | `GEMINI_API_KEY` | Geheimer Gemini-Key; wird ausschließlich von der Serverfunktion gelesen |
   | `TURNSTILE_SECRET_KEY` | Geheimer Cloudflare-Key zur Prüfung der Bot-Schutz-Antwort |
   | `VITE_TURNSTILE_SITE_KEY` | Öffentlicher Cloudflare-Website-Key für das Widget im Browser |
   | `GEMINI_MODEL` | Optional; Standard ist `gemini-flash-latest` |
   | `APP_ALLOWED_ORIGIN` | Optional; genaue Website-Adresse, zum Beispiel `https://dein-projekt.vercel.app` |

   Der öffentliche Website-Key darf im Browser stehen. Die beiden Secret-Keys gehören **nur** in Vercels Environment Variables. Eine lokale `.env`-Datei wird nicht automatisch zu Vercel hochgeladen: Trage die drei Key-Werte direkt in Vercels Einstellungsmaske ein. Lade `.env` niemals ins Repository hoch.

4. Trage in Cloudflare Turnstile genau die Domain der veröffentlichten Website ein.
5. Speichere die Variablen und starte in Vercel einen neuen Deployment-Build.

Neue Pushes auf den verbundenen GitHub-Branch lösen danach automatisch ein Deployment auf Vercel aus. GitHub Pages wird für diese Version nicht verwendet.

## Lokal prüfen

```powershell
npm ci
npm test
npm run build
```

## Datenschutz und Nutzung

- Der Gemini-Key wird nur auf dem Server verwendet; es gibt kein API-Key-Feld in der Website.
- Der Bot-Schutz prüft jede Analyseanfrage serverseitig. Er erschwert automatisierte Anfragen, verhindert aber nicht jeden Missbrauch.
- Die Website ist öffentlich. Besucher können über die Website euer gemeinsames Gemini-Kontingent mitverbrauchen. Begrenze und kontrolliere die API-Nutzung bei Google.
- Das PDF wird nicht hochgeladen. Beim Start einer Analyse werden sein ausgelesener Volltext und die Frage über Vercel an Google Gemini gesendet.
- Wichtige Aussagen immer anhand der angezeigten Originalabsätze überprüfen.
