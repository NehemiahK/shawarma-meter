// Hourly job: take one reading, write the snapshot, append to history.
// No dependencies — Node 18+ has fetch built in.

import { writeFile, readFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchMeter, BLOCS_SLUG, ELECTIONS_SLUG } from '../meter.js';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const MAX_HISTORY = 24 * 60; // ~60 days of hourly readings

async function readJson(path, fallback) {
  try {
    return JSON.parse(await readFile(path, 'utf8'));
  } catch {
    return fallback;
  }
}

const meter = await fetchMeter();

await mkdir(DATA, { recursive: true });

await writeFile(
  join(DATA, 'latest.json'),
  JSON.stringify(
    {
      generatedAt: meter.fetchedAt,
      sources: {
        blocs: 'https://polymarket.com/event/' + BLOCS_SLUG,
        elections: 'https://polymarket.com/event/' + ELECTIONS_SLUG,
      },
      meter,
    },
    null,
    2,
  ) + '\n',
);

const history = await readJson(join(DATA, 'history.json'), []);
history.push({
  at: meter.fetchedAt,
  points: Number(meter.points.toFixed(2)),
  unity: Number(meter.unity.toFixed(4)),
  noGov: Number(meter.noGov.toFixed(4)),
  middle: Number(meter.middle.toFixed(4)),
});

await writeFile(
  join(DATA, 'history.json'),
  JSON.stringify(history.slice(-MAX_HISTORY), null, 0) + '\n',
);

console.log(
  'needle ' + meter.points.toFixed(1) + ' pts (' + meter.verdict.name + ')' +
    ' | unity ' + (meter.unity * 100).toFixed(1) + '%' +
    ' | another election ' + (meter.noGov * 100).toFixed(1) + '%' +
    ' | ordinary ' + (meter.middle * 100).toFixed(1) + '%' +
    ' | history ' + history.length + ' rows',
);
