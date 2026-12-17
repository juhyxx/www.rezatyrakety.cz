// Map free text (event names, descriptions, tags) onto bandzone's genre groups,
// so events from other sources work with the same genre filter.
import { fold } from './match.js';

const RULES = [
  ['Metal / HC', /metal|hardcore|\bhc\b|grind|thrash|doom|death ?fest|deathcore|metalcore/],
  ['Pop / Rock / Punk', /rock|punk|\bpop\b|indie|alternativ|grunge|\bska\b|big ?beat|rockabill|garage|kytarov/],
  ['World music / Ethno / Folk', /folk|country|bluegrass|trampsk|lidov|cimbal|world ?music|ethno|dechov|irsk|keltsk|celtic|folklor|pisnickar|bal?kan/],
  ['Jazz / Blues / Klasika', /jazz|blues|swing|klasick|vazn[aeiy] hudb|varhan|orchestr|komorn|filharmon|symfon|operni|pevecky sbor|boogie/],
  ['Elektronika', /elektro|electro|\bdj\b|\bdjs\b|techno|\bhouse\b|drum ?(and|&|n) ?bass|\bdnb\b|trance|psytrance/],
  ['Hip Hop / R&B', /hip ?hop|\brap\b|\br ?& ?b\b|\brnb\b|\bsoul\b|funk/],
];

const MUSIC = /hudb|hudeb|koncert|kapel|kapl|music|muzik|festival|\bfest\b|fest\b|open ?air|zpev|pisn|rock|punk|metal|jazz|blues|folk|country|swing|rap\b|\bdj\b|elektro|techno|cimbal|dechov|orchestr|sbor|band\b|bigband|unplugged|acoustic|akustick|tour\b|turne/;
// Things that are festivals in name only, or not something a band plays at.
const NOT_FOR_BANDS = /film|foto|theat|divadeln|soucasneho umeni|vytvarn|tanecni|cestovatel|krasy|zdravi|cokolad|knih|literar|fotograf|divadeln[iy] (festival|prehlidk)|loutk|pohadk|muzikal|cinohr|balet|tanecni (soutez|kurz)|veletrh|vystav|cosplay|anime|gaming|dyn|cukrar|gastro|burger|street ?food|lazen|sport|beh\b|zavod/;

export function genresFromText(...texts) {
  const t = fold(texts.filter(Boolean).join(' '));
  return RULES.filter(([, re]) => re.test(t)).map(([name]) => name);
}

/** Is this an event a band could play at? (music, not film/food/theatre fairs) */
export function isMusicEvent(name, description = '', tags = '') {
  const t = fold(`${name} ${description} ${tags}`);
  const n = fold(name);
  if (NOT_FOR_BANDS.test(n)) return false;
  return MUSIC.test(t);
}
