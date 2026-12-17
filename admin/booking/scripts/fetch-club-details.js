#!/usr/bin/env node
// Step 3: for every Czech club, read the "Kontakty" tab (address, phone, email,
// web/social links, map coordinates). For clubs with gigs in the fetched range,
// also read "Info pro kapely" (capacity, PA, backline).
// Clubs with gigs are fetched first, so an interrupted run still covers the
// ones that matter. Progress is saved every 25 clubs; re-runs reuse the cache.
// Output: data/club-details.json
import path from 'node:path';
import * as cheerio from 'cheerio';
import { cachedFetch, readJson, writeJson, arg, DATA_DIR } from './lib/http.js';
import { normalizeSpace } from './lib/util.js';
import { createVenueMatcher } from './lib/match.js';

const maxAgeDays = Number(arg('max-age', 30));
const limit = Number(arg('limit', Infinity));
const includeForeign = !!arg('all', false);
const OUT = path.join(DATA_DIR, 'club-details.json');

const PHONE_RE = /^[+(]?\d[\d\s/().-]{6,}\d$/;

export function parseContacts(html) {
  const $ = cheerio.load(html);
  const links = [];
  $('ul.profiles li a[href]').each((_, a) => {
    const url = $(a).attr('href').trim();
    const type = ($(a).attr('data-original-title') || '').trim().toLowerCase() || 'web';
    if (url && !links.some((l) => l.url === url)) links.push({ type, url });
  });

  const $addr = $('address').first().clone();
  const emails = [];
  $addr.find('a[href^="mailto:"]').each((_, a) => {
    const e = $(a).attr('href').slice(7).trim();
    if (e && !emails.includes(e)) emails.push(e);
  });
  $addr.find('strong').first().remove();
  $addr.find('a[href^="mailto:"]').remove();
  $addr.find('br').replaceWith('\n');
  const phones = [];
  const addressLines = [];
  for (const raw of $addr.text().split('\n')) {
    const line = normalizeSpace(raw);
    if (!line) continue;
    (PHONE_RE.test(line) ? phones : addressLines).push(line);
  }

  // The embedded Google map carries "...address@lat,lng".
  let lat = null;
  let lng = null;
  let mapAddress = null;
  const src = $('iframe[src*="maps.google"]').attr('src');
  if (src) {
    try {
      const daddr = new URL(src).searchParams.get('daddr') || '';
      const m = /@(-?\d+(?:\.\d+)?),\s*(-?\d+(?:\.\d+)?)\s*$/.exec(daddr);
      if (m) {
        lat = Number(m[1]);
        lng = Number(m[2]);
      }
      mapAddress = normalizeSpace(daddr.replace(/@.*$/, '')) || null;
    } catch {
      /* ignore malformed map URLs */
    }
  }

  return {
    name: normalizeSpace($('#clubHeaderWrapper h1').text()) || null,
    town: normalizeSpace($('#clubHeaderWrapper h2').text()) || null,
    titleImage: $('#clubTitleImage img').attr('src') || null,
    address: addressLines.join(', ') || null,
    mapAddress,
    phones,
    emails,
    links,
    lat: lat || null,
    lng: lng || null,
  };
}

export function parseTech(html) {
  const $ = cheerio.load(html);
  const sections = [];
  $('#__tab-mainTabs .half50').each((_, half) => {
    const title = normalizeSpace($(half).find('header h3').first().text());
    const rows = [];
    $(half)
      .find('table tr')
      .each((__, tr) => {
        const $th = $(tr).find('th').first().clone();
        $th.find('.tooltip').remove();
        const label = normalizeSpace($th.text()).replace(/:$/, '');
        const value = normalizeSpace($(tr).find('td').first().text());
        if (label && value) rows.push([label, value]);
      });
    if (title && rows.length) sections.push({ title, rows });
  });
  return sections.length ? sections : null;
}

async function main() {
  const { clubs: allClubs } = await readJson(path.join(DATA_DIR, 'clubs-list.json'));
  const { gigs } = await readJson(path.join(DATA_DIR, 'gigs.json'), { gigs: [] });
  // Clubs without a parsed city (country null) are kept; build.js decides by coordinates.
  const clubs = allClubs.filter((c) => includeForeign || c.country !== 'SK' && c.country !== 'PL');

  // Count gigs per club (linked + name-matched) to fetch active clubs first.
  const match = createVenueMatcher(clubs);
  const gigCount = new Map();
  for (const g of gigs) {
    const slug = g.venue.slug || (g.venue.name ? match(g.venue.name, g.venue.city || g.city) : null);
    if (slug) gigCount.set(slug, (gigCount.get(slug) || 0) + 1);
  }
  const queue = [...clubs].sort((a, b) => (gigCount.get(b.slug) || 0) - (gigCount.get(a.slug) || 0));

  const details = await readJson(OUT, {});
  let done = 0;
  let fetched = 0;
  const started = Date.now();
  for (const club of queue.slice(0, limit)) {
    const base = `https://bandzone.cz/klub/${encodeURIComponent(club.slug)}`;
    try {
      const contacts = await cachedFetch(`${base}?at=contacts`, { namespace: 'club-contacts', key: club.slug, maxAgeDays });
      const entry = { ...parseContacts(contacts.body), fetchedAt: new Date().toISOString() };
      if (!contacts.cached) fetched++;
      if (gigCount.get(club.slug)) {
        const tech = await cachedFetch(`${base}?at=tech`, { namespace: 'club-tech', key: club.slug, maxAgeDays });
        entry.tech = parseTech(tech.body);
        if (!tech.cached) fetched++;
      }
      details[club.slug] = entry;
    } catch (err) {
      console.warn(`  ! ${club.slug}: ${err.message}`);
      if (err.status === 404) details[club.slug] = { missing: true, fetchedAt: new Date().toISOString() };
    }
    done++;
    if (done % 25 === 0 || done === queue.length) {
      await writeJson(OUT, details);
      const rate = fetched / Math.max(1, (Date.now() - started) / 1000);
      const left = queue.length - done;
      console.log(`  ${done}/${queue.length} clubs (${fetched} pages downloaded${rate ? `, ~${Math.ceil(left / Math.max(rate, 0.5) / 60)} min left` : ''})`);
    }
  }
  await writeJson(OUT, details);
  const withEmail = Object.values(details).filter((d) => d.emails?.length).length;
  const withCoords = Object.values(details).filter((d) => d.lat).length;
  console.log(`Saved details for ${Object.keys(details).length} clubs → data/club-details.json (${withEmail} with email, ${withCoords} with coordinates)`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
