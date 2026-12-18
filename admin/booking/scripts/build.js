#!/usr/bin/env node
// Step 5: merge everything into data/venues.json; `npm run push` uploads it to the web admin.
// Works offline from the files the fetch scripts produced; partial data is fine.
import path from 'node:path';
import { readJson, writeJson, DATA_DIR } from './lib/http.js';
import { inCzBbox, townQuery, addressQuery, CZ_REGIONS } from './lib/util.js';
import { createVenueMatcher, fold } from './lib/match.js';
import { usableTownHit, GEOCODE_FIXES } from './lib/geo.js';
import { detectFestivals, nameTokens, similar } from './lib/festivals.js';
import { loadAllGigs, canonicalTown, townKeyOf, isAbroad, ALT_GENRE } from './lib/sources.js';

const SOURCE_NAMES = { bz: 'Bandzone', kzn: 'Kudy z nudy', ph: 'Plzeňská hudba', kdy: 'kdykam.com', ref: 'reference band' };

/** Past editions per festival, from plzenskahudba.cz's history (2010+). */
function editionIndex(phFestivals) {
  const byTown = new Map();
  for (const f of phFestivals || []) {
    if (!f.start || !f.town) continue;
    const k = townKeyOf(f.town);
    if (!byTown.has(k)) byTown.set(k, []);
    byTown.get(k).push({ tokens: nameTokens(f.name), year: Number(f.start.slice(0, 4)) });
  }
  return (name, city) => {
    const tokens = nameTokens(name);
    const years = new Set((byTown.get(townKeyOf(city)) || []).filter((e) => similar(e.tokens, tokens)).map((e) => e.year));
    return [...years].sort();
  };
}

// "Liberec, okres Liberec, Liberecký kraj, Severovýchod, Česko" -> "Liberecký"
function regionFromLabel(label = '') {
  if (/Hlavní město Praha/.test(label)) return 'Praha';
  if (/Kraj Vysočina/.test(label)) return 'Vysočina';
  const m = /(\p{L}+) kraj\b/u.exec(label);
  if (m && CZ_REGIONS.includes(m[1])) return m[1];
  // Prague and its districts: "Praha, Česko", "Kobylisy, Praha 8, …, Praha, 182 00, Česko"
  return /(^|, )Praha(,|$)/.test(label) ? 'Praha' : null;
}

