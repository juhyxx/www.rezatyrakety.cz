#!/usr/bin/env node
// kdykam.com: upcoming festivals across Czechia, including small punk / rock / metal
// open-airs that never post on bandzone and sit outside the Plzeň region.
//   1. walks the day pages /cs/day/YYYY-MM-DD/?kind=festivaly from today on
//      (the /cs/festivaly/ list is capped at 350 events and the month calendar
//      only shows highlights; past days are gone, so earlier runs are kept)
//   2. keeps festivals a band could play at (music, not wine/advent/film/balls)
//   3. reads each kept event page's JSON-LD for dates, address and line-up
// Output: data/kdykam.json
// robots.txt allows /cs/day/ and /cs/event/; we stay at 1 request/second.
import path from 'node:path';
import * as cheerio from 'cheerio';
import { cachedFetch, readJson, writeJson, rateLimiter, arg, DATA_DIR } from './lib/http.js';
import { normalizeSpace } from './lib/util.js';
import { fold } from './lib/match.js';
import { genresFromText, isMusicEvent } from './lib/genres.js';

const BASE = 'https://kdykam.com';
const OUT = path.join(DATA_DIR, 'kdykam.json');
const gate = rateLimiter(Number(process.env.KDYKAM_DELAY_MS ?? 1000));
const days = Number(arg('days', 400));
const get = (url, namespace, key, maxAgeDays) => cachedFetch(url, { namespace, key, maxAgeDays, gate });

// kdykam files wine trails, advent markets, balls and film clubs under "festival" too.
const NOT_MUSIC =
  /\bples\b|advent|vanoc|mikulas|\bcert|krampus|jarmark|\btrhy?\b|degust|\bvin(a|o|ni|ne|um)?\b|vinar|vinn|sklep|karneval|maturit|film|kino|promit|cestovatel|cokol|food|gastro|burger|pivovaru|minipivovar|knizn|poezie|komiks|comic|con\b|anime|design|vystav|divadl|loutk|pohad|tanec|dance|zouk|bachata|salsa|motosraz|muzejni noc|abonma|cyklus|maraton|kviz|summit|expo/;

// ...unless the name itself says it is a gig ("PUNKOVÝ VÁNOCE", "Rock na hradě").
const CLEARLY_MUSIC = /punk|rock|metal|hardcore|\bhc\b|\bska\b|\boi\b|grind|crust|koncert|kapel|open ?air|\bfest\b|fest\b|unplugged|underground/;

const isoDay = (d) => d.toISOString().slice(0, 10);
const daysBetween = (a, b) => (Date.parse(b) - Date.parse(a)) / 86_400_000;

