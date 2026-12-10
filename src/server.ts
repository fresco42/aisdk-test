// Lokales Test-UI: node:http, kein Framework. Start: npm run ui -> http://localhost:3000
import { createServer, type IncomingMessage, type ServerResponse } from 'node:http';
import { readFileSync } from 'node:fs';
import type { ModelMessage } from 'ai';
import { modelName } from './model.js';
import { saveResult } from './lib.js';
import { analyzeImage, chatTurn } from './core.js';
import { Preferences } from './schemas.js';

const PORT = Number(process.env.PORT || 3000);
const MAX_BYTES = 5 * 1024 * 1024; // wie Storage-Bucket "garments"
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

async function readBody(request: IncomingMessage): Promise<Buffer> {
  const chunks: Buffer[] = [];
  let totalBytes = 0;
  for await (const chunk of request) {
    totalBytes += chunk.length;
    if (totalBytes > MAX_BYTES) throw new Error('Datei größer als 5 MB');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

function send(response: ServerResponse, status: number, data: unknown, contentType = 'application/json') {
  response.writeHead(status, { 'Content-Type': contentType });
  response.end(contentType === 'application/json' ? JSON.stringify(data) : (data as string));
}

const routes: Record<string, (request: IncomingMessage) => Promise<unknown>> = {
  async '/api/image'(request) {
    const imageType = request.headers['content-type'] ?? '';
    if (!IMAGE_TYPES.includes(imageType)) throw new Error(`Bildtyp ${imageType} nicht erlaubt`);
    const imageData = await readBody(request);
    const fileName = decodeURIComponent(String(request.headers['x-filename'] ?? 'upload'));
    const callRecord = await analyzeImage(fileName, imageData, imageType);
    callRecord.meta = { imageKb: Math.round(imageData.length / 1024), source: 'ui' };
    saveResult('image', { source: 'ui', records: [callRecord] });
    return callRecord;
  },
  async '/api/chat'(request) {
    const body = JSON.parse((await readBody(request)).toString()) as { history: ModelMessage[]; preferences?: unknown };
    const callRecord = await chatTurn(body.history, Preferences.parse(body.preferences ?? {}));
    const history = body.history;
    saveResult('chat', { source: 'ui', records: [callRecord], filters: [], history });
    return callRecord;
  },
};

createServer(async (request, response) => {
  try {
    if (request.method === 'GET' && (request.url === '/' || request.url === '/index.html')) {
      return send(response, 200, readFileSync('ui/index.html', 'utf8').replace('{{MODEL}}', modelName), 'text/html; charset=utf-8');
    }
    const routeHandler = request.method === 'POST' && routes[request.url ?? ''];
    if (!routeHandler) return send(response, 404, { error: 'not found' });
    send(response, 200, await routeHandler(request));
  } catch (error) {
    send(response, 400, { ok: false, error: (error as Error).message });
  }
}).listen(PORT, '127.0.0.1', () => console.log(`UI: http://localhost:${PORT}  (Modell: ${modelName})`));
