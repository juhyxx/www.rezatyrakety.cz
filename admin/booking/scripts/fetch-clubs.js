#!/usr/bin/env node
// Step 1: crawl the paginated club directory at https://bandzone.cz/kluby.html
// Output: data/clubs-list.json
import path from 'node:path';
import * as cheerio from 'cheerio';
import { cachedFetch, writeJson, arg, DATA_DIR } from './lib/http.js';
import { normalizeSpace, isCzRegion } from './lib/util.js';

const BASE = 'https://bandzone.cz/kluby.html';
const maxAgeDays = Number(arg('max-age', 7));
const refresh = !!arg('refresh', false);

function parseListPage(html) {
  const $ = cheerio.load(html);
  const clubs = [];
  $('.profileLink.club').each((_, el) => {
    const $el = $(el);
    const href = $el.find('a[href^="/klub/"]').attr('href') || '';
    const slug = href.replace(/^\/klub\//, '').split(/[?#/]/)[0];
    if (!slug) return;
    // "Pardubice, kraj Pardubický"
    const cityLine = normalizeSpace($el.find('.city').text());
    // Prague clubs only say "Praha"; Slovak ones end with ", Slovensko".
    const m = /^(.*?)(?:,\s*kraj\s+(.+))?$/.exec(cityLine);
    let city = m?.[1] || null;
    let region = m?.[2] || null;
    if (!region && city && /^Praha\b/.test(city)) region = 'Praha';
    let country = null;
    if (/Slovensko/.test(cityLine)) country = 'SK';
    else if (/Polsko/.test(cityLine)) country = 'PL';
    else if (isCzRegion(region)) country = 'CZ';
    if (country === 'SK') city = city?.split(',')[0] ?? city;
    if (region) region = region.replace(/,\s*Slovensko$/, '');
    const img = $el.find('img').attr('src') || '';
    clubs.push({
      slug,
      name: normalizeSpace($el.find('h4.title').text()) || normalizeSpace($el.find('a').attr('title')),
      city,
      region,
      country,
      image: img && !img.includes('/img/default/') ? img : null,
    });
  });
  const $p = $('.paginator');
  return {
    clubs,
    pages: Number($p.attr('data-paginator-pages')) || 1,
    items: Number($p.attr('data-paginator-items')) || null,
  };
}

async function main() {
  const first = parseListPage((await cachedFetch(BASE, { namespace: 'club-list', key: 'p1', maxAgeDays, refresh })).body);
  console.log(`Club directory: ${first.items ?? '?'} clubs on ${first.pages} pages`);

  const bySlug = new Map(first.clubs.map((c) => [c.slug, c]));
  for (let p = 2; p <= first.pages; p++) {
    const { body, cached } = await cachedFetch(`${BASE}?p=${p}`, { namespace: 'club-list', key: `p${p}`, maxAgeDays, refresh });
    const page = parseListPage(body);
    for (const c of page.clubs) bySlug.set(c.slug, c);
    if (!cached || p % 20 === 0) process.stdout.write(`  page ${p}/${first.pages} (${bySlug.size} clubs)\n`);
  }

  const clubs = [...bySlug.values()];
  const cz = clubs.filter((c) => c.country === 'CZ').length;
  await writeJson(path.join(DATA_DIR, 'clubs-list.json'), { fetchedAt: new Date().toISOString(), clubs });
  console.log(`Saved ${clubs.length} clubs (${cz} in Czech regions) → data/clubs-list.json`);
  if (first.items && clubs.length < first.items * 0.95) {
    console.warn(`! Expected about ${first.items} clubs but parsed ${clubs.length}. The page layout may have changed.`);
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
