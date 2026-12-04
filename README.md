# The Shawarma-Meter

A gauge with a shawarma on the spit in the middle and a white arrow riding the dial. It points **left to Nehemiah** if the market thinks Israel
is heading for another election, **right to Matt** if it thinks a unity government forms, and
**sits in the middle** if a government forms that just isn't a unity one.

Static site. No build, no dependencies, no server, no cost.

## Where the number comes from

Everything hangs off one Polymarket event,
[Which blocs will support the next Israeli government?](https://polymarket.com/event/which-blocs-will-support-the-next-israeli-government),
because its outcomes line up exactly with the three zones. Per Polymarket's own resolution text:

| Outcome | Zone |
| --- | --- |
| **Unity government** — "both the Netanyahu bloc and the change bloc support the government" | Matt |
| **No government formed** — "if it is dissolved and a new election is called before a government is approved" | Nehemiah |
| Change bloc + Haredim / + Arab parties / + both / Other | Neither — a government, not a unity one |

The arrow is a simple difference:

```
arrow = (P(unity) - P(no government)) x 100,  clamped to +/- 50 points
```

Those are mid prices from a multi-outcome market, so they don't sum to exactly 1 (bid/ask spread).
`meter.js` rescales all six outcomes to sum to 1 before anything is compared.

A **dead-centre arrow is the normal reading**, not a failure: the market's base case is that
*some* government forms. The arrow tells you which pole it's leaning toward; the three tiles
underneath give you the actual probabilities.

As a sanity check the page also shows P(2 or more elections) from
[How many Israeli elections before government formed?](https://polymarket.com/event/how-many-israeli-elections-before-government-formed-20260728195012183),
a separate, much deeper market. It should track the Nehemiah number roughly. If the two diverge a
lot, trust the deeper one.

## How it stays current

Two independent paths, so one failing doesn't blank the page:

1. **Live.** The browser calls the Polymarket Gamma API directly on load, on tab focus, and once an
   hour. Gamma sends `access-control-allow-origin: *`, so no proxy or key is needed.
2. **Snapshot.** A GitHub Action runs `scripts/update-data.mjs` hourly, writing `data/latest.json`
   and appending one row to `data/history.json`. If the live call fails the page falls back to the
   snapshot and labels itself "cached snapshot". The history file is what draws the sparkline.

## Hosting it free

GitHub Pages on a public repo, which also makes Actions minutes free:

```bash
cd shawarma-meter
git init -b main
git add -A
git commit -m "Shawarma-meter"
gh repo create shawarma-meter --public --source=. --push
```

Then **Settings → Pages → Source: Deploy from a branch → `main` / `/ (root)`**, and in
**Settings → Actions → General → Workflow permissions**, pick **Read and write permissions** so
the hourly job can push its commit. The site lands at
`https://<user>.github.io/shawarma-meter/`.

Two things worth knowing about free hourly cron:

- GitHub runs `schedule` on a best-effort basis. On a busy hour it can be 5–20 minutes late, and
  occasionally it skips. The live client-side fetch covers this — visitors still see current prices.
- GitHub disables scheduled workflows after **60 days with no repository activity**, and commits
  pushed by the workflow's own `GITHUB_TOKEN` don't reset that clock. If the snapshot goes stale,
  push any commit (or hit **Run workflow**) to wake it up.

## Running it locally

```bash
npm run serve     # python3 -m http.server 8787, then open http://localhost:8787
```

It must be served over http, not opened as a `file://` path — `app.js` is an ES module.

```bash
npm run update    # take one reading now, write data/latest.json + append history
```

## Files

| Path | What it is |
| --- | --- |
| `index.html` | Page, plus the shawarma SVG: a laffa wrap in its paper sleeve, sitting inside the dial |
| `app.js` | Draws the dial, places the white arrow on the band, fetches, refreshes hourly |
| `meter.js` | The scoring. Shared verbatim by the browser and the cron job |
| `styles.css` | Styling |
| `scripts/update-data.mjs` | Hourly job: one reading to `data/` |
| `.github/workflows/update-data.yml` | The hourly cron |
| `data/latest.json` | Last snapshot (committed by the job) |
| `data/history.json` | One row per hourly reading, last ~60 days |

## When the markets resolve

Both markets close once the 26th Knesset holds its vote of confidence (or by the end of 2027).
After that the arrow freezes on the final prices — at which point the meter has answered the
question and you can argue about who was right.

Not advice, financial or culinary.
