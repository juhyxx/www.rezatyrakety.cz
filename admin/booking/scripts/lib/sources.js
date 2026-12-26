// One gig list from every source, in the shape fetch-gigs.js writes for bandzone:
//   bandzone gig API         data/gigs.json
//   Kudy z nudy              data/kzn-events.json   (festivals + music events, organiser contacts)
//   plzenskahudba.cz         data/ph.json           (Plzeň-region concerts + festivals)
//   kdykam.com               data/kdykam.json       (festivals nationwide, small punk/rock/metal ones too)
//   reference bands' tours   data/refbands.json     (e.g. Už jsme doma)
// External events have no bandzone club profile; build.js matches them to clubs by
// venue name, groups the rest per town, and runs festival detection across all of them.
import path from 'node:path';
import { readJson, DATA_DIR } from './http.js';
import { fold } from './match.js';
import { genresFromText, isMusicEvent } from './genres.js';
import { isFestName } from './festivals.js';

export const ALT_GENRE = 'Alt / Punk / Underground';
// Matched against bandzone band genres ("punk-rock", "alternative-rock", "crossover"…),
// event names, Kudy z nudy tags and descriptions.
const ALT_RE =
  /punk|alternativ|indie|hardcore|crossover|grunge|noise|post-?(rock|punk|hardcore|metal)|\bska\b|garage|experiment|psychedel|new ?wave|\bemo\b|crust|\boi\b|underground|stoner|art ?rock|avant|lo-?fi|shoegaze|math ?rock|\bdiy\b|squat/;

/** "Praha 10" / "Brno-Bosonohy" / "Liberec XII-Staré Pavlovice" -> the city itself. */
export function canonicalTown(city) {
  const t = (city || '').replace(/\s+/g, ' ').trim();
  const m = /^(Praha|Plzeň|Brno|Ostrava|Liberec|Olomouc|Pardubice|Hradec Králové|České Budějovice|Ústí nad Labem)(?=$|[\s,-]+(\d|[IVXL]+\b|[A-ZÁČĎÉĚÍŇÓŘŠŤÚŮÝŽ]))/.exec(t);
  return m ? m[1] : t;
}
/**
 * Bandzone names several villages just "Dolany" and tells them apart only by cityId.
 * Hand-checked ids whose plain name geocodes to the wrong namesake.
 */
const BZ_TOWN_FIXES = {
  990: 'Dolany u Klatov', // Motosraz Dolany (koupaliště); not Dolany near Kladno
};
function fixBzTown(g) {
  const city = BZ_TOWN_FIXES[g.venue.cityId ?? g.cityId];
  return city ? { ...g, city, venue: { ...g.venue, city } } : g;
}
/** "Sao Paulo (BRA)", "Dresden (D)" */
export const isAbroad = (city) => /\((?!CZ\b)[A-Z]{1,3}\)\s*$/.test(city || '');
export const townKeyOf = (city) => fold(canonicalTown(city));

function extGig(e) {
  const bands = (e.bands || []).filter((b) => b?.name).map((b) => ({ name: b.name, slug: null, genre: b.genre || null }));
  return {
    id: e.id,
    src: e.src,
    name: e.name,
    start: e.start,
    startTime: e.time || null,
    end: e.end && e.end !== e.start ? e.end : null,
    cancelled: false,
    city: canonicalTown(e.town),
    cityId: null,
    venue: { slug: e.venueSlug || null, name: e.venue || null, city: canonicalTown(e.town), cityId: null, web: e.venueWeb || null, address: e.address || null, ...(e.lat ? { lat: e.lat, lng: e.lng } : {}) },
    bands,
    bandsTotal: bands.length,
    genres: e.genres || [],
    contacts: null,
    url: e.url || null,
    org: e.org && Object.values(e.org).some(Boolean) ? e.org : null,
    note: e.note || null,
    isFestival: !!e.isFestival,
    altText: e.altText || '',
  };
}

async function kudyZNudy() {
  const { events = [] } = await readJson(path.join(DATA_DIR, 'kzn-events.json'), {});
  return events
    .filter((e) => e.start && e.town && isMusicEvent(e.name, e.description, e.tags || ''))
    .map((e) =>
      extGig({
        id: `kzn:${e.id}`,
        src: 'kzn',
        name: e.name,
        start: e.start,
        end: e.end,
        town: e.town,
        venue: e.venue,
        address: [e.street, [e.postalCode, e.town].filter(Boolean).join(' ')].filter(Boolean).join(', ') || null,
        url: e.url,
        org: e.organizer,
        note: e.description?.slice(0, 220),
        genres: e.genres,
        isFestival: e.category === 'festival',
        altText: `${e.tags || ''} ${e.description || ''}`,
      }),
    );
}

