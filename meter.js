// Shared between the browser and the hourly updater script.
// Turns Polymarket prices into one needle reading.

export const BLOCS_SLUG = 'which-blocs-will-support-the-next-israeli-government';
export const ELECTIONS_SLUG = 'how-many-israeli-elections-before-government-formed-20260728195012183';
export const GAMMA = 'https://gamma-api.polymarket.com/events';

// Full-scale deflection, in percentage points of (unity - new election).
export const FULL_SCALE = 50;

export function eventUrl(slug) {
  return `${GAMMA}?slug=${encodeURIComponent(slug)}`;
}

function yesPrice(market) {
  try {
    const p = JSON.parse(market.outcomePrices);
    const v = Number(p[0]);
    return Number.isFinite(v) ? v : 0;
  } catch {
    return 0;
  }
}

// Mid prices in a multi-outcome (negRisk) market don't sum to exactly 1 because
// of the bid/ask spread, so rescale them before comparing anything.
function normalise(entries) {
  const total = entries.reduce((s, [, v]) => s + v, 0);
  const out = {};
  for (const [k, v] of entries) out[k] = total > 0 ? v / total : 0;
  return out;
}

const UNITY = 'Unity government';
const NO_GOV = 'No government formed';

export function computeMeter(blocsEvent, electionsEvent) {
  const raw = (blocsEvent?.markets ?? []).map((m) => [m.groupItemTitle, yesPrice(m)]);
  const p = normalise(raw);

  const unity = p[UNITY] ?? 0;
  const noGov = p[NO_GOV] ?? 0;
  const middle = Math.max(0, 1 - unity - noGov);

  const breakdown = Object.entries(p)
    .filter(([k]) => k !== UNITY && k !== NO_GOV)
    .sort((a, b) => b[1] - a[1]);

  // Probability-weighted centre of gravity across the three zones
  // (new election = -1, ordinary government = 0, unity = +1), in points.
  const points = clamp((unity - noGov) * 100, -FULL_SCALE, FULL_SCALE);

  let crossCheck = null;
  if (electionsEvent) {
    const buckets = (electionsEvent.markets ?? []).map((m) => [m.groupItemTitle, yesPrice(m)]);
    const q = normalise(buckets);
    // One election = the Oct 2026 vote already held, so "2 or more" means another one.
    const another = Object.entries(q)
      .filter(([k]) => k !== '0' && k !== '1')
      .reduce((s, [, v]) => s + v, 0);
    crossCheck = { anotherElection: another, volume: Number(electionsEvent.volume) || 0 };
  }

  return {
    points,
    unity,
    noGov,
    middle,
    breakdown,
    verdict: verdictFor(points),
    crossCheck,
    volume: Number(blocsEvent?.volume) || 0,
    liquidity: Number(blocsEvent?.liquidity) || 0,
    marketSlug: BLOCS_SLUG,
    fetchedAt: new Date().toISOString(),
  };
}

export function verdictFor(points) {
  if (points <= -25) return { side: 'nehemiah', name: 'NEHEMIAH', note: 'Round two. Pencil in another election.' };
  if (points <= -8) return { side: 'nehemiah', name: 'Leaning Nehemiah', note: 'Coalition talks look like they end at the ballot box.' };
  if (points < 8) return { side: 'middle', name: 'Neither of you', note: 'A government gets formed — it just is not a unity one.' };
  if (points < 25) return { side: 'matt', name: 'Leaning Matt', note: 'The two big blocs are being priced into the same room.' };
  return { side: 'matt', name: 'MATT', note: 'Unity government. Netanyahu bloc and change bloc, together.' };
}

export function clamp(v, lo, hi) {
  return Math.min(hi, Math.max(lo, v));
}

export async function fetchMeter(fetchImpl = fetch) {
  const [blocs, elections] = await Promise.all([
    fetchImpl(eventUrl(BLOCS_SLUG)).then((r) => r.json()),
    fetchImpl(eventUrl(ELECTIONS_SLUG)).then((r) => r.json()).catch(() => null),
  ]);
  const blocsEvent = Array.isArray(blocs) ? blocs[0] : blocs;
  const electionsEvent = Array.isArray(elections) ? elections[0] : elections;
  if (!blocsEvent) throw new Error('no blocs event returned');
  return computeMeter(blocsEvent, electionsEvent);
}
