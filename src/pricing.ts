// Nur SCHÄTZUNG, was ein späterer Paid Tier kosten würde. Im Free Tier zahlen wir nichts.
// USD pro 1 Mio. Tokens. Quelle: https://ai.google.dev/gemini-api/docs/pricing
// Werte erst nach Prüfung eintragen (mit Datum). Ohne Eintrag zeigt der Report "Preis unbekannt".
const PRICES: Record<string, { input: number; output: number }> = {
  // 'gemini-3.5-flash-lite': { input: ?, output: ? }, // Stand: TT.MM.JJJJ
};

export function priceFor(model: string) {
  const envIn = Number(process.env.PRICE_INPUT_PER_M);
  const envOut = Number(process.env.PRICE_OUTPUT_PER_M);
  if (envIn > 0 && envOut > 0) return { input: envIn, output: envOut };
  return PRICES[model];
}

export function costUsd(model: string, inputTokens = 0, outputTokens = 0) {
  const price = priceFor(model);
  if (!price) return undefined;
  return (inputTokens * price.input + outputTokens * price.output) / 1e6;
}
