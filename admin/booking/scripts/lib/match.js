// Match gigs to clubs. Gigs linked to a club profile carry its slug; many others
// only have a hand-typed venue name ("Klub 007 Strahov"), which we match against
// the directory by normalized name within the same town.
import { CZ_REGIONS } from './util.js';

const STOP = new Set([
  'klub', 'club', 'music', 'musicclub', 'hudebni', 'rock', 'bar', 'pub', 'cafe', 'kavarna', 'restaurace',
  'hospoda', 'hostinec', 'pivnice', 'the', 'a', 'and', 'na', 'u', 'v', 've', 'live', 'stage',
  // City names in other languages / cases that venue names often append.
  'prague', 'prag', 'praze', 'brne', 'ostrave', 'plzni',
]);

export const fold = (s) =>
  (s || '')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();

export function townKey(city) {
  // "Praha 3" / "Praha-Žižkov" -> "praha"; "Brno-střed" -> "brno"
  const f = fold(city).split(' ')[0] || '';
  return f;
}

export function venueKey(name, city) {
  const cityWords = new Set(fold(city).split(' '));
  return fold(name)
    .split(' ')
    .filter((w) => w && !STOP.has(w) && !cityWords.has(w))
    .join(' ');
}

/**
 * Build a matcher over directory clubs. Returns (venueName, city) -> slug | null.
 * Only unambiguous matches are returned.
 */
export function createVenueMatcher(clubs) {
  const byTown = new Map();
  for (const c of clubs) {
    const town = townKey(c.city);
    if (!town) continue;
    const key = venueKey(c.name, c.city);
    if (!key) continue;
    if (!byTown.has(town)) byTown.set(town, []);
    byTown.get(town).push({ slug: c.slug, key });
  }
  return (venueName, city) => {
    const town = townKey(city);
    const key = venueKey(venueName, city);
    if (!town || !key || key.length < 3) return null;
    const candidates = byTown.get(town) || [];
    const exact = candidates.filter((c) => c.key === key);
    if (exact.length === 1) return exact[0].slug;
    if (exact.length > 1) return null;
    // Partial match ("007 strahov" vs "007 strahov 6") only when the shorter key
    // has at least two words, so generic names like "centrum" never match.
    const distinctive = (k) => k.length >= 6 && k.includes(' ');
    const contained = candidates.filter((c) => {
      const [short, long] = c.key.length <= key.length ? [c.key, key] : [key, c.key];
      return distinctive(short) && ` ${long} `.includes(` ${short} `);
    });
    return contained.length === 1 ? contained[0].slug : null;
  };
}

export { CZ_REGIONS };
