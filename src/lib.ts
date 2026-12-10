import { APICallError, NoObjectGeneratedError, RetryError, type LanguageModelUsage } from 'ai';
import { mkdirSync, writeFileSync } from 'node:fs';
import { modelName } from './model.js';
import { costUsd } from './pricing.js';

export type Tokens = { inputTokens: number; outputTokens: number; reasoningTokens: number; totalTokens: number };

export function tokens(usage?: LanguageModelUsage): Tokens {
  return {
    inputTokens: usage?.inputTokens ?? 0,
    outputTokens: usage?.outputTokens ?? 0,
    reasoningTokens: usage?.outputTokenDetails?.reasoningTokens ?? 0,
    totalTokens: usage?.totalTokens ?? 0,
  };
}

export type CallRecord<T> = {
  input: string;
  ok: boolean;
  output?: T;
  error?: string;
  errorType?: 'schema' | 'rateLimit' | 'timeout' | 'other';
  rawText?: string;
  durationMs: number;
  usage: Tokens;
  costUsd?: number;
  meta?: Record<string, unknown>;
};

export function isRateLimit(error: unknown): boolean {
  if (APICallError.isInstance(error)) return error.statusCode === 429;
  if (RetryError.isInstance(error)) return error.errors.some(isRateLimit);
  return /429|quota|resource.?exhausted/i.test(String(error));
}

export function isTimeout(error: unknown): boolean {
  if (RetryError.isInstance(error)) return error.errors.some(isTimeout);
  return (error as Error)?.name === 'TimeoutError' || /timeout|aborted/i.test(String(error));
}

export function errorTypeOf(error: unknown): 'rateLimit' | 'timeout' | 'other' {
  return isRateLimit(error) ? 'rateLimit' : isTimeout(error) ? 'timeout' : 'other';
}

/** Timeout pro Aufruf (Env TIMEOUT_MS, Standard 60 s). An generateText/streamText als abortSignal übergeben. */
export const timeout = () => AbortSignal.timeout(Number(process.env.TIMEOUT_MS || 60000));

/** Führt einen Modellaufruf aus, misst Zeit und Usage, fängt Schema- und Rate-Limit-Fehler. */
export async function safeCall<T>(
  input: string,
  callModel: () => PromiseLike<{ output: T; usage: LanguageModelUsage }>,
): Promise<CallRecord<T>> {
  const startTime = performance.now();
  try {
    const result = await callModel();
    const usage = tokens(result.usage);
    return { input, ok: true, output: result.output, durationMs: Math.round(performance.now() - startTime), usage, costUsd: costUsd(modelName, usage.inputTokens, usage.outputTokens) };
  } catch (error) {
    const durationMs = Math.round(performance.now() - startTime);
    if (NoObjectGeneratedError.isInstance(error)) {
      const usage = tokens(error.usage);
      console.error(`  x Schema-Fehler: ${error.cause ?? error.message}\n  Rohantwort: ${error.text}`);
      return { input, ok: false, errorType: 'schema', error: String(error.cause ?? error.message), rawText: error.text, durationMs, usage, costUsd: costUsd(modelName, usage.inputTokens, usage.outputTokens) };
    }
    const errorType = errorTypeOf(error);
    console.error(`  x ${errorType}: ${(error as Error).message}`);
    return { input, ok: false, errorType, error: (error as Error).message, durationMs, usage: tokens() };
  }
}

export function saveResult(testCase: string, data: object) {
  mkdirSync('results', { recursive: true });
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
  const file = `results/${testCase}_${modelName.replace(/[^\w.-]/g, '_')}_${timestamp}.json`;
  writeFileSync(file, JSON.stringify({ testCase, model: modelName, createdAt: new Date().toISOString(), ...data }, null, 2));
  console.log(`-> gespeichert: ${file}`);
}

export function summarize(records: CallRecord<unknown>[]) {
  const successCount = records.filter((record) => record.ok).length;
  const totalTokens = records.reduce((sum, record) => sum + record.usage.totalTokens, 0);
  const totalCost = records.reduce((sum, record) => sum + (record.costUsd ?? 0), 0);
  console.log(`\nErfolgreich: ${successCount}/${records.length} | Tokens gesamt: ${totalTokens} | geschätzt (Paid Tier): $${totalCost.toFixed(5)}`);
}

export const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
export const delayMs = () => Number(process.env.DELAY_MS || 1000);
