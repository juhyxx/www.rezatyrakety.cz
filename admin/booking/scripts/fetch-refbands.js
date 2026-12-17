#!/usr/bin/env node
// Tour lists of "reference bands": bands in your scene whose gigs show which
// venues and festivals book that kind of music. Add more bands to REF_BANDS.
// Output: data/refbands.json
import path from 'node:path';
import * as cheerio from 'cheerio';
import { cachedFetch, writeJson, rateLimiter, arg, DATA_DIR } from './lib/http.js';
import { normalizeSpace } from './lib/util.js';
import { ALT_GENRE } from './lib/sources.js';

const since = arg('since', '2024-01-01');
const gate = rateLimiter(1000);

// parser 'wp-concert-table': <table class="concert-list-table"> Datum | Čas | Město | Místo | Odkaz
const REF_BANDS = [
  {
    id: 'ujd',
    name: 'Už jsme doma',
    url: 'https://uzjsmedoma.com/koncerty/',
    genre: 'alternative-rock-punk-underground',
    genres: ['Pop / Rock / Punk', ALT_GENRE],
    pages: (n) => (n === 0 ? 'https://uzjsmedoma.com/koncerty/' : n === 1 ? 'https://uzjsmedoma.com/archiv-koncertu' : `https://uzjsmedoma.com/koncerty/archiv-koncertu/page/${n}/`),
    parser: 'wp-concert-table',
  },
];

const isoDate = (s) => {
  const m = /(\d{1,2})\.(\d{1,2})\.(\d{4})/.exec(s || '');
  return m ? `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}` : null;
};

function parseConcertTable(html) {
  const $ = cheerio.load(html);
  return $('table.concert-list-table tr')
    .toArray()
    .map((tr) => $(tr).find('td'))
    .filter((td) => td.length >= 4)
    .map((td) => ({
      date: isoDate(td.eq(0).text()),
      time: normalizeSpace(td.eq(1).text()) || null,
      town: normalizeSpace(td.eq(2).text()),
      place: normalizeSpace(td.eq(3).text()),
      link: td.eq(4).find('a').attr('href') || null,
    }));
}

async function main() {
  const out = [];
  for (const band of REF_BANDS) {
    const concerts = new Map();
    for (let n = 0; n < 40; n++) {
      let rows;
      try {
        const { body } = await cachedFetch(band.pages(n), { namespace: 'refbands', key: `${band.id}-${n}`, maxAgeDays: n === 0 ? 0.5 : 7, gate });
        rows = parseConcertTable(body);
      } catch (err) {
        if (err.status === 404) break;
        throw err;
      }
      if (!rows.length) break;
      for (const r of rows) concerts.set(`${r.date}|${r.town}|${r.place}`, r);
      // The archive is newest-first; stop once a page reaches back past --since.
      if (n > 0 && rows.every((r) => r.date && r.date < since)) break;
      if (n > 0 && rows.some((r) => r.date && r.date < since)) break;
    }
    const list = [...concerts.values()].filter((c) => c.date && c.date >= since).sort((a, b) => a.date.localeCompare(b.date));
    console.log(`  ${band.name}: ${list.length} concerts since ${since}`);
    out.push({ id: band.id, name: band.name, url: band.url, genre: band.genre, genres: band.genres, concerts: list });
  }
  await writeJson(path.join(DATA_DIR, 'refbands.json'), { fetchedAt: new Date().toISOString(), bands: out });
  console.log('Saved → data/refbands.json');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
