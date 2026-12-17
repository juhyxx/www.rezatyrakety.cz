// Shared helpers for dates, Czech regions and contact extraction.

export const CZ_REGIONS = [
  'Praha',
  'Středočeský',
  'Jihočeský',
  'Plzeňský',
  'Karlovarský',
  'Ústecký',
  'Liberecký',
  'Královéhradecký',
  'Pardubický',
  'Vysočina',
  'Jihomoravský',
  'Olomoucký',
  'Zlínský',
  'Moravskoslezský',
];

// Generous bounding box around Czechia (used only as a sanity check).
export const CZ_BBOX = { minLat: 48.5, maxLat: 51.1, minLng: 12.0, maxLng: 18.9 };

export function inCzBbox(lat, lng) {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= CZ_BBOX.minLat &&
    lat <= CZ_BBOX.maxLat &&
    lng >= CZ_BBOX.minLng &&
    lng <= CZ_BBOX.maxLng
  );
}

export function isCzRegion(region) {
  return !!region && CZ_REGIONS.includes(region);
}

export const isoDate = (d) => d.toISOString().slice(0, 10);

export function addDays(iso, days) {
  const d = new Date(iso + 'T00:00:00Z');
  d.setUTCDate(d.getUTCDate() + days);
  return isoDate(d);
}

export function daysBetween(a, b) {
  return Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86_400_000);
}

export const todayIso = () => {
  // Local calendar date (the scrapers run on the user's machine in CZ).
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "http://bandzone.cz/klub/abcklubpardubice" -> "abcklubpardubice" */
export function clubSlugFromUrl(url) {
  const m = /\/klub\/([^/?#]+)/.exec(url || '');
  return m ? m[1] : null;
}

const EMAIL_RE = /[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi;
// Stops at "…" because event texts often contain truncated links ("https://www.facebook.com…").
const URL_RE = /\bhttps?:\/\/[^\s<>"')…]+/gi;

/** Pull emails and links out of free text (event descriptions etc.). */
export function extractContacts(text) {
  if (!text) return null;
  const emails = [...new Set((text.match(EMAIL_RE) || []).map((e) => e.toLowerCase()))];
  const links = [...new Set((text.match(URL_RE) || []).map((u) => u.replace(/[.,;:!?]+$/, '')))]
    .filter((u) => {
      try {
        return !!new URL(u).hostname.includes('.');
      } catch {
        return false;
      }
    })
    // Skip ticket shops and media links; keep things likely to lead to an organizer.
    .filter((u) => !/youtu\.?be|spotify|bandzone\.cz|bzmedia|goout\.net\/.*\/tickets|ticketportal|ticketmaster|ticketstream|smsticket|instagram\.com\/p\//i.test(u))
    .slice(0, 5);
  if (!emails.length && !links.length) return null;
  return { emails, links };
}

export const normalizeSpace = (s) => (s || '').replace(/\s+/g, ' ').trim();

// Keys into data/geocode-cache.json
export const townQuery = (city) => `town:${city.trim()}`;
export const addressQuery = (addr) => `addr:${addr.trim()}`;
