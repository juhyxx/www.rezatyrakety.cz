#!/usr/bin/env node
// plzenskahudba.cz: a hand-curated gig guide for the Plzeň region.
//   • mista.php                      ~2,400 venues (town, name, website, type)
//   • rozpis.php?filter=koncerty     upcoming concerts with bands
//   • rozpis.php?filter=festivaly…   upcoming + every past festival since 2010,
//                                    which tells us which festivals repeat yearly
//   • rozpis.php?detail=N            line-ups of festivals since --from
// Output: data/ph.json   (no robots.txt on the site; we stay at 1 request/second)
import path from 'node:path';
import * as cheerio from 'cheerio';
import { cachedFetch, writeJson, rateLimiter, arg, DATA_DIR } from './lib/http.js';
import { normalizeSpace, todayIso } from './lib/util.js';

const BASE = 'https://plzenskahudba.cz';
const gate = rateLimiter(1000);
const from = arg('from', '2026-01-01');
const get = (url, key, maxAgeDays) => cachedFetch(`${BASE}/${url}`, { namespace: 'ph', key, maxAgeDays, gate });

// "7.11.2026" -> "2026-11-07"
const isoDate = (s) => {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(s || '');
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};
const idFrom = (href, param = 'detail') => Number(new URLSearchParams((href || '').split('?')[1] || '').get(param)) || null;

function rows($, table) {
  return $(table)
    .find('tr')
    .toArray()
    .filter((tr) => $(tr).find('td').length);
}

function parseVenues(html) {
  const $ = cheerio.load(html);
  return rows($, $('table.tabTB').first()).map((tr) => {
    const td = $(tr).find('td');
    return {
      id: idFrom(td.eq(4).find('a').attr('href')),
      town: normalizeSpace(td.eq(0).text()),
      name: normalizeSpace(td.eq(1).text()),
      web: normalizeSpace(td.eq(2).find('a').attr('href')) || null,
      type: normalizeSpace(td.eq(3).text()),
    };
  });
}

function parseConcerts(html) {
  const $ = cheerio.load(html);
  return rows($, $('table.tabTB').first()).map((tr) => {
    const td = $(tr).find('td');
    const info = normalizeSpace(td.eq(5).text());
    const time = /Začátek v (\d{1,2}:\d{2})/.exec(info)?.[1] || null;
    const title = normalizeSpace(info.replace(/Začátek v \d{1,2}:\d{2}\.?/, '')) || null;
    return {
      date: isoDate(td.eq(0).text()),
      bands: td
        .eq(1)
        .find('a')
        .toArray()
        .map((a) => ({ id: idFrom($(a).attr('href')), name: normalizeSpace($(a).text()) })),
      town: normalizeSpace(td.eq(2).text()),
      venueId: idFrom(td.eq(3).find('a').attr('href')),
      venue: normalizeSpace(td.eq(3).text()),
      type: normalizeSpace(td.eq(4).text()),
      time,
      title,
    };
  });
}

function parseFestivals(html) {
  const $ = cheerio.load(html);
  const out = [];
  $('table.tabTB').each((_, table) => {
    for (const tr of rows($, table)) {
      const td = $(tr).find('td');
      out.push({
        id: idFrom(td.eq(5).find('a').attr('href')),
        start: isoDate(td.eq(0).text()),
        end: isoDate(td.eq(1).text()),
        name: normalizeSpace(td.eq(2).text()),
        town: normalizeSpace(td.eq(3).text()),
        venueId: idFrom(td.eq(4).find('a').attr('href')),
        venue: normalizeSpace(td.eq(4).text()),
      });
    }
  });
  return out;
}

function parseLineup(html) {
  const $ = cheerio.load(html);
  const bands = [];
  $('table.tabTB tr').each((_, tr) => {
    const a = $(tr).find('td a[href*="kapely.php"]').first();
    if (a.length) bands.push({ id: idFrom(a.attr('href')), name: normalizeSpace(a.text()) });
  });
  return bands;
}

async function main() {
  const venues = parseVenues((await get('mista.php', 'venues', 7)).body);
  const concerts = parseConcerts((await get('rozpis.php?filter=koncerty', 'concerts', 0.5)).body);
  const festivals = parseFestivals((await get('rozpis.php?filter=festivaly&odehrane=1', 'festivals', 0.5)).body);
  console.log(`plzenskahudba.cz: ${venues.length} venues, ${concerts.length} upcoming concerts, ${festivals.length} festivals (incl. history)`);

  const today = todayIso();
  const recent = festivals.filter((f) => f.id && (f.end || f.start) >= from);
  console.log(`  reading line-ups of ${recent.length} festivals since ${from}`);
  for (const f of recent) {
    try {
      const past = (f.end || f.start) < today;
      f.bands = parseLineup((await get(`rozpis.php?detail=${f.id}`, `fest-${f.id}`, past ? 60 : 3)).body);
    } catch (err) {
      console.warn(`  ! festival ${f.id}: ${err.message}`);
    }
  }

  await writeJson(path.join(DATA_DIR, 'ph.json'), { fetchedAt: new Date().toISOString(), venues, concerts, festivals });
  console.log(`Saved → data/ph.json`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