async function main() {
  const { clubs: list } = await readJson(path.join(DATA_DIR, 'clubs-list.json'));
  const gigData = await loadAllGigs();
  const details = await readJson(path.join(DATA_DIR, 'club-details.json'), {});
  const geo = { ...(await readJson(path.join(DATA_DIR, 'geocode-cache.json'), {})), ...GEOCODE_FIXES };
  const ph = await readJson(path.join(DATA_DIR, 'ph.json'), null);
  const editions = editionIndex(ph?.festivals);

  const candidates = list.filter((c) => c.country === 'CZ' || c.country === null);
  const bySlug = new Map(candidates.map((c) => [c.slug, c]));
  const match = createVenueMatcher(candidates);

  const genres = [ALT_GENRE]; // the user's focus, listed first in the UI
  const genreIdx = (name) => {
    let i = genres.indexOf(name);
    if (i < 0) i = genres.push(name) - 1;
    return i;
  };
  const compactGig = (g, extra = {}) => {
    const out = { id: g.id, d: g.start, n: g.name };
    if (g.end) out.e = g.end;
    if (g.startTime) out.t = g.startTime;
    if (g.bands.length) out.b = g.bands.map((b) => (b.slug ? [b.name, b.slug] : [b.name]));
    if (g.bandsTotal > g.bands.length) out.bt = g.bandsTotal;
    if (g.genres.length) out.g = g.genres.map(genreIdx);
    if (g.cancelled) out.x = 1;
    if (g.contacts) out.c = g.contacts;
    if (g.src && g.src !== 'bz') out.s = g.src;
    if (g.url) out.u = g.url;
    if (g.org) out.o = g.org;
    if (g.note) out.nt = g.note;
    return Object.assign(out, extra);
  };

  // --- assign gigs to clubs or to "other venue" town buckets -------------------
  const clubGigs = new Map();
  const venueCoords = new Map();
  const towns = new Map();
  let matchedByName = 0;
  let dropped = 0;
  for (const g of gigData.gigs) {
    let slug = g.venue.slug;
    let extra = {};
    const city = canonicalTown(g.venue.city || g.city);
    if (isAbroad(city)) {
      dropped++;
      continue;
    }
    if (!slug && g.venue.name && city) {
      slug = match(g.venue.name, city);
      if (slug) {
        extra = { vn: g.venue.name }; // listed under a hand-typed venue name
        matchedByName++;
      }
    }
    if (slug) {
      if (!bySlug.has(slug)) {
        dropped++; // club abroad
        continue;
      }
      g._slug = slug;
      if (g.venue.lat && g.venue.slug) venueCoords.set(slug, [g.venue.lat, g.venue.lng]);
      if (!clubGigs.has(slug)) clubGigs.set(slug, []);
      clubGigs.get(slug).push(compactGig(g, extra));
      continue;
    }
    if (!city) {
      dropped++;
      continue;
    }
    const key = townKeyOf(city);
    if (!towns.has(key)) towns.set(key, { city, gigs: [] });
    towns.get(key).gigs.push(g);
  }

  // --- clubs ------------------------------------------------------------------
  const clubs = [];
  const stats = { noCoords: 0, approx: 0, abroad: 0, noDetails: 0, removed: 0 };
  for (const c of candidates) {
    const d = details[c.slug];
    if (d?.missing) {
      stats.removed++;
      continue;
    }
    const town = (c.city || d?.town || '').split(',')[0].trim() || null;
    let lat = null;
    let lng = null;
    let approx = false;
    const tryCoords = (p, isApprox = false) => {
      if (lat === null && p && inCzBbox(p[0], p[1])) {
        [lat, lng] = p;
        approx = isApprox;
      }
    };
    if (d?.lat) tryCoords([d.lat, d.lng]);
    tryCoords(venueCoords.get(c.slug));
    const addr = d && (d.mapAddress || d.address);
    const addrHit = addr && geo[addressQuery(addr)];
    if (addrHit && !addrHit.none) {
      // A hit that only resolved to a town/region is not a street address.
      const exact = !['city', 'town', 'village', 'municipality', 'county', 'state', 'suburb', 'hamlet'].includes(addrHit.type);
      tryCoords([addrHit.lat, addrHit.lng], !exact);
    }
    const townHit = town && usableTownHit(geo[townQuery(town)], town);
    if (townHit) tryCoords([townHit.lat, townHit.lng], true);

    if (lat === null) {
      if (c.country === null) stats.abroad++;
      else stats.noCoords++;
      continue;
    }
    if (!d) stats.noDetails++;
    if (approx) stats.approx++;

    const gigs = (clubGigs.get(c.slug) || []).sort((a, b) => b.d.localeCompare(a.d));
    const club = {
      id: c.slug,
      name: d?.name || c.name,
      city: town,
      region: c.region,
      lat: +lat.toFixed(6),
      lng: +lng.toFixed(6),
    };
    if (approx) club.approx = 1;
    if (d?.address || d?.mapAddress) club.address = d.address || d.mapAddress;
    if (d?.emails?.length) club.emails = d.emails;
    if (d?.phones?.length) club.phones = d.phones;
    if (d?.links?.length) club.links = d.links;
    if (d?.titleImage || c.image) club.image = d?.titleImage || c.image;
    if (d?.tech) club.tech = d.tech;
    if (!d) club.pending = 1; // contacts not fetched yet
    if (gigs.length) club.gigs = gigs;
    clubs.push(club);
  }

  // --- other venues, grouped per town --------------------------------------------
  const townOut = [];
  let townGigs = 0;
  let townsAbroad = 0;
  for (const [key, t] of towns) {
    const hit = usableTownHit(geo[townQuery(t.city)], t.city);
    if (!hit || !inCzBbox(hit.lat, hit.lng)) {
      if (geo[townQuery(t.city)]?.cc && geo[townQuery(t.city)].cc !== 'cz') townsAbroad++;
      continue;
    }
    const venues = new Map();
    for (const g of t.gigs) {
      const name = g.venue.name || '';
      const k = fold(name) || '?';
      if (!venues.has(k)) venues.set(k, { name: name || null, gigs: [] });
      const v = venues.get(k);
      if (g.venue.web && !v.web) v.web = g.venue.web;
      if (g.venue.address && !v.address) v.address = g.venue.address;
      v.gigs.push(compactGig(g));
    }
    townGigs += t.gigs.length;
    townOut.push({
      id: String(key),
      city: t.city,
      region: regionFromLabel(hit.label),
      lat: +hit.lat.toFixed(5),
      lng: +hit.lng.toFixed(5),
      venues: [...venues.values()].map((v) => ({ ...v, gigs: v.gigs.sort((a, b) => b.d.localeCompare(a.d)) })),
    });
  }

  // --- festivals: clusters of near-duplicate entries posted by each playing band ---
  const clubById = new Map(clubs.map((c) => [c.id, c]));
  const festivals = [];
  let festAbroad = 0;
  for (const f of detectFestivals(gigData.gigs.filter((g) => !isAbroad(g.venue.city || g.city)))) {
    const atClub = f.gigs.map((g) => clubById.get(g._slug)).find(Boolean);
    const city = canonicalTown(f.gigs[0].venue.city || f.gigs[0].city);
    // A street address (Kudy z nudy) beats a club guess, which beats the town centre.
    const addrHit = f.gigs
      .map((g) => g.venue.address && geo[addressQuery(g.venue.address)])
      .find((h) => h && !h.none && inCzBbox(h.lat, h.lng));
    let place = null;
    if (addrHit) place = { lat: +addrHit.lat.toFixed(5), lng: +addrHit.lng.toFixed(5), region: regionFromLabel(addrHit.label) || atClub?.region, city, ...(atClub ? { club: atClub.id } : {}) };
    else if (atClub) place = { lat: atClub.lat, lng: atClub.lng, region: atClub.region, club: atClub.id, city: atClub.city };
    else {
      const hit = city && usableTownHit(geo[townQuery(city)], city);
      if (hit && inCzBbox(hit.lat, hit.lng)) place = { lat: +hit.lat.toFixed(5), lng: +hit.lng.toFixed(5), region: regionFromLabel(hit.label), approx: 1, city };
    }
    if (!place) {
      festAbroad++;
      continue;
    }
    const venueNames = new Map();
    for (const g of f.gigs) if (g.venue.name) venueNames.set(g.venue.name, (venueNames.get(g.venue.name) || 0) + 1);
    const venue = [...venueNames].sort((a, b) => b[1] - a[1])[0]?.[0] || null;
    // Organisers (Kudy z nudy), deduped by email/name.
    const orgs = [];
    for (const g of f.gigs) if (g.org && !orgs.some((o) => (o.email && o.email === g.org.email) || (o.name && o.name === g.org.name))) orgs.push(g.org);
    const years = editions(f.name, city).filter((y) => y < Number(f.start.slice(0, 4)));
    const fest = {
      // The id keys our outreach records, so it must not move when a newer source joins:
      // kdykam (added later) only names a festival nobody else lists.
      id: String(f.gigs.map((g) => g.id).sort((a, b) => (String(a).startsWith('kdy:') - String(b).startsWith('kdy:')) || (String(a) < String(b) ? -1 : 1))[0]),
      name: f.name,
      start: f.start,
      end: f.end > f.start ? f.end : undefined,
      ...place,
      venue: atClub ? undefined : venue,
      bands: f.bands.map((b) => (b.slug ? [b.name, b.slug] : [b.name])),
      gigs: f.gigs.map((g) => compactGig(g)).sort((a, b) => a.d.localeCompare(b.d)),
      src: [...new Set(f.gigs.map((g) => g.src || 'bz'))],
      orgs: orgs.length ? orgs : undefined,
      years: years.length ? years : undefined, // earlier editions seen on plzenskahudba.cz
    };
    festivals.push(JSON.parse(JSON.stringify(fest))); // drop undefined keys
  }
  festivals.sort((a, b) => a.start.localeCompare(b.start));

  const out = {
    generatedAt: new Date().toISOString(),
    asOf: gigData.asOf,
    from: gigData.from,
    to: gigData.to,
    sources: SOURCE_NAMES,
    genres,
    clubs,
    towns: townOut,
    festivals,
  };
  await writeJson(path.join(DATA_DIR, 'venues.json'), out, false);

  const withGigs = clubs.filter((c) => c.gigs).length;
  const withEmail = clubs.filter((c) => c.emails).length;
  console.log(`Built data/venues.json`);
  console.log(`  clubs on map:   ${clubs.length} (${withGigs} with gigs, ${withEmail} with email, ${stats.approx} approximate pins, ${stats.noDetails} without contact details yet)`);
  console.log(`  not on map:     ${stats.noCoords} without coordinates, ${stats.abroad} outside CZ, ${stats.removed} removed profiles`);
  console.log(`  gigs:           ${gigData.gigs.length} total, ${matchedByName} matched to clubs by venue name, ${townGigs} at other venues in ${townOut.length} towns, ${dropped} abroad/unplaced`);
  const bySrc = {};
  for (const g of gigData.gigs) bySrc[g.src || 'bz'] = (bySrc[g.src || 'bz'] || 0) + 1;
  console.log(`  sources:        ${Object.entries(bySrc).map(([s, n]) => `${SOURCE_NAMES[s] || s} ${n}`).join(', ')}`);
  console.log(
    `  festivals:      ${festivals.length} (${festivals.filter((f) => f.club).length} at clubs, ${festivals.filter((f) => f.gigs.some((g) => g.g?.includes(0))).length} alt/punk/underground, ${festivals.filter((f) => f.years).length} with earlier editions, ${festivals.filter((f) => f.orgs).length} with organiser contacts; ${festAbroad} abroad or not yet geocoded)`,
  );
  if (townsAbroad) console.log(`  towns abroad:   ${townsAbroad} (left off the map)`);
  const pendingTowns = [...towns.values()].filter((t) => !(townQuery(t.city) in geo)).length;
  if (pendingTowns) console.log(`  ! ${pendingTowns} towns not geocoded yet — run: npm run geocode`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
