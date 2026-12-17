#!/usr/bin/env node
// Step 2: download gigs (past + upcoming) from bandzone's public gig-list API.
// The API lists at most 1000 results per query (50 pages × 20), so we walk the
// date range in 7-day windows and split a window further if it is still too big.
// Output: data/gigs.json
import path from 'node:path';
import { cachedFetch, writeJson, arg, DATA_DIR } from './lib/http.js';
import { addDays, daysBetween, todayIso, clubSlugFromUrl, extractContacts, normalizeSpace } from './lib/util.js';

const API = 'https://bandzone.cz/api.gig-list/';
// --from YYYY-MM-DD sets a fixed start date; otherwise go --past N days back.
const fromArg = arg('from', null);
const pastDays = Number(arg('past', 92));
const futureDays = Number(arg('future', 92));
const windowDays = 7;
const refresh = !!arg('refresh', false);
const today = todayIso();

// Past weeks rarely change; recent and future ones do.
const maxAgeFor = (end) => (daysBetween(end, today) > 10 ? 30 : 0.5);

let requests = 0;

async function getPage(start, end, page, forceRefresh) {
  const url = `${API}?startDate=${start}&endDate=${end}&includeNoBandGigs=1${page > 1 ? `&page=${page}` : ''}`;
  const res = await cachedFetch(url, {
    namespace: 'gigs',
    key: `${start}_${end}_p${page}`,
    type: 'json',
    maxAgeDays: maxAgeFor(end),
    refresh: refresh || forceRefresh,
    headers: { Accept: 'application/json' },
  });
  if (!res.cached) requests++;
  return res;
}

async function fetchRange(start, end, out) {
  const { body: first, cached } = await getPage(start, end, 1, false);
  if (first.total > first.listed && start !== end) {
    const span = daysBetween(start, end);
    const mid = addDays(start, Math.floor(span / 2));
    console.log(`  ${start}…${end}: ${first.total} gigs > API cap, splitting`);
    await fetchRange(start, mid, out);
    await fetchRange(addDays(mid, 1), end, out);
    return;
  }
  first.items.forEach((it) => out.push(it));
  // If page 1 was re-downloaded, refresh the rest too so pagination stays consistent.
  for (let p = 2; p <= first.pageCount; p++) {
    const { body } = await getPage(start, end, p, !cached);
    body.items.forEach((it) => out.push(it));
  }
  console.log(`  ${start}…${end}: ${first.total} gigs${cached ? ' (cached)' : ''}`);
}

function normalizeGig(it) {
  const v = it.venue || {};
  const publicId = Number(/\/akce\/(\d+)/.exec(it.webUrl || '')?.[1]) || null;
  const slug = v.venueId ? clubSlugFromUrl(v.webUrl) : null;
  // Bands that played an unregistered venue are often the best route to its organizer.
  const bands = (it.bandList?.items || []).map((b) => ({ name: b.name, slug: b.publicId || null, genre: b.genre || null, city: b.city || null }));
  return {
    id: publicId ?? it.id,
    name: normalizeSpace(it.name),
    start: it.startDate,
    startTime: it.startTime ? it.startTime.slice(0, 5) : null,
    end: it.endDate && it.endDate !== it.startDate ? it.endDate : null,
    cancelled: !!it.cancelled,
    city: it.city || v.city || null,
    cityId: it.cityId ?? v.cityId ?? null,
    venue: slug
      ? { slug, venueId: v.venueId, name: v.name, city: v.city, lat: v.lat ?? null, lng: v.long ?? null, image: v.image?.thumb ?? null }
      : { slug: null, name: normalizeSpace(v.name) || null, city: v.city || null, cityId: v.cityId ?? null },
    bands,
    bandsTotal: Number(it.bandList?.total ?? bands.length),
    genres: Object.values(it.genreGroups || {}),
    entry: it.entry ?? null,
    contacts: extractContacts([it.info, it.infoHtml].filter(Boolean).join('\n')),
  };
}

async function main() {
  if (fromArg && !/^\d{4}-\d{2}-\d{2}$/.test(fromArg)) throw new Error(`--from must be YYYY-MM-DD, got "${fromArg}"`);
  const from = fromArg || addDays(today, -pastDays);
  const to = addDays(today, futureDays);
  console.log(`Fetching gigs ${from} … ${to} (${daysBetween(from, today)} days back, ${futureDays} ahead)`);

  const raw = [];
  for (let start = from; start <= to; start = addDays(start, windowDays)) {
    let end = addDays(start, windowDays - 1);
    if (end > to) end = to;
    await fetchRange(start, end, raw);
  }

  // Multi-day events appear in every window they overlap; dedupe by id.
  const byId = new Map();
  for (const it of raw) {
    const g = normalizeGig(it);
    byId.set(g.id, g);
  }
  const gigs = [...byId.values()].sort((a, b) => a.start.localeCompare(b.start));
  const linked = gigs.filter((g) => g.venue.slug).length;

  await writeJson(path.join(DATA_DIR, 'gigs.json'), { fetchedAt: new Date().toISOString(), asOf: today, from, to, gigs }, false);
  console.log(
    `Saved ${gigs.length} gigs → data/gigs.json (${linked} at registered clubs, ${gigs.length - linked} elsewhere; ${requests} API requests)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
