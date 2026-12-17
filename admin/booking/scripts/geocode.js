#!/usr/bin/env node
// Step 4: geocode what bandzone doesn't give coordinates for, using OpenStreetMap
// Nominatim (max 1 request/second, results cached in data/geocode-cache.json):
//   • towns that host gigs at venues without a bandzone club profile
//   • clubs whose profile has no map pin (by address, falling back to town)
//
// Towns are searched in Czechia *and* its neighbours, so "Nitra" resolves to
// Slovakia (and is left off the map) instead of to some Czech place that merely
// contains the word. Only real settlements whose name matches are accepted.
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { readJson, writeJson, rateLimiter, arg, USER_AGENT, DATA_DIR } from './lib/http.js';
import { createVenueMatcher } from './lib/match.js';
import { townQuery, addressQuery } from './lib/util.js';
import { isPlaceHit, townVariants } from './lib/geo.js';
import { loadAllGigs, canonicalTown, isAbroad } from './lib/sources.js';

const CACHE_FILE = path.join(DATA_DIR, 'geocode-cache.json');
const COUNTRIES = 'cz,sk,pl,de,at,hu';
const gate = rateLimiter(1100);
const email = process.env.NOMINATIM_EMAIL; // optional, recommended by the Nominatim usage policy
const recheckOld = !arg('no-recheck', false);

async function search(params) {
  const url = new URL('https://nominatim.openstreetmap.org/search');
  url.search = new URLSearchParams({
    format: 'jsonv2',
    limit: '5',
    addressdetails: '1',
    'accept-language': 'cs',
    ...params,
    ...(email ? { email } : {}),
  });
  for (let attempt = 1; ; attempt++) {
    await gate();
    const res = await fetch(url, { headers: { 'User-Agent': USER_AGENT }, signal: AbortSignal.timeout(30_000) }).catch((e) => e);
    if (res instanceof Error || res.status === 429 || res.status >= 500) {
      if (attempt >= 4) throw res instanceof Error ? res : new Error(`Nominatim HTTP ${res.status}`);
      await new Promise((r) => setTimeout(r, 5000 * attempt));
      continue;
    }
    if (!res.ok) throw new Error(`Nominatim HTTP ${res.status}`);
    return (await res.json()).map((h) => ({
      lat: Number(h.lat),
      lng: Number(h.lon),
      label: h.display_name,
      type: h.addresstype || h.type,
      name: h.name || null,
      cc: h.address?.country_code || null,
    }));
  }
}

export async function resolveTown(town) {
  for (const { q, name } of townVariants(town)) {
    // Settlements first; a plain search catches city districts the filter misses.
    for (const extra of [{ featureType: 'settlement' }, {}]) {
      const valid = (await search({ q, countrycodes: COUNTRIES, ...extra })).filter((h) => isPlaceHit(h, name));
      // bandzone is mostly Czech, so prefer a Czech namesake over a foreign one.
      const hit = valid.find((h) => h.cc === 'cz') || valid[0];
      if (hit) return { ...hit, v: 2 };
    }
  }
  return { none: true, v: 2 };
}

async function resolveAddress(addr) {
  const [hit] = await search({ q: addr, countrycodes: 'cz', limit: '1' });
  return hit ? { ...hit, v: 2 } : { none: true, v: 2 };
}

async function main() {
  const cache = await readJson(CACHE_FILE, {});
  const { clubs } = await readJson(path.join(DATA_DIR, 'clubs-list.json'));
  const { gigs } = await loadAllGigs(); // bandzone + Kudy z nudy + plzenskahudba.cz + reference bands
  const details = await readJson(path.join(DATA_DIR, 'club-details.json'), {});

  const czClubs = clubs.filter((c) => c.country === 'CZ' || c.country === null);
  const match = createVenueMatcher(czClubs);
  const queries = new Map(); // cache key -> resolver

  for (const g of gigs) {
    if (g.venue.slug) continue;
    const city = canonicalTown(g.venue.city || g.city);
    if (!city || isAbroad(city)) continue;
    // Street addresses (Kudy z nudy) give festivals an exact pin.
    if (g.venue.address) queries.set(addressQuery(g.venue.address), () => resolveAddress(g.venue.address));
    // Towns with gigs at venues that aren't (and don't match) a club profile.
    if (g.venue.name && match(g.venue.name, city)) continue;
    queries.set(townQuery(city), () => resolveTown(city));
  }

  // Clubs whose details are fetched but have no pin anywhere.
  const gigCoords = new Set(gigs.filter((g) => g.venue.slug && g.venue.lat).map((g) => g.venue.slug));
  for (const c of czClubs) {
    const d = details[c.slug];
    if (!d || d.missing || d.lat || gigCoords.has(c.slug)) continue;
    const addr = d.mapAddress || d.address;
    if (addr) queries.set(addressQuery(addr), () => resolveAddress(addr));
    const town = c.city?.split(',')[0] || d.town;
    if (town) queries.set(townQuery(town), () => resolveTown(town));
  }

  // New queries first, then entries cached by the older, less strict geocoder.
  const fresh = [...queries.keys()].filter((q) => !(q in cache));
  const stale = recheckOld ? [...queries.keys()].filter((q) => q in cache && cache[q]?.v !== 2) : [];
  const todo = [...fresh, ...stale];
  console.log(`Geocoding: ${queries.size} queries; ${fresh.length} new, ${stale.length} to re-check (~${Math.ceil((todo.length * 1.5) / 60)} min)`);

  let n = 0;
  for (const q of todo) {
    try {
      cache[q] = await queries.get(q)();
    } catch (err) {
      console.warn(`  ! ${q}: ${err.message}`);
      continue;
    }
    if (++n % 25 === 0) {
      await writeJson(CACHE_FILE, cache);
      console.log(`  ${n}/${todo.length}`);
    }
  }
  await writeJson(CACHE_FILE, cache);
  const inCz = [...queries.keys()].filter((q) => cache[q]?.v === 2 && cache[q].cc === 'cz').length;
  const abroad = [...queries.keys()].filter((q) => cache[q]?.v === 2 && cache[q].cc && cache[q].cc !== 'cz').length;
  const none = [...queries.keys()].filter((q) => cache[q]?.none).length;
  console.log(`Done → data/geocode-cache.json: ${inCz} in Czechia, ${abroad} abroad (left off the map), ${none} not found`);
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
