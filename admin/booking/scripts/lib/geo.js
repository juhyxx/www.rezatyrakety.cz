// Validation for Nominatim results. A free-text search restricted to Czechia
// happily returns *something* for any word: "Nitra" matched an information board
// called "Brána do nitra země", "Vienna" a Prague hotel. So a town hit is only
// usable if it is a populated place, its name matches, and it lies in Czechia.
import { fold } from './match.js';

export const PLACE_TYPES = new Set([
  'city', 'town', 'village', 'hamlet', 'municipality', 'suburb', 'quarter', 'neighbourhood',
  'borough', 'city_district', 'township', 'isolated_dwelling', 'locality', 'cadastral_community',
]);

const words = (s) => ` ${fold(s).replace(/[^a-z0-9]+/g, ' ').trim()} `;

/** "Brno-Bosonohy" ~ "Bosonohy", "Koloděje" ~ "Koloděje nad Lužnicí", but "Skalice" ≁ "Skalica". */
export function namesMatch(a, b) {
  const x = words(a);
  const y = words(b);
  return x.trim() !== '' && y.trim() !== '' && (x.includes(y) || y.includes(x));
}

export const hitName = (hit) => hit.name || (hit.label || '').split(',')[0];

export function isPlaceHit(hit, name) {
  return !!hit && PLACE_TYPES.has(hit.type) && namesMatch(hitName(hit), name);
}

/**
 * Returns the cached town hit if it can be trusted as a Czech settlement, else null.
 * v2 entries were validated (and their country checked) when fetched; older entries
 * were searched in Czechia only, so they are re-validated by type and name here.
 */
export function usableTownHit(hit, town) {
  if (!hit || hit.none) return null;
  if (hit.v === 2) return hit.cc === 'cz' ? hit : null;
  return isPlaceHit(hit, town) ? hit : null;
}

/** Simpler queries for names Nominatim doesn't know verbatim. */
export function townVariants(town) {
  const t = town
    .replace(/\s*\((cz|sk|pl|de|at|hu)\)\s*$/i, '') // "Wodzisław Śląski (PL)"
    .replace(/\s+-\s+.*$/, '') // "Bratislava - DEVÍN"
    .trim();
  const out = [{ q: t, name: t }];
  const roman = /^(.+?)\s+[IVXLC]+-(.+)$/.exec(t); // "Liberec XII-Staré Pavlovice"
  if (roman) out.push({ q: `${roman[2]}, ${roman[1]}`, name: roman[2] }, { q: roman[1], name: roman[1] });
  const near = /^(.+?)\s+u\s+\S.*$/.exec(t); // "Lužerady u Loun"
  if (near) out.push({ q: near[1], name: near[1] });
  return out;
}

/**
 * Hand-checked corrections for towns the geocoder resolves to the wrong namesake.
 * Key = geocode-cache key; applied on every build, so they survive a deleted cache.
 */
export const GEOCODE_FIXES = {
  // Rybářská bašta (MilešofFest, Legalizace…) is in Milešov near Velemín, not the one near Příbram.
  'town:Milešov': {
    lat: 50.5394374,
    lng: 13.93755,
    label: 'Milešov, Velemín, okres Litoměřice, Ústecký kraj, 411 32, Česko',
    type: 'village',
    name: 'Milešov',
    cc: 'cz',
    v: 2,
  },
};
