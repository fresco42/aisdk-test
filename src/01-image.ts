import { generateText, Output } from 'ai';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { extname, join } from 'node:path';
import { model } from './model.js';
import { ClothingItem } from './schemas.js';
import { delayMs, timeout, safeCall, saveResult, sleep, summarize, type CallRecord } from './lib.js';

const MIME_TYPES: Record<string, string> = { '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.png': 'image/png', '.webp': 'image/webp' };
const mimeTypeOf = (fileName: string) => MIME_TYPES[extname(fileName).toLowerCase()];

const imageFiles = readdirSync('images').filter((fileName) => mimeTypeOf(fileName));
if (!imageFiles.length) {
  console.error('Keine Bilder in images/ gefunden.');
  process.exit(1);
}

const SYSTEM = `Du analysierst ein Foto eines einzelnen Kleidungsstücks für eine digitale Garderobe.
Nutze nur erlaubte Enum-Werte. Rate nichts: unsicheres Material oder Marke = null, confidence ehrlich setzen.`;

const records: CallRecord<ClothingItem>[] = [];
for (const fileName of imageFiles) {
  const imagePath = join('images', fileName);
  console.log(`> ${fileName}`);
  const callRecord = await safeCall(fileName, () =>
    generateText({
      model,
      abortSignal: timeout(),
      system: SYSTEM,
      output: Output.object({ schema: ClothingItem }),
      messages: [
        {
          role: 'user',
          content: [
            { type: 'text', text: 'Erfasse dieses Kleidungsstück.' },
            { type: 'file', data: readFileSync(imagePath), mediaType: mimeTypeOf(fileName) },
          ],
        },
      ],
    }),
  );
  callRecord.meta = { imageKb: Math.round(statSync(imagePath).size / 1024) };
  if (callRecord.ok) console.log(`  ok ${callRecord.durationMs} ms, ${callRecord.usage.totalTokens} tok`, callRecord.output);
  records.push(callRecord);
  await sleep(delayMs());
}
summarize(records);
saveResult('image', { records });
