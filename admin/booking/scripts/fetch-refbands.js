#!/usr/bin/env node
// Tour lists of "reference bands": bands in your scene whose gigs show which
// venues and festivals book that kind of music. Add more bands to REF_BANDS.
// Output: data/refbands.json
import path from 'node:path';
import * as cheerio from 'cheerio';
import { cachedFetch, writeJson, rateLimiter, arg, bandzoneGate, DATA_DIR } from './lib/http.js';
import { normalizeSpace } from './lib/util.js';
import { ALT_GENRE } from './lib/sources.js';

const since = arg('since', '2024-01-01');
const gate = rateLimiter(1000);

// parser 'wp-concert-table': <table class="concert-list-table"> Datum | Čas | Město | Místo | Odkaz
// parser 'bandzone': the band's whole gig archive from bandzone (/api/band/gigs-archive, the
//   same call the profile's "Koncerty" tab makes), with the venue's club profile when it has one.
// since: how far back this band's gigs count (default --since); small bands play rarely,
//   so older gigs still show which clubs and festivals book that music.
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
  {
    id: 'caligari',
    name: 'Kabaret Dr. Caligariho',
    url: 'https://bandzone.cz/kabaretdrcaligariho',
    slug: 'kabaretdrcaligariho',
    genre: 'alternative-glam-underground',
    genres: ['Pop / Rock / Punk', ALT_GENRE],
    parser: 'bandzone',
    since: '2019-01-01',
  },
  {
    id: 'zputnik',
    name: 'Zputnik',
    url: 'https://bandzone.cz/zputnik',
    slug: 'zputnik',
    genre: 'alternative-rock-underground',
    genres: ['Pop / Rock / Punk', ALT_GENRE],
    parser: 'bandzone',
    since: '2019-01-01',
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

// Gig times come as UTC instants; Czech dates and clock times need Europe/Prague.
const PRAGUE = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Prague', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' });
const local = (iso) => {
  const [date, time] = PRAGUE.format(new Date(iso)).split(' ');
  return { date, time: time === '00:00' ? null : time };
};

async function bandzoneArchive(band) {
  const concerts = [];
  for (let page = 1; page <= 40; page++) {
    const url = `https://bandzone.cz/api/band/gigs-archive?slug=${encodeURIComponent(band.slug)}&page=${page}&perPage=50`;
    const { body } = await cachedFetch(url, { namespace: 'refbands', key: `${band.id}-bz-${page}`, maxAgeDays: page === 1 ? 0.5 : 7, gate: bandzoneGate, type: 'json' });
    for (const g of body.items || []) {
      const { date, time } = local(g.dateFrom);
      const end = g.dateUntil ? local(g.dateUntil).date : null;
      const venue = g.venueName || g.venueText || null;
      concerts.push({
        date,
        end: end && end > date ? end : null,
        time,
        town: g.cityName || null,
        title: g.title || null,
        place: [g.title, venue].filter(Boolean).join(', '),
        venue,
        venueSlug: g.venueSlug || null,
        lat: g.latitude ?? null,
        lng: g.longitude ?? null,
        link: g.gigId ? `https://bandzone.cz/akce/${g.gigId}` : band.url,
      });
    }
    // Newest first: stop at the last page or once it reaches back past `since`.
    if (page >= (body.totalPages || 1) || concerts.some((c) => c.date < (band.since || since))) break;
  }
  return concerts;
}

async function main() {
  const out = [];
  for (const band of REF_BANDS) {
    if (band.parser === 'bandzone') {
      const from = band.since || since;
      const list = (await bandzoneArchive(band)).filter((c) => c.date >= from).sort((a, b) => a.date.localeCompare(b.date));
      console.log(`  ${band.name}: ${list.length} concerts since ${from} (${list.filter((c) => c.venueSlug).length} at bandzone clubs)`);
      out.push({ id: band.id, name: band.name, url: band.url, genre: band.genre, genres: band.genres, since: from, concerts: list });
      continue;
    }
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
