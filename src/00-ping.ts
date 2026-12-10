import { generateText } from 'ai';
import { model, modelName } from './model.js';
import { timeout, tokens } from './lib.js';

const startTime = performance.now();
const response = await generateText({ model, abortSignal: timeout(), prompt: 'Antworte nur mit: pong' });
console.log(`${modelName}: "${response.text.trim()}" in ${Math.round(performance.now() - startTime)} ms`, tokens(response.usage));
