# Report: KI-Anbindung (automatisch erzeugt)

Erzeugt: 2026-11-14T14:10:52.839Z | Läufe: 3

## Modell `gemini-3.5-flash-lite`

Preis (Paid Tier, USD/1 Mio. Tokens): unbekannt, in src/pricing.ts eintragen

| Fall | Aufrufe | OK | Schema-Fehler | 429 | Timeout | Sonstige | Latenz min/Ø/max ms | Ø Input-Tok | Ø Output-Tok | Ø davon Reasoning | Ø Total-Tok | Σ Tokens | Ø Kosten/Aufruf USD |
|---|---|---|---|---|---|---|---|---|---|---|---|---|---|
| Bild (01) | 6 | 6 (100 %) | 0 | 0 | 0 | 0 | 3924/4 643/5718 | 1 152 | 122 | 0 | 1 274 | 7644 | 0.000000 |
| Filter (02) | 8 | 8 (100 %) | 0 | 0 | 0 | 0 | 917/1 483/2779 | 84 | 80 | 0 | 165 | 1317 | 0.000000 |
| Chat-Turn (03) | 2 | 2 (100 %) | 0 | 0 | 0 | 0 | 612/634/656 | 86 | 24 | 0 | 110 | 219 | 0.000000 |
| Chat /filter (03) | 1 | 1 (100 %) | 0 | 0 | 0 | 0 | 1423/1 423/1423 | 157 | 71 | 0 | 228 | 228 | 0.000000 |

Rückfrage-Erkennung (needsClarification wie erwartet): 7/8

**Hochrechnung** (1000 User; je 50 Kleidungsstücke einmalig erfasst + 10 Filter + 10 Chat-Turns): ca. **$0.00** im Paid Tier. Wir nutzen den Free Tier ($0, begrenzt durch Rate-Limits). Die Zahl zeigt nur, was ein Paid Tier kosten würde.

<!-- Ab hier manuell: Auffälligkeiten, Rate-Limits, Edge Function -->

## Token-Hochrechnung (unabhängig vom Preis)
Bei 1.000 Usern:
- **Bilderfassung, einmalig:** 50.000 Bilder × Ø 1.274 Tokens ≈ **64 Mio. Tokens**. Davon sind ca. 90 % Input, im Wesentlichen das Bild.
- **Filter, pro Monat:** 10.000 × Ø 165 ≈ **1,7 Mio. Tokens**.
- **Chat, pro Monat:** 10.000 Turns × Ø 110 ≈ **1,1 Mio. Tokens**. Mit wachsender History steigt der Wert pro Turn.
- **Kosten:** Tokens/1 Mio. × Preis aus der Google-Preisseite. Die Bilderfassung ist der größte Posten.

## Auffälligkeiten
- **Schema-Validierung:** 17/17 erfolgreich, keine ungültigen Enum-Werte.
- **Bilder (6/6):** Kategorie und Farbe waren plausibel, der Grafikprint wurde erkannt.
  - Ein T-Shirt wurde einmal als `shirt` klassifiziert, weil das Enum keine Kategorie `t-shirt` hat. Unser Enum ist hier unscharf.
  - Ein Hoodie wurde als `sweater` erkannt.
  - `confidence` lag immer bei 0.95 und ist damit als Unsicherheitssignal wertlos.
  - Das Material wurde nie als `unknown` angegeben, obwohl Polyester gegenüber Baumwolle auf Fotos kaum unterscheidbar ist. Das deutet auf Halluzination hin.
- **Filter:** Die Rückfrage-Erkennung stimmte in 7 von 8 Fällen.
  - Die Abweichung war „Lederjacke mit Passendem“: Das Modell fragte nach, obwohl wir das nicht erwartet hatten. Das ist vertretbar.
  - Beide unklaren bzw. widersprüchlichen Prompts wurden korrekt erkannt.
  - „Luftig“ wurde nicht auf `maxWarmth` oder Material abgebildet, weil das Schema kein `maxWarmth` kennt.
- **Chat `/filter`:** Das Modell hat die Rückfrage richtig gesetzt, aber bereits genannte Infos verworfen: Sommer und „hell“ fehlen im Filter-JSON. Bei `needsClarification` sollten trotzdem alle bekannten Felder befüllt werden. Das ist eine Prompt-Anpassung.
- **Latenz:** Bild Ø 4,6 s, Filter Ø 1,5 s, Chat Ø 0,6 s bis zum Ende der Antwort.

## Free Tier und Modelle
- **429-Fehler:** keine, bei 1 s Pause zwischen den Aufrufen.
- **`gemini-2.5-flash`:** 404, für neue Nutzer nicht mehr verfügbar.
- **`gemini-3.8-flash`:** Test am 14.11.2026, keine Antwort innerhalb von 40 s, auch per REST ohne SDK.
- **`gemini-3.5-flash`:** 32 s für „pong“, zu langsam für die App.
- **`gemini-3.5-flash-lite`:** schnell und stabil, alle Läufe oben laufen damit.
- **Free-Tier-Limits:** Die genauen Limits (RPM/RPD) stehen in AI Studio. Für 7 Entwickler reicht der Free Tier, für echte User eher nicht.
- **Datennutzung:** Im Free Tier darf Google die Daten zur Produktverbesserung nutzen. Das muss in die Datenschutzerklärung bzw. braucht eine Einwilligung, da echte Fotos der User gesendet werden.

## Hinweise für eine spätere Supabase Edge Function (Deno), nicht gebaut
- Imports über `npm:ai`, `npm:@ai-sdk/google` und `npm:zod`. Versionen pinnen.
- Key als Supabase Secret, gelesen über `Deno.env.get('GOOGLE_GENERATIVE_AI_API_KEY')`. Niemals im Client.
- Bilder aus Supabase Storage als Bytes laden (`fetch` + `arrayBuffer`) statt über `fs`. Vorher auf ca. 1024 px verkleinern, das spart Input-Tokens und Latenz.
- Timeout mit `abortSignal` setzen. Er muss deutlich unter dem Wall-Clock-Limit der Edge Function liegen. Die Bildanalyse mit Ø 4–6 s passt hinein.
- Die Auth des Users prüfen (JWT) und ein Rate-Limit pro User einbauen, damit das Free-Tier-Kontingent nicht von Einzelnen verbraucht wird.
- Zod-Schemas und Enums mit dem Frontend teilen, damit Filter und DB-Enums identisch sind. Das DB-Schema bleibt Source of Truth, also die Enums daraus ableiten.
- Den KI-Output nur als Vorschlag speichern, den der User bestätigt. Fehler wie Schema-Fehler, 429 und Timeout abfangen, dann fällt die App auf die manuelle Eingabe zurück.
- Token-Usage pro Aufruf in einer Tabelle loggen, das liefert Daten für eine Kostenkontrolle.
