# AI SDK Test: Kleidungserkennung & Styling-Chat

Experimentierprojekt mit dem [Vercel AI SDK](https://ai-sdk.dev) (`ai` v7) und Google Gemini (`@ai-sdk/google`, läuft im Free Tier).

Getestet werden zwei Anwendungsfälle:
- **Bilderkennung:** Foto eines Kleidungsstücks → strukturiertes JSON (Kategorie, Farben, Saisons …)
- **Chat:** Freitext-Wunsch → Outfit-Vorschlag als Filter pro Slot

## Setup
1. Node ≥ 20, dann `npm install`
2. `.env.example` nach `.env` kopieren und `GOOGLE_GENERATIVE_AI_API_KEY` eintragen (Key gibt es unter https://aistudio.google.com)
3. Für `npm run image` ein paar eigene Fotos (jpg/png/webp) in `images/` legen

## Skripte
| Befehl | Zweck |
|---|---|
| `npm run ping` | Verbindungstest |
| `npm run image` | jedes Bild aus `images/` → `ClothingItem`-JSON |
| `npm run ui` | lokale Test-UI auf http://localhost:3000 |
| `npm run report` | fasst `results/*.json` zu `results/REPORT.md` zusammen |

Modelle vergleichen: `MODEL` in `.env` ändern und die Skripte erneut ausführen. Der Report gruppiert pro Modell.
Optionale Variablen stehen in `.env.example` (`DELAY_MS`, `TIMEOUT_MS`, Preise).

## Struktur
| Datei | Inhalt |
|---|---|
| `src/model.ts` | Provider und Modell, Wechsel in einer Zeile |
| `src/schemas.ts` | Zod-Schemas (`ClothingItem`, `Filter`, `ChatReply`, …) |
| `src/lib.ts` | Aufruf-Wrapper: misst Dauer und Tokens, fängt Schema-Fehler ab, speichert Ergebnisse |
| `src/pricing.ts` | Kostenschätzung pro 1 Mio. Tokens |
| `src/core.ts`, `src/server.ts`, `ui/index.html` | Test-UI (`node:http`, ohne Framework, API-Key bleibt serverseitig) |
| `results/` | ein JSON pro Lauf und `REPORT.md` |

## Techniken
- Structured Output mit `generateText({ output: Output.object({ schema }) })`
- Bilder als `{ type: 'file', data, mediaType }`, vorher auf max. 1024 px verkleinert
- Themen-Check vor jedem Chat-Turn gegen Off-Topic-Nachrichten und Jailbreak-Versuche
- Garderobe in der UI ist nur ein Mock, die KI sieht sie nie