async function plzenskaHudba(from) {
  const ph = await readJson(path.join(DATA_DIR, 'ph.json'), null);
  if (!ph) return [];
  const venues = new Map(ph.venues.map((v) => [v.id, v]));
  const concerts = ph.concerts
    .filter((c) => c.date && c.town)
    .map((c, i) =>
      extGig({
        id: `ph:c${c.date}:${c.venueId}:${i}`,
        src: 'ph',
        name: c.title || c.bands.map((b) => b.name).join(', ') || 'Koncert',
        start: c.date,
        time: c.time,
        town: c.town,
        venue: c.venue,
        venueWeb: venues.get(c.venueId)?.web || null,
        bands: c.bands,
        url: c.venueId ? `https://plzenskahudba.cz/mista.php?detail=${c.venueId}` : 'https://plzenskahudba.cz/rozpis.php?filter=koncerty',
        note: c.type,
        genres: genresFromText(c.title),
      }),
    );
  const festivals = ph.festivals
    .filter((f) => f.start && (f.end || f.start) >= from && f.town)
    .map((f) =>
      extGig({
        id: `ph:f${f.id}`,
        src: 'ph',
        name: f.name,
        start: f.start,
        end: f.end,
        town: f.town,
        venue: f.venue,
        venueWeb: venues.get(f.venueId)?.web || null,
        bands: f.bands || [],
        url: `https://plzenskahudba.cz/rozpis.php?detail=${f.id}`,
        genres: genresFromText(f.name),
        isFestival: true,
      }),
    );
  return [...concerts, ...festivals];
}

async function kdykam() {
  const { events = [] } = await readJson(path.join(DATA_DIR, 'kdykam.json'), {});
  return events.map((e) =>
    extGig({
      id: `kdy:${e.id}`,
      src: 'kdy',
      name: e.name,
      start: e.start,
      end: e.end,
      town: e.town,
      venue: e.venue,
      address: [e.street, e.postalCode && !(e.street || '').includes(e.postalCode) ? `${e.postalCode} ${e.town}` : null]
        .filter(Boolean)
        .join(', ') || null,
      bands: e.bands,
      url: e.url,
      note: e.description?.slice(0, 220),
      genres: e.genres,
      isFestival: true,
      altText: `${e.tags || ''} ${e.description || ''}`,
    }),
  );
}

async function referenceBands(from) {
  const { bands = [] } = await readJson(path.join(DATA_DIR, 'refbands.json'), {});
  const out = [];
  for (const band of bands) {
    // A band can reach back further than the gig window (small bands play rarely).
    const since = band.since && band.since < from ? band.since : from;
    for (const c of band.concerts) {
      if (!c.date || c.date < since || !c.town || isAbroad(c.town)) continue;
      const venue = c.venue !== undefined ? c.venue : (c.place || '').split(/,| \+ /)[0].trim() || null;
      out.push(
        extGig({
          id: `ref:${band.id}:${c.date}:${fold(c.place).slice(0, 30)}`,
          src: 'ref',
          // Event name = the place/event itself, so festival matching isn't thrown off by the band name.
          name: c.title || c.place || `${band.name} in ${c.town}`,
          start: c.date,
          end: c.end,
          time: c.time,
          town: c.town,
          venue,
          venueSlug: c.venueSlug,
          lat: c.lat,
          lng: c.lng,
          bands: [{ name: band.name, genre: band.genre }],
          url: c.link || band.url,
          note: `from ${band.name}'s tour list`,
          genres: band.genres || [],
          isFestival: isFestName(c.title || c.place || ''),
          altText: band.genre,
        }),
      );
    }
  }
  return out;
}

/** Every gig from every source, tagged with the Alt / Punk / Underground group where it fits. */
export async function loadAllGigs() {
  const bz = await readJson(path.join(DATA_DIR, 'gigs.json'));
  const from = bz.from;
  const external = [...(await kudyZNudy()), ...(await plzenskaHudba(from)), ...(await kdykam()), ...(await referenceBands(from))];

  // Other sources list band names without genres; bandzone knows the genre of
  // thousands of bands ("Znouzectnost" -> "punk-rock"), so borrow it.
  const bandGenre = new Map();
  for (const g of bz.gigs) for (const b of g.bands) if (b.genre) bandGenre.set(fold(b.name), b.genre);
  for (const g of external) {
    for (const b of g.bands) b.genre ||= bandGenre.get(fold(b.name)) || null;
    const fromBands = genresFromText(...g.bands.map((b) => b.genre));
    g.genres = [...new Set([...g.genres, ...fromBands])];
  }

  const all = [...bz.gigs.map((g) => ({ ...fixBzTown(g), src: 'bz' })), ...external];
  for (const g of all) {
    const text = fold([g.name, g.altText, ...g.bands.map((b) => b.genre || '')].join(' '));
    if (ALT_RE.test(text) && !g.genres.includes(ALT_GENRE)) g.genres = [ALT_GENRE, ...g.genres];
    delete g.altText;
  }
  const to = all.reduce((m, g) => ((g.end || g.start) > m ? g.end || g.start : m), bz.to);
  return { gigs: all, asOf: bz.asOf, from, to };
}