function parseDay(html) {
  const $ = cheerio.load(html);
  const out = [];
  $('article[data-kind="festival"]').each((_, el) => {
    const $el = $(el);
    const id = $el.attr('data-event-id');
    if (!id) return;
    const span = normalizeSpace($el.find('span.text-xs').first().text()); // "(2 dny)", "(118 dní)"
    out.push({
      id,
      name: normalizeSpace($el.find('h3').first().text()),
      city: $el.attr('data-city') || null,
      tags: $el.attr('data-tags') || '',
      place: normalizeSpace($el.find('span.truncate').first().text()) || null,
      description: normalizeSpace($el.find('p.text-sm').first().text()),
      spanDays: Number(/\((\d+)\s+dn/.exec(span)?.[1] || 1),
    });
  });
  return out;
}

function parseEvent(html) {
  const $ = cheerio.load(html);
  let ld = null;
  $('script[type="application/ld+json"]').each((_, s) => {
    try {
      const j = JSON.parse($(s).html());
      if (j['@type'] === 'Event') ld = j;
    } catch {
      /* ignore broken blocks */
    }
  });
  if (!ld) return null;
  const addr = ld.location?.address || {};
  const street = normalizeSpace(addr.streetAddress) || null;
  const offer = Array.isArray(ld.offers) ? ld.offers[0] : ld.offers;
  return {
    start: ld.startDate?.slice(0, 10) || null,
    end: ld.endDate?.slice(0, 10) || null,
    venue: normalizeSpace(ld.location?.name) || null,
    street,
    postalCode: /\b(\d{3} ?\d{2})\b/.exec(street || '')?.[1]?.replace(' ', '') || null,
    town: normalizeSpace(addr.addressLocality) || null,
    country: addr.addressCountry || null,
    bands: (ld.performer || []).filter((p) => p?.name).map((p) => ({ name: normalizeSpace(p.name) })),
    description: normalizeSpace(ld.description || '').slice(0, 400),
    tickets: offer?.url || null,
  };
}

async function main() {
  // Every day page lists every festival running that day, so multi-day ones repeat.
  const seen = new Map();
  const today = new Date();
  for (let i = 0; i < days; i++) {
    const day = isoDay(new Date(today.getTime() + i * 86_400_000));
    let body;
    try {
      // Near days change most (new events, line-ups); far ones rarely.
      ({ body } = await get(`${BASE}/cs/day/${day}/?kind=festivaly`, 'kdykam-day', day, i < 30 ? 1 : 7));
    } catch (err) {
      // Days past the site's horizon answer 404/410: nothing more to read.
      if (err.status === 404 || err.status === 410) break;
      console.warn(`  ! ${day}: ${err.message}`);
      continue;
    }
    for (const e of parseDay(body)) if (!seen.has(e.id)) seen.set(e.id, e);
    if ((i + 1) % 30 === 0) console.log(`  ${day}: ${seen.size} festivals so far`);
  }

  const all = [...seen.values()];
  const keep = all.filter(
    (e) =>
      e.spanDays <= 21 && // seasons and concert series, not something a band applies to
      e.city !== 'Česká republika' && // tours listed as one "festival"
      (CLEARLY_MUSIC.test(fold(e.name)) || !NOT_MUSIC.test(fold(e.name))) &&
      isMusicEvent(e.name, e.description),
  );
  console.log(`kdykam: ${all.length} festivals listed, ${keep.length} look like music → reading event pages`);

  const events = [];
  let n = 0;
  for (const e of keep) {
    try {
      const { body } = await get(`${BASE}/cs/event/${e.id}/`, 'kdykam-event', e.id, 14);
      const d = parseEvent(body);
      if (!d?.start || (d.country && d.country !== 'CZ')) continue;
      // Running cards say "právě probíhá" instead of a length, so check the real dates.
      if (d.end && daysBetween(d.start, d.end) > 21) continue;
      const town = d.town || e.city;
      if (!town || /různá místa|Česká republika/i.test(town)) continue;
      events.push({
        id: e.id,
        url: `${BASE}/cs/event/${e.id}/`,
        name: e.name,
        start: d.start,
        end: d.end && d.end > d.start ? d.end : null,
        venue: d.venue || e.place?.split(',')[0] || null,
        street: d.street,
        postalCode: d.postalCode,
        town,
        bands: d.bands,
        tags: e.tags,
        genres: genresFromText(e.name, e.description, d.description),
        description: d.description || e.description,
        tickets: d.tickets,
      });
    } catch (err) {
      console.warn(`  ! event ${e.id}: ${err.message}`);
    }
    if (++n % 50 === 0) console.log(`  ${n}/${keep.length} event pages`);
  }

  // The site drops past days, so keep what earlier runs found before today.
  const prev = await readJson(OUT, { events: [] });
  const ids = new Set(events.map((e) => e.id));
  const kept = prev.events.filter((e) => !ids.has(e.id) && (e.end || e.start) < isoDay(today));
  const merged = [...kept, ...events].sort((a, b) => a.start.localeCompare(b.start));

  await writeJson(OUT, { fetchedAt: new Date().toISOString(), events: merged });
  console.log(`Saved ${merged.length} festivals → data/kdykam.json (${events.length} upcoming, ${kept.length} kept from earlier runs)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
