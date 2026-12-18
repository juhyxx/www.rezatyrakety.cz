#!/usr/bin/env node
// Drive times from Plzeň for the booking map's "Dojezd autem" layer.
// Asks the public OSRM demo router (router.project-osrm.org, OpenStreetMap data) for
// the car travel time from Plzeň to a grid of points over Czechia and its borders,
// 99 points per request at 1 request/second, cached for a year (roads change slowly).
// Output: admin/booking-drive.json, a static file the admin loads (it is deployed, the
// scrapers folder is not). Rerun only to change the grid or the starting point.
import fs from 'node:fs/promises';
import path from 'node:path';
import { cachedFetch, rateLimiter, ROOT } from './lib/http.js';

const HOME = { name: 'Plzeň', lat: 49.7475, lng: 13.3776 }; // náměstí Republiky, as in booking.js
const BBOX = { w: 11.9, e: 19.0, s: 48.45, n: 51.15 };
const STEP = { lat: 0.04, lng: 0.06 }; // ≈ 4.5 km both ways at this latitude
const OUT = path.resolve(ROOT, '..', 'booking-drive.json');
const gate = rateLimiter(Number(process.env.OSRM_DELAY_MS ?? 1100));

const rows = Math.round((BBOX.n - BBOX.s) / STEP.lat) + 1;
const cols = Math.round((BBOX.e - BBOX.w) / STEP.lng) + 1;
// Row 0 is the north edge, so the grid draws straight onto a canvas.
const points = [];
for (let r = 0; r < rows; r++) {
  for (let c = 0; c < cols; c++) points.push([+(BBOX.w + c * STEP.lng).toFixed(4), +(BBOX.n - r * STEP.lat).toFixed(4)]);
}

async function main() {
  const minutes = new Array(points.length).fill(null);
  const per = 99;
  const chunks = Math.ceil(points.length / per);
  console.log(`OSRM: ${rows}×${cols} = ${points.length} points from ${HOME.name}, ${chunks} requests`);
  for (let i = 0; i < chunks; i++) {
    const part = points.slice(i * per, (i + 1) * per);
    const coords = [[HOME.lng, HOME.lat], ...part].map(([x, y]) => `${x},${y}`).join(';');
    const url = `https://router.project-osrm.org/table/v1/driving/${coords}?sources=0&annotations=duration&skip_waypoints=true`;
    const { body } = await cachedFetch(url, { namespace: 'osrm', key: `plzen-${STEP.lat}-${STEP.lng}-${i}`, maxAgeDays: 365, gate, type: 'json' });
    if (body.code !== 'Ok') throw new Error(`OSRM: ${body.code} ${body.message || ''}`);
    body.durations[0].slice(1).forEach((s, j) => {
      minutes[i * per + j] = s == null ? null : Math.round(s / 60);
    });
    if ((i + 1) % 10 === 0 || i === chunks - 1) console.log(`  ${i + 1}/${chunks}`);
  }
  const out = {
    home: HOME,
    source: 'OSRM (router.project-osrm.org), © OpenStreetMap contributors',
    generatedAt: new Date().toISOString(),
    bbox: BBOX,
    step: STEP,
    rows,
    cols,
    minutes, // row-major from the north-west corner, null = no road reachable
  };
  await fs.writeFile(OUT, JSON.stringify(out));
  const hist = [60, 120, 180, 240].map((m, k, a) => minutes.filter((v) => v != null && v <= m && (k === 0 || v > a[k - 1])).length);
  console.log(`Saved → ${path.relative(process.cwd(), OUT)} (≤1 h ${hist[0]}, 1–2 h ${hist[1]}, 2–3 h ${hist[2]}, 3–4 h ${hist[3]} points)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
