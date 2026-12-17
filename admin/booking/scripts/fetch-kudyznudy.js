#!/usr/bin/env node
// Kudy z nudy (CzechTourism's event portal): upcoming festivals and music events,
// with the organiser's name, email and phone from each event page.
//   1. walks the public calendars /kalendar-akci/festivaly and
//      /kalendar-akci/hudebni-a-divadelni-akce (12 events per page)
//   2. keeps events a band could play at (music, not film/food/theatre)
//   3. reads each kept event page for organiser, venue address and tags
// Output: data/kzn-events.json
// robots.txt allows these paths; we stay at 1 request/second.
import path from 'node:path';
import * as cheerio from 'cheerio';
import { cachedFetch, writeJson, rateLimiter, arg, DATA_DIR } from './lib/http.js';
import { normalizeSpace } from './lib/util.js';
import { genresFromText, isMusicEvent } from './lib/genres.js';

const BASE = 'https://www.kudyznudy.cz';
const CALENDARS = [
  { key: 'festival', path: '/kalendar-akci/festivaly' },
  { key: 'music', path: '/kalendar-akci/hudebni-a-divadelni-akce' },
];
const gate = rateLimiter(Number(process.env.KZN_DELAY_MS ?? 1000));
const maxPages = Number(arg('max-pages', Infinity));
const get = (url, namespace, key, maxAgeDays) => cachedFetch(url, { namespace, key, maxAgeDays, gate });

function parseListing(html) {
  const $ = cheerio.load(html);
  const items = [];
  $('[itemtype="http://schema.org/Event"]').each((_, el) => {
    const $el = $(el);
    const href = $el.find('h3 a').attr('href') || $el.find('a[href^="/akce/"]').attr('href');
    if (!href?.startsWith('/akce/')) return;
    items.push({
      slug: href.slice('/akce/'.length).split(/[?#]/)[0],
      name: normalizeSpace($el.find('h3 [itemprop="name"]').text()) || normalizeSpace($el.find('h3').text()),
      start: $el.find('meta[itemprop="startDate"]').attr('content') || null,
      end: $el.find('meta[itemprop="endDate"]').attr('content') || null,
      description: normalizeSpace($el.find('meta[itemprop="description"]').attr('content')),
      place: normalizeSpace($el.find('[itemprop="location"] [itemprop="name"]').text()) || null,
      image: $el.find('img').attr('src') || null,
    });
  });
  const pages = Math.max(1, ...[...html.matchAll(/stranka=(\d+)/g)].map((m) => Number(m[1])));
  return { items, pages };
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
  const contact = {};
  $('.kzn-info-block .fixed-contact tr').each((_, tr) => {
    const k = normalizeSpace($(tr).find('th').text()).replace(/:$/, '').toLowerCase();
    const a = $(tr).find('td a').first();
    const v = a.attr('href') || normalizeSpace($(tr).find('td').text());
    if (k && v) contact[k] = v.replace(/^mailto:/, '').replace(/^tel:/, '');
  });
  const org = ld?.organizer || {};
  const addr = ld?.location?.address || {};
  const web = contact.web || contact['www'] || contact['webové stránky'] || org.url || null;
  return {
    start: ld?.startDate?.slice(0, 10) || null,
    end: ld?.endDate?.slice(0, 10) || null,
    venue: normalizeSpace(ld?.location?.name) || null,
    street: normalizeSpace(addr.streetAddress) || null,
    postalCode: normalizeSpace(addr.postalCode) || null,
    town: normalizeSpace(addr.addressLocality) || null,
    region: normalizeSpace(addr.addressRegion) || null,
    organizer: {
      name: normalizeSpace(org.name) || null,
      email: org.email || contact['e-mail'] || null,
      phone: org.telephone || contact.telefon || null,
      web: web && /^https?:/.test(web) ? web : null,
      facebook: contact.facebook || null,
    },
    tags: normalizeSpace($('.trendy-topics').first().text()) || null,
    description: normalizeSpace(ld?.description || '').slice(0, 400),
  };
}

async function main() {
  const bySlug = new Map();
  for (const cal of CALENDARS) {
    let pages = 1;
    for (let p = 1; p <= Math.min(pages, maxPages); p++) {
      const url = `${BASE}${cal.path}${p > 1 ? `?stranka=${p}` : ''}`;
      const { body } = await get(url, 'kzn-list', `${cal.key}-p${p}`, 0.5);
      const page = parseListing(body);
      pages = page.pages;
      for (const it of page.items) {
        const prev = bySlug.get(it.slug);
        // The festival calendar wins: an event listed there is a festival.
        bySlug.set(it.slug, { ...it, category: prev?.category === 'festival' ? 'festival' : cal.key });
      }
      if (p % 10 === 0 || p === pages) console.log(`  ${cal.path}: page ${p}/${pages} (${bySlug.size} events so far)`);
    }
  }

  const all = [...bySlug.values()];
  const keep = all.filter((e) => isMusicEvent(e.name, e.description));
  console.log(`Kudy z nudy: ${all.length} events listed, ${keep.length} look like music → reading event pages`);

  const events = [];
  let n = 0;
  for (const e of keep) {
    try {
      const { body } = await get(`${BASE}/akce/${encodeURIComponent(e.slug)}`, 'kzn-event', e.slug, 14);
      const d = parseEvent(body);
      if (!isMusicEvent(e.name, `${e.description} ${d.description}`, d.tags || '')) continue;
      events.push({
        id: e.slug,
        url: `${BASE}/akce/${e.slug}`,
        name: e.name,
        category: e.category,
        start: d.start || e.start,
        end: d.end || e.end,
        venue: d.venue || e.place,
        street: d.street,
        postalCode: d.postalCode,
        town: d.town || (e.place || '').split(',').pop()?.trim() || null,
        region: d.region,
        organizer: d.organizer,
        tags: d.tags,
        genres: genresFromText(e.name, e.description, d.tags),
        description: d.description || e.description,
        image: e.image,
      });
    } catch (err) {
      console.warn(`  ! ${e.slug}: ${err.message}`);
    }
    if (++n % 50 === 0) console.log(`  ${n}/${keep.length} event pages`);
  }

  await writeJson(path.join(DATA_DIR, 'kzn-events.json'), { fetchedAt: new Date().toISOString(), events });
  const withEmail = events.filter((e) => e.organizer.email).length;
  console.log(
    `Saved ${events.length} events → data/kzn-events.json (${events.filter((e) => e.category === 'festival').length} festivals, ${withEmail} with organiser email)`,
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
