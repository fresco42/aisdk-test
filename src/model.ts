import "dotenv/config";
import { google } from "@ai-sdk/google";

export const modelName = process.env.MODEL || "gemini-3.5-flash-lite";
// Anbieterwechsel = diese Zeile (z. B. openai(modelName))
export const model = google(modelName);
