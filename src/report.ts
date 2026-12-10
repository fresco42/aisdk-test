import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { CallRecord } from './lib.js';
import { priceFor } from './pricing.js';

type Run = { testCase: string; model: string; createdAt: string; records: CallRecord<unknown>[]; filters?: CallRecord<unknown>[] };

// Annahmen für die Hochrechnung (anpassen)
const SCENARIO = { users: 1000, itemsPerUser: 50, filtersPerUserMonth: 10, chatTurnsPerUserMonth: 10 };

const runs: Run[] = readdirSync('results')
  .filter((fileName) => fileName.endsWith('.json'))
  .map((fileName) => JSON.parse(readFileSync(`results/${fileName}`, 'utf8')));
if (!runs.length) {
  console.error('Keine Ergebnisse in results/.');
  process.exit(1);
}

const average = (numbers: number[]) => (numbers.length ? numbers.reduce((sum, value) => sum + value, 0) / numbers.length : 0);
const formatNumber = (value: number, decimals = 0) => value.toLocaleString('de-AT', { maximumFractionDigits: decimals, minimumFractionDigits: decimals });

function stats(label: string, records: CallRecord<unknown>[]) {
  const successful = records.filter((record) => record.ok);
  const durations = successful.map((record) => record.durationMs);
  const averageUsage = (usageField: keyof CallRecord<unknown>['usage']) => average(successful.map((record) => record.usage[usageField]));
  const countErrors = (errorType: CallRecord<unknown>['errorType']) => records.filter((record) => record.errorType === errorType).length;
  return {
    label,
    callCount: records.length,
    successCount: successful.length,
    schemaErrors: countErrors('schema'),
    rateLimitErrors: countErrors('rateLimit'),
    timeoutErrors: countErrors('timeout'),
    otherErrors: countErrors('other'),
    minMs: durations.length ? Math.min(...durations) : 0,
    avgMs: average(durations),
    maxMs: durations.length ? Math.max(...durations) : 0,
    avgInputTokens: averageUsage('inputTokens'),
    avgOutputTokens: averageUsage('outputTokens'),
    avgReasoningTokens: averageUsage('reasoningTokens'),
    avgTotalTokens: averageUsage('totalTokens'),
    sumTokens: records.reduce((sum, record) => sum + record.usage.totalTokens, 0),
    avgCost: average(successful.map((record) => record.costUsd ?? 0)),
  };
}

const modelNames = [...new Set(runs.map((run) => run.model))];
let markdown = `# Report: KI-Anbindung (automatisch erzeugt)\n\nErzeugt: ${new Date().toISOString()} | Läufe: ${runs.length}\n`;

for (const currentModel of modelNames) {
  const runsOf = (testCase: string) => runs.filter((run) => run.model === currentModel && run.testCase === testCase);
  const rows = [
    stats('Bild (01)', runsOf('image').flatMap((run) => run.records)),
    stats('Filter (02)', runsOf('filter').flatMap((run) => run.records)),
    stats('Chat-Turn (03)', runsOf('chat').flatMap((run) => run.records)),
    stats('Chat /filter (03)', runsOf('chat').flatMap((run) => run.filters ?? [])),
  ].filter((row) => row.callCount);
  const price = priceFor(currentModel);

  markdown += `\n## Modell \`${currentModel}\`\n\n`;
  markdown += `Preis (Paid Tier, USD/1 Mio. Tokens): ${price ? `Input ${price.input}, Output ${price.output}` : 'unbekannt, in src/pricing.ts eintragen'}\n\n`;
  markdown += `| Fall | Aufrufe | OK | Schema-Fehler | 429 | Timeout | Sonstige | Latenz min/Ø/max ms | Ø Input-Tok | Ø Output-Tok | Ø davon Reasoning | Ø Total-Tok | Σ Tokens | Ø Kosten/Aufruf USD |\n|---|---|---|---|---|---|---|---|---|---|---|---|---|---|\n`;
  for (const row of rows) {
    markdown += `| ${row.label} | ${row.callCount} | ${row.successCount} (${formatNumber((100 * row.successCount) / row.callCount)} %) | ${row.schemaErrors} | ${row.rateLimitErrors} | ${row.timeoutErrors} | ${row.otherErrors} | ${row.minMs}/${formatNumber(row.avgMs)}/${row.maxMs} | ${formatNumber(row.avgInputTokens)} | ${formatNumber(row.avgOutputTokens)} | ${formatNumber(row.avgReasoningTokens)} | ${formatNumber(row.avgTotalTokens)} | ${row.sumTokens} | ${row.avgCost.toFixed(6)} |\n`;
  }

  const filterRecords = runsOf('filter').flatMap((run) => run.records);
  const clarificationRecords = filterRecords.filter((record) => record.meta?.clarificationMatches !== undefined);
  if (clarificationRecords.length) {
    const matching = clarificationRecords.filter((record) => record.meta!.clarificationMatches).length;
    markdown += `\nRückfrage-Erkennung (needsClarification wie erwartet): ${matching}/${clarificationRecords.length}\n`;
  }

  const avgCostOf = (label: string) => rows.find((row) => row.label === label)?.avgCost ?? 0;
  const monthlyCost =
    SCENARIO.users *
    (SCENARIO.itemsPerUser * avgCostOf('Bild (01)') + SCENARIO.filtersPerUserMonth * avgCostOf('Filter (02)') + SCENARIO.chatTurnsPerUserMonth * avgCostOf('Chat-Turn (03)'));
  markdown += `\n**Hochrechnung** (${SCENARIO.users} User; je ${SCENARIO.itemsPerUser} Kleidungsstücke einmalig erfasst + ${SCENARIO.filtersPerUserMonth} Filter + ${SCENARIO.chatTurnsPerUserMonth} Chat-Turns): ca. **$${monthlyCost.toFixed(2)}** im Paid Tier. Wir nutzen den Free Tier ($0, begrenzt durch Rate-Limits). Die Zahl zeigt nur, was ein Paid Tier kosten würde.\n`;
}

markdown += `\n<!-- Ab hier manuell: Auffälligkeiten, Rate-Limits, Edge Function -->\n`;
writeFileSync('results/REPORT.md', markdown);
console.log(markdown);
