// Festival detection. On bandzone every band posts its own entry for the festival
// it plays, so one festival shows up as several near-identical gigs: same town,
// overlapping dates, similar name ("Brutal Assault 2026", "BRUTAL ASSAULT"...).
// We cluster those, merge their line-ups, and call a cluster a festival when its
// name says so or it is clearly bigger than a club night.
import { fold } from './match.js';

// Same town key as lib/sources.js (kept local to avoid a circular import).
const CITY_RE = /^(Praha|Plzeň|Brno|Ostrava|Liberec|Olomouc|Pardubice|Hradec Králové|České Budějovice|Ústí nad Labem)(?=$|[\s,-]+(\d|[IVXL]+\b|[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]))/;
const townKey = (city) => {
  const t = (city || '').replace(/\s+/g, ' ').trim();
  return fold(CITY_RE.exec(t)?.[1] || t);
};

const FEST_NAME = /fest|open ?-?air|slavnost|majales|\bdny\b|\bpout\b|jarmark|\bletni scena\b|woodstock/;
// Festivals we watch for booking (named by hand): always a festival, even when it shows up
// as a single bandzone entry with a short line-up. Folded names, no diacritics.
const WATCHED = /bahnhoffest|rozmarne leto|orlicky woodstock|webrovkafest|kvet\W?i?\W?nov\w* festival\w* svobody|setkani svobodnych lidi|chuman ?fest|undergroundove kvileni|maguv maj/;
export const isWatchedFest = (name) => WATCHED.test(fold(name));
const STOP = new Set(['the', 'a', 'and', 'na', 'v', 've', 'u', 'w', 'z', 'ze', 'do', 'of', 'koncert', 'akce', 'live', 'tour', 'turne']);

// Words shared by countless festival names; matching on them merged unrelated events
// ("Festival 4+4 dny" with "Dny Bohuslava Martinů – hudební festival").
const GENERIC = new Set([
  'festival', 'festivalu', 'fest', 'dny', 'den', 'open', 'air', 'openair', 'hudebni', 'mezinarodni', 'praze', 'praha',
  'letni', 'zimni', 'jarni', 'podzimni', 'slavnosti', 'music', 'party', 'night', 'noc', 'rocnik', 'mesta', 'obce',
]);

function nameTokens(name) {
  const all = fold(name)
    .replace(/\b(19|20)\d\d\b/g, ' ') // year
    .replace(/\b\d+\s*\.?\s*rocnik\b|\brocnik\s*\d+\b|\bvol\.?\s*\d+\b/g, ' ') // edition
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !/^\d+$/.test(w) && !STOP.has(w));
  const distinctive = all.filter((w) => !GENERIC.has(w));
  // A name made only of generic words ("Open Air") still needs something to compare.
  return new Set(distinctive.length ? distinctive : all);
}

// Czech inflects names ("Festival" / "na Festivalu"), so long tokens match by prefix.
// "Mlokfest" and "Mlok Fest" are one festival ("fest" on its own is generic and dropped).
const GENRE_WORD = new Set(['rock', 'punk', 'metal', 'jazz', 'folk', 'blues', 'country', 'beer', 'pivo']);
const isGlued = (x, y) => y.length >= 4 && (x === `${y}fest` || x === `${y}festival`);
const tokenMatch = (x, y) => x === y || (Math.min(x.length, y.length) >= 5 && (x.startsWith(y) || y.startsWith(x)));

function similar(a, b) {
  if (!a.size || !b.size) return false;
  // A lone "Rockfest" says too little to match every "Rock …"; it needs another word to agree on.
  const short = Math.min(a.size, b.size) === 1;
  const glued = (x, y) => isGlued(x, y) && !(short && GENRE_WORD.has(y));
  let common = 0;
  for (const t of a) for (const u of b) if (tokenMatch(t, u) || glued(t, u) || glued(u, t)) { common++; break; }
  return common / Math.min(a.size, b.size) >= 0.6;
}

// A venue *called* "...fest" (e.g. "Oktoberfest Pub", "Woodstock srub") is not a festival.
export const isFestName = (name) => FEST_NAME.test(fold(name).replace(/okto\w* ?fest\s*(pub|bar|restaurace)|woodstock srub/g, ''));
export { nameTokens, similar };

const endOf = (g) => g.end || g.start;
const dayBefore = (iso) => new Date(Date.parse(iso + 'T00:00:00Z') - 86_400_000).toISOString().slice(0, 10);
const dayAfter = (iso) => new Date(Date.parse(iso + 'T00:00:00Z') + 86_400_000).toISOString().slice(0, 10);

/**
 * @param gigs normalized gigs (from data/gigs.json)
 * @returns clusters classified as festivals: { gigs, name, start, end, bands, multiDay }
 */
export function detectFestivals(gigs) {
  const byTown = new Map();
  for (const g of gigs) {
    if (g.cancelled) continue;
    // Weeks-long "festivals" are seasons or exhibitions, not something a band applies to.
    if (g.end && (Date.parse(g.end) - Date.parse(g.start)) / 86_400_000 > 21) continue;
    const key = townKey(g.venue.city || g.city);
    if (!key) continue;
    if (!byTown.has(key)) byTown.set(key, []);
    byTown.get(key).push(g);
  }

  const festivals = [];
  for (const list of byTown.values()) {
    list.sort((a, b) => a.start.localeCompare(b.start));
    const clusters = [];
    for (const g of list) {
      const tokens = nameTokens(g.name);
      const hit = clusters.find(
        (c) => g.start <= dayAfter(c.end) && endOf(g) >= dayBefore(c.start) && c.tokenSets.some((t) => similar(t, tokens)),
      );
      if (hit) {
        hit.gigs.push(g);
        hit.tokenSets.push(tokens);
        if (endOf(g) > hit.end) hit.end = endOf(g);
      } else {
        clusters.push({ gigs: [g], tokenSets: [tokens], start: g.start, end: endOf(g) });
      }
    }

    for (const c of clusters) {
      const bands = new Map();
      for (const g of c.gigs) for (const b of g.bands) if (!bands.has(fold(b.name))) bands.set(fold(b.name), b);
      const multiDay = c.end > c.start;
      const named = c.gigs.some((g) => isFestName(g.name));
      const n = bands.size;
      // Sources that list festivals explicitly (Kudy z nudy, plzenskahudba.cz) are trusted.
      const listed = c.gigs.some((g) => g.isFestival || isWatchedFest(g.name));
      const isFestival =
        listed || (named && (n >= 3 || c.gigs.length >= 2 || multiDay)) || (multiDay && n >= 5) || (c.gigs.length >= 3 && n >= 6);
      if (!isFestival) continue;

      // Most common spelling wins; ties go to the entry with the bigger line-up.
      const names = new Map();
      for (const g of c.gigs) names.set(g.name, (names.get(g.name) || 0) + 1 + g.bands.length / 100);
      const name = [...names].sort((a, b) => b[1] - a[1])[0][0];
      festivals.push({ gigs: c.gigs, name, start: c.start, end: c.end, bands: [...bands.values()], multiDay });
    }
  }
  return festivals;
}
