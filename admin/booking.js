/* Rezatý Rakety — administrace: booking.
 *
 * Mapa klubů, festivalů a dalších míst, kde se letos hrálo (data ze scraperů v admin/booking/,
 * nahraná přes `npm run push`), náš seznam k oslovení s historií kontaktů, e-maily podle
 * šablony a propojení s našimi kluby a koncerty.
 *
 * Načítá ho admin.js až při otevření #/booking nebo #/messaging. Používá jeho globální funkce
 * api(), toast(), modal, field(), openClub(), openConcert(), loadClubs(), invalidate().
 * Vše je uvnitř IIFE: admin.js má na nejvyšší úrovni vlastní const $, esc…
 */
/* global L, api, toast, modal, field, openClub, openConcert, loadClubs, invalidate */
'use strict';

(() => {
    const TIER_RANK = { idle: 0, old: 1, soon: 2, warm: 3, hot: 4 };
    const LIST_LIMIT = 250;
    const FOLLOW_UP_DAYS = 14;

    // ---------- drobnosti ----------
    const $ = (sel, root = document) => root.querySelector(sel);
    const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];
    const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
    const fold = (s) => (s || '').normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
    /** Česká množná čísla: pl(3, 'klub', 'kluby', 'klubů') → "3 kluby" */
    const pl = (n, one, few, many) => `${n} ${n === 1 ? one : n >= 2 && n <= 4 ? few : many}`;
    const W = {
        club: ['klub', 'kluby', 'klubů'],
        fest: ['festival', 'festivaly', 'festivalů'],
        town: ['město', 'města', 'měst'],
        place: ['místo', 'místa', 'míst'],
        gig: ['akce', 'akce', 'akcí'],
        band: ['kapela', 'kapely', 'kapel'],
        venue: ['podnik', 'podniky', 'podniků'],
        contact: ['kontakt', 'kontakty', 'kontaktů'],
        email: ['e-mail', 'e-maily', 'e-mailů'],
        day: ['den', 'dny', 'dní'],
    };
    const n_ = (n, w) => pl(n, ...W[w]);

    const prefs = {
        get(fallback) {
            try {
                return { ...fallback, ...JSON.parse(localStorage.getItem('rr.booking.prefs') || '{}') };
            } catch {
                return fallback;
            }
        },
        set(v) {
            try {
                localStorage.setItem('rr.booking.prefs', JSON.stringify(v));
            } catch {
                /* bez úložiště se jen nepamatuje nastavení */
            }
        },
    };

    const ICONS = {
        mail: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6"/></svg>',
        mailOff: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="5" width="18" height="14" rx="2"/><path d="m3 7 9 6 9-6M3 22 21 2"/></svg>',
        fb: '<svg class="bk-fb-ico" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="11" fill="#1877f2"/><path d="M13.2 23v-8.3h2.8l.5-3.3h-3.3V9.300c0-1 .5-1.800 1.900-1.800h1.500V4.700c-.3 0-1.200-.2-2.300-.2-2.700 0-4.300 1.600-4.300 4.400v2.500H7.100v3.3H10V23z" fill="#fff"/></svg>',
        phone: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M22 16.9v3a2 2 0 0 1-2.2 2 19.8 19.8 0 0 1-8.6-3.1 19.5 19.5 0 0 1-6-6A19.8 19.8 0 0 1 2.1 4.2 2 2 0 0 1 4.1 2h3a2 2 0 0 1 2 1.7c.1.9.4 1.8.7 2.7a2 2 0 0 1-.5 2.1L8 9.8a16 16 0 0 0 6 6l1.3-1.3a2 2 0 0 1 2.1-.4c.9.3 1.8.6 2.7.7a2 2 0 0 1 1.7 2z"/></svg>',
        web: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="10"/><path d="M2 12h20M12 2a15 15 0 0 1 0 20M12 2a15 15 0 0 0 0 20"/></svg>',
    };
    // Festival = vlaječka (stan vypadal jako vrcholy hor v podkladové mapě).
    const FLAG_SVG = (fill, edge) =>
        `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5.5 2.5v19" stroke="${edge}" stroke-width="4.2" stroke-linecap="round"/><path d="M5.5 2.5v19" stroke="${fill}" stroke-width="2.2" stroke-linecap="round"/><path d="M6.5 3h14l-4 5 4 5h-14z" fill="${fill}" stroke="${edge}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;

    // ---------- vzdálenost z Plzně ----------
    const HOME = { name: 'Plzeň', from: 'z Plzně', lat: 49.7475, lng: 13.3776 }; // náměstí Republiky
    function kmFromHome(lat, lng) {
        const rad = Math.PI / 180;
        const dLat = (lat - HOME.lat) * rad;
        const dLng = (lng - HOME.lng) * rad;
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(HOME.lat * rad) * Math.cos(lat * rad) * Math.sin(dLng / 2) ** 2;
        return 6371 * 2 * Math.asin(Math.sqrt(a));
    }
    const kmText = (km) => (km < 1 ? '<1 km' : `${Math.round(km)} km`);
    const routeLinks = (it) => `
        <a href="https://mapy.com/fnc/v1/route?mapset=basic&start=${HOME.lng},${HOME.lat}&end=${it.lng},${it.lat}&routeType=car_fast" target="_blank" rel="noopener">Trasa ${HOME.from} (Mapy.cz)</a>
        <a href="https://www.google.com/maps/dir/?api=1&origin=${HOME.lat},${HOME.lng}&destination=${it.lat},${it.lng}&travelmode=driving" target="_blank" rel="noopener">Trasa v Google Maps</a>`;
    const kmPill = (it) => {
        const min = driveMin(it.lat, it.lng);
        const drive = min == null ? '' : ` · ≈ ${durText(min)} autem`;
        return `<span class="bk-pill" title="Vzdušnou čarou${drive ? '; čas autem odhadnutý z mřížky OSRM (spíš s rezervou)' : ''}. Přesnou cestu ukážou odkazy na trasu.">${kmText(it._km)} ${HOME.from}${drive}</span>`;
    };

    // ---------- dojezd autem z Plzně (booking-drive.json, viz admin/booking/scripts/fetch-drivetimes.js) ----------
    let DRIVE = null;
    const DRIVE_BANDS = [
        [60, 'do 1 h', 0],
        [120, '1–2 h', 0.14],
        [180, '2–3 h', 0.27],
        [240, '3–4 h', 0.4],
        [Infinity, 'přes 4 h', 0.55],
    ];
    const durText = (min) => (min < 60 ? `${min} min` : `${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ''}`);
    async function loadDrive() {
        if (DRIVE) return DRIVE;
        try {
            const res = await fetch('booking-drive.json');
            if (res.ok) DRIVE = await res.json();
        } catch {
            /* vrstva prostě nebude */
        }
        return DRIVE;
    }
    /** Minuty autem z Plzně: bilineárně z mřížky, prázdné body (bez silnice) se přeskočí. */
    function driveMin(lat, lng) {
        const d = DRIVE;
        if (!d || lat == null || lng == null) return null;
        const y = (d.bbox.n - lat) / d.step.lat;
        const x = (lng - d.bbox.w) / d.step.lng;
        if (y < 0 || x < 0 || y > d.rows - 1 || x > d.cols - 1) return null;
        const r0 = Math.floor(y), c0 = Math.floor(x);
        let sum = 0, wsum = 0;
        for (const [r, c, w] of [[r0, c0, (1 - (y - r0)) * (1 - (x - c0))], [r0, c0 + 1, (1 - (y - r0)) * (x - c0)], [r0 + 1, c0, (y - r0) * (1 - (x - c0))], [r0 + 1, c0 + 1, (y - r0) * (x - c0)]]) {
            const v = r < d.rows && c < d.cols ? d.minutes[r * d.cols + c] : null;
            if (v != null && w > 0) {
                sum += v * w;
                wsum += w;
            }
        }
        return wsum ? Math.round(sum / wsum) : null;
    }
    /** Pásma jako obrázek přes mapu: tmavší = dál, tenká čára na každé celé hodině. */
    function driveOverlay() {
        const d = DRIVE;
        const half = { lat: d.step.lat / 2, lng: d.step.lng / 2 };
        const b = { n: d.bbox.n + half.lat, s: d.bbox.s - half.lat, w: d.bbox.w - half.lng, e: d.bbox.e + half.lng };
        const W = d.cols * 4, H = d.rows * 6;
        // Leaflet roztáhne obrázek lineárně v Mercatoru: řádky obrázku proto počítáme v Mercatoru.
        const merc = (lat) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
        const unmerc = (m) => (360 / Math.PI) * Math.atan(Math.exp(m)) - 90;
        const mN = merc(b.n), mS = merc(b.s);
        const band = new Int8Array(W * H).fill(-1);
        for (let py = 0; py < H; py++) {
            const lat = unmerc(mN - ((py + 0.5) / H) * (mN - mS));
            for (let px = 0; px < W; px++) {
                const m = driveMin(lat, b.w + ((px + 0.5) / W) * (b.e - b.w));
                if (m != null) band[py * W + px] = DRIVE_BANDS.findIndex(([max]) => m <= max);
            }
        }
        const canvas = document.createElement('canvas');
        canvas.width = W;
        canvas.height = H;
        const ctx = canvas.getContext('2d');
        const img = ctx.createImageData(W, H);
        for (let i = 0; i < W * H; i++) {
            const k = band[i];
            if (k < 0) continue;
            const edge = (i % W < W - 1 && band[i + 1] >= 0 && band[i + 1] !== k) || (i + W < W * H && band[i + W] >= 0 && band[i + W] !== k);
            img.data[i * 4 + 0] = 10;
            img.data[i * 4 + 1] = 8;
            img.data[i * 4 + 2] = 7;
            // K okraji spočítané oblasti stín slábne, ať na mapě nezůstane ostrý obdélník.
            const px = i % W, py = (i - px) / W;
            const fade = Math.min(1, Math.min(px, W - 1 - px) / (W * 0.08), Math.min(py, H - 1 - py) / (H * 0.1));
            img.data[i * 4 + 3] = Math.round(255 * fade * (edge ? 0.7 : DRIVE_BANDS[k][2]));
        }
        ctx.putImageData(img, 0, 0);
        return L.imageOverlay(canvas.toDataURL(), [[b.s, b.w], [b.n, b.e]], { interactive: false, className: 'bk-drive' });
    }
    const driveLegendHtml = () =>
        `<b>Autem ${HOME.from}</b>${DRIVE_BANDS.map(([, label], k) => `<span><i class="b${k}"></i>${label}</span>`).join('')}<small>odhad OSRM, spíš s rezervou</small>`;
    let driveLayer = null;
    let driveLegend = null;
    async function drawDrive() {
        if (!map) return;
        if (!state.drive) {
            driveLayer?.remove();
            driveLegend?.remove();
            return;
        }
        if (!(await loadDrive()) || !map || !state.drive) return;
        if (!driveLayer) driveLayer = driveOverlay();
        driveLayer.addTo(map);
        if (!driveLegend) {
            driveLegend = L.control({ position: 'bottomleft' });
            driveLegend.onAdd = () => Object.assign(L.DomUtil.create('div', 'bk-drive-legend'), { innerHTML: driveLegendHtml() });
        }
        driveLegend.addTo(map);
    }

    // ---------- data (všechno relativně k datu stažení dat) ----------
    const DAYS_S = ['ne', 'po', 'út', 'st', 'čt', 'pá', 'so'];
    const MONTHS_S = ['led', 'úno', 'bře', 'dub', 'kvě', 'čvn', 'čvc', 'srp', 'zář', 'říj', 'lis', 'pro'];
    let ASOF = '';
    const toDate = (iso) => new Date(iso + 'T00:00:00');
    const isoOf = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const dayDiff = (a, b) => Math.round((toDate(b) - toDate(a)) / 86_400_000);
    const fmtFull = (iso) => {
        const d = toDate(iso);
        return `${d.getDate()}. ${d.getMonth() + 1}. ${d.getFullYear()}`;
    };
    const fmtShort = (iso, refYear) => {
        const d = toDate(iso);
        return `${DAYS_S[d.getDay()]} ${d.getDate()}. ${d.getMonth() + 1}.${d.getFullYear() !== refYear ? ` ${d.getFullYear()}` : ''}`;
    };
    const niceDate = (iso) => fmtShort(iso, toDate(ASOF).getFullYear());
    function relText(n) {
        if (n === 0) return 'dnes';
        if (n === 1) return 'zítra';
        if (n === -1) return 'včera';
        return n > 0 ? `za ${n} ${n <= 4 ? 'dny' : 'dní'}` : `před ${-n} dny`;
    }
    const relDay = (iso) => relText(dayDiff(ASOF, iso));

    // Data kontaktů jsou skutečná data (dnes), ne relativně ke stažení.
    const todayIso = () => isoOf(new Date());
    const daysAgo = (iso) => dayDiff(iso, todayIso());
    const logDate = (iso) => fmtShort(iso, new Date().getFullYear());
    const agoText = (iso) => relText(-daysAgo(iso));

    // ---------- stav ----------
    // outreach: '' = vše, 'none' = nezpracované, nebo jeden stav ('todo', 'contacted', …)
    const DEFAULTS = { genres: [], contact: false, inactive: true, drive: false, outreach: '', tab: 'clubs' };
    const state = { ...prefs.get(DEFAULTS), q: '' };
    const savePrefs = () => {
        const { q, ...p } = state;
        prefs.set(p);
    };

    let DATA = null; // { meta, clubs, festivals, towns, import }
    let INDEX = null; // { club: Map(id → club), festival: …, town: … }
    let OUT = {}; // "druh:id" → záznam (stav, historie, e-mailové výjimky)
    let LINKS = {}; // "druh:id" → clubs.id
    let TEMPLATE = { subject: '', body: '', fb: '' };
    let TOKEN_SET = false;
    let EMAILS = {}; // "druh:id" → { email, at, by }: ručně opravené e-maily
    let NO_MATCH = new Set(); // naše kluby (clubs.id) bez protějšku ve scrapovaných datech
    let loading = null;

    let root = null;
    let map = null;
    let markerLayer = null;
    let selectionRing = null;
    let selected = null; // { kind, item }
    let currentRows = [];
    let listScroll = 0;
    let offerToast = null;
    let ctxMenu = null; // kontextové menu (pravé tlačítko) nad bodem na mapě nebo řádkem seznamu

    // ---------- aktivita ----------
    function genreOk(g) {
        if (!state.genres.length) return true;
        return !!g.g && g.g.some((i) => state.genres.includes(DATA.genres[i]));
    }
    const windowStart = () => DATA.from;
    const windowLabel = () => `od ${fmtFull(DATA.from)}`;

    function activity(gigs) {
        const from = windowStart();
        let past = 0;
        let upcoming = 0;
        let last = null;
        let next = null;
        for (const g of gigs || []) {
            if (g.x || !genreOk(g)) continue;
            if (g.d < ASOF) {
                if (g.d >= from) past++;
                if (!last || g.d > last) last = g.d;
            } else {
                upcoming++;
                if (!next || g.d < next) next = g.d;
            }
        }
        // Nedávné akce mají přednost před budoucími, ty před staršími.
        let tier = 'idle';
        const since = last ? dayDiff(last, ASOF) : Infinity;
        if (past && since <= 30) tier = 'hot';
        else if (past && since <= 90) tier = 'warm';
        else if (upcoming) tier = 'soon';
        else if (past) tier = 'old';
        return { past, upcoming, last, next, tier, score: past + upcoming };
    }
    const townGigs = (t) => t.venues.flatMap((v) => v.gigs);

    // Festival je jedna akce: barva podle toho, kdy je (byl), ne podle počtu akcí.
    function festActivity(f) {
        const end = f.end || f.start;
        const genreMatch = !state.genres.length || f.gigs.some(genreOk);
        const upcoming = end >= ASOF;
        const inWindow = !upcoming && end >= windowStart();
        let tier = 'idle';
        if (genreMatch) {
            if (f.start <= ASOF && upcoming) tier = 'hot';
            else if (upcoming) tier = 'soon';
            else if (inWindow) {
                const since = dayDiff(end, ASOF);
                tier = since <= 30 ? 'hot' : since <= 90 ? 'warm' : 'old';
            }
        }
        return { tier, upcoming, past: inWindow ? 1 : 0, score: f.bands.length, last: upcoming ? null : end, next: upcoming ? f.start : null };
    }

    function recompute() {
        for (const c of DATA.clubs) c._a = activity(c.gigs);
        for (const t of DATA.towns) t._a = activity(townGigs(t));
        for (const f of DATA.festivals) f._a = festActivity(f);
    }

    // ---------- oslovování: koho oslovit, kdy a jak jsme to udělali ----------
    const STAGES = [
        ['todo', 'Oslovit'],
        ['contacted', 'Osloveno'],
        ['booked', 'Domluveno'],
        ['declined', 'Teď ne'],
    ];
    const STAGE_LABEL = Object.fromEntries(STAGES);
    const STAGE_ORDER = Object.fromEntries(STAGES.map(([s], i) => [s, i]));
    const OUTREACH_FILTERS = [['', 'Jakýkoli stav oslovení'], ['none', 'Nezpracované'], ...STAGES];
    const OUTREACH_FILTER_LABEL = Object.fromEntries(OUTREACH_FILTERS);
    const STATUSES = ['todo', 'contacted', 'booked', 'declined'];
    const METHODS = [
        ['email', 'E-mail'],
        ['phone', 'Telefonát'],
        ['message', 'SMS / WhatsApp'],
        ['facebook', 'Facebook / Messenger'],
        ['instagram', 'Instagram'],
        ['form', 'Webový formulář'],
        ['person', 'Osobně'],
        ['other', 'Jinak'],
    ];
    const METHOD_LABEL = { ...Object.fromEntries(METHODS), reply: 'Odpověděli' };

    const keyOf = (kind, item) => `${kind}:${item.id}`;
    const splitKey = (key) => {
        const i = key.indexOf(':'); // id může samo obsahovat ':'
        return [key.slice(0, i), key.slice(i + 1)];
    };
    const recOf = (kind, item) => OUT[keyOf(kind, item)];
    const isMarked = (kind, item) => !!recOf(kind, item);

    function outreachOk(kind, item, f = state.outreach) {
        if (!f) return true;
        const stage = stageOf(recOf(kind, item));
        if (f === 'none') return !stage;
        return stage === f;
    }

    /** Kdy jsme naposledy psali/volali my (jejich odpovědi se nepočítají). */
    function lastReach(rec) {
        let last = null;
        for (const e of rec?.log || []) if (e.how !== 'reply' && (!last || e.d > last.d)) last = e;
        return last;
    }
    const latestLog = (rec) => (rec?.log || []).reduce((m, e) => (e.d > m ? e.d : m), '');

    const stageOf = (rec) => rec?.status || null;
    const tagHtml = (rec) => {
        const st = stageOf(rec);
        return st ? `<span class="bk-tag st-${st}">${esc(STAGE_LABEL[st])}</span>` : '';
    };
    /** „E-mail so 3. 11. (před 5 dny)“ */
    function reachText(rec, { ago = true } = {}) {
        const last = lastReach(rec);
        if (!last) return '';
        return `${METHOD_LABEL[last.how] || 'kontakt'} ${logDate(last.d)}${ago ? ` (${agoText(last.d)})` : ''}`;
    }

    function snapshot(kind, item) {
        if (kind === 'town') return { name: item.city, city: item.city };
        return { name: item.name, city: item.city || '', ...(kind === 'festival' ? { start: item.start } : {}) };
    }

    /** Zavolá API, které vrací { key, record }, a promítne výsledek do OUT. */
    async function recCall(action, body) {
        try {
            const res = await api(action, body);
            if (res.record) OUT[res.key] = res.record;
            else delete OUT[res.key];
            return res;
        } catch (err) {
            toast(err.message, 'error');
            throw err;
        }
    }

    async function setStatus(kind, item, status) {
        const key = keyOf(kind, item);
        const rec = OUT[key];
        if (!status) {
            if (!rec) return;
            if (rec.log?.length && !confirm(`Odebrat ze seznamu a smazat i historii (${n_(rec.log.length, 'contact')})?`)) return;
        }
        await recCall('booking_status', { key, status, ...snapshot(kind, item) });
        refresh({ recalc: false });
        if (status === 'booked' && kind !== 'town') offerConcert(kind, item);
    }

    async function logContact(kind, item, entry) {
        await recCall('booking_log_add', { key: keyOf(kind, item), ...entry, ...snapshot(kind, item) });
        refresh({ recalc: false });
    }

    async function deleteLogEntry(kind, item, id) {
        const entry = recOf(kind, item)?.log?.find((e) => e.id === id);
        if (!entry || !confirm(`Smazat záznam z ${logDate(entry.d)} (${METHOD_LABEL[entry.how] || entry.how})?`)) return;
        await recCall('booking_log_delete', { key: keyOf(kind, item), id });
        refresh({ recalc: false });
    }

    /** Festival, do kterého se při importu sloučil zápis s tímhle id (ids zápisů zůstávají v gigs). */
    const mergedInto = (kind, id) =>
        kind === 'festival' && !INDEX.festival.get(id) ? DATA.festivals.find((f) => f.gigs.some((g) => String(g.id) === id)) : undefined;
    /** Zbylý záznam sloučeného festivalu, který je na seznamu i pod novým id a sám nic neříká: neukazovat dvakrát. */
    function isLeftover(kind, id, rec) {
        if (rec.status !== 'todo' || rec.log?.length || rec.mailTo || rec.mailSkip) return false;
        const f = mergedInto(kind, id);
        return !!f && !!OUT[keyOf('festival', f)];
    }

    /** Po novém importu: festivaly, které dostaly jiné id, se přesunou i s historií. */
    async function relinkOutreach() {
        for (const [key, rec] of Object.entries(OUT)) {
            const [kind, id] = splitKey(key);
            if (kind !== 'festival' || INDEX.festival.get(id) || !rec.name) continue;
            const name = fold(rec.name);
            const year = rec.start?.slice(0, 4);
            const f = mergedInto(kind, id) || DATA.festivals.find((x) => fold(x.name) === name && x.city === rec.city && (!year || x.start.startsWith(year)));
            const to = f && keyOf('festival', f);
            if (!f || OUT[to]) continue;
            try {
                const res = await api('booking_rekey', { from: key, to });
                delete OUT[key];
                OUT[to] = res.record;
                if (LINKS[key]) {
                    LINKS[to] = LINKS[key];
                    delete LINKS[key];
                }
            } catch {
                /* nevadí, zůstane mezi „už nejsou v datech“ */
            }
        }
    }

    /** Adresy a jména pro pole „S kým“. */
    function contactOptions(kind, item) {
        const opts =
            kind === 'club'
                ? [...(item.emails || []), ...(item.phones || []), ...gigEmails(item.gigs || [])]
                : kind === 'festival'
                  ? [...(item.orgs || []).flatMap((o) => [o.email, o.phone, o.name]), ...gigEmails(item.gigs)]
                  : [...item.venues.map((v) => v.name), ...gigEmails(townGigs(item))];
        const found = recOf(kind, item)?.found;
        for (const e of found?.emails || []) opts.unshift(e.email);
        opts.push(facebookOf(kind, item, recOf(kind, item))?.url);
        return [...new Set(opts.filter(Boolean))];
    }

    /** Všechny e-maily, kam se dá o tomhle místě psát. */
    const scrapedEmailsOf = (kind, it) => (kind === 'club' ? it.emails || [] : kind === 'festival' ? [...(it.orgs || []).map((o) => o.email).filter(Boolean), ...gigEmails(it.gigs)] : gigEmails(townGigs(it)));
    /** E-maily místa: ručně opravený první, pak scrapované. */
    const emailsOf = (kind, it) => {
        const own = EMAILS[keyOf(kind, it)]?.email;
        const s = scrapedEmailsOf(kind, it);
        return own ? [own, ...s.filter((e) => e !== own)] : s;
    };
    /** Ikona v seznamu: známe nějaký e-mail (zadaný, opravený, ze scraperu, nebo dohledaný)? */
    function mailIcon(kind, it) {
        const rec = recOf(kind, it);
        const email = rec?.mailTo || emailsOf(kind, it)[0] || rec?.found?.emails?.[0]?.email;
        if (!email && facebookOf(kind, it, rec)) {
            const fbLabel = 'Bez e-mailu, má Facebook';
            return `<span class="on" role="img" title="${fbLabel}" aria-label="${fbLabel}">${ICONS.fb}</span>`;
        }
        const label = email ? `Má e-mail: ${email}` : 'Bez e-mailu';
        return `<span class="${email ? 'on' : ''}" role="img" title="${esc(label)}" aria-label="${esc(label)}">${email ? ICONS.mail : ICONS.mailOff}</span>`;
    }

    // ---------- Facebook: kam psát, když není e-mail ----------
    const isFacebook = (u) => /^https?:\/\/([a-z0-9-]+\.)*(facebook\.com|fb\.com|fb\.me|m\.me)\/./i.test(u || '');
    // Portály s přehledem akcí: u dohledaných kontaktů bývají jako zdroj, akci ale nepořádají.
    const FB_NOT_ORGANISER = /facebook\.com\/(plzenskahudba|bandzone\.cz|kudyznudy\.cz)\/?([?#]|$)/i;

    /**
     * Druh odkazu a adresa, která se má otevřít. Stránka nebo profil → rovnou okno zprávy (m.me),
     * událost a skupina zprávy nepřijímají → otevře se odkaz a píše se tomu, kdo ji pořádá.
     */
    function facebookTarget(url) {
        let u;
        try {
            u = new URL(url);
        } catch {
            return { type: 'page', open: url };
        }
        const parts = u.pathname.split('/').filter(Boolean);
        const first = (parts[0] || '').toLowerCase();
        if (/(^|\.)m\.me$/i.test(u.hostname)) return { type: 'page', open: url, direct: true };
        if (first === 'events') return { type: 'event', open: url };
        if (first === 'groups') return { type: 'group', open: url };
        if (!/(^|\.)facebook\.com$/i.test(u.hostname) || ['share', 'sharer', 'search', 'photo', 'photo.php', 'watch', 'story.php', 'permalink.php'].includes(first)) return { type: 'page', open: url };
        let id;
        if (first === 'profile.php') id = u.searchParams.get('id');
        else if (['pages', 'p', 'people'].includes(first)) id = parts.slice(1).join('/').match(/(\d{6,})$/)?.[1];
        else id = parts[0]?.match(/-(\d{9,})$/)?.[1] || parts[0];
        return id ? { type: 'page', open: `https://m.me/${id}`, direct: true } : { type: 'page', open: url };
    }

    /** Facebook místa: ručně zadaný nebo dohledaný, u klubu pak z profilu na Bandzone. */
    function facebookOf(kind, item, rec) {
        const own = rec?.found?.facebook;
        const urls = [own, ...(kind === 'club' ? (item?.links || []).map((l) => l.url) : []), ...(kind === 'festival' ? (item?.orgs || []).map((o) => o.facebook) : [])];
        const url = urls.find((u) => isFacebook(u) && !FB_NOT_ORGANISER.test(u));
        return url ? { url, ...facebookTarget(url) } : null;
    }
    const readableUrl = (u) => {
        const s = u.replace(/^https?:\/\/(www\.)?/, '').replace(/\/$/, '');
        try {
            return decodeURIComponent(s);
        } catch {
            return s;
        }
    };
    const FB_TYPE = { page: 'stránka', event: 'událost', group: 'skupina' };
    const FB_HOW = {
        event: 'Událost zprávy nepřijímá: otevřete stránku nebo profil pořadatele („Pořádá…“) a napište tam.',
        group: 'Skupina zprávy nepřijímá: napište správci, nebo přidejte příspěvek.',
        page: '',
    };

    // Dokud si text neuložíte v Messagingu, platí tenhle.
    const FB_DEFAULT = `Dobrý den, jsme rocková kapela Rezatý Rakety z Plzně, hrajeme vlastní písničky s českými texty. Rádi bychom si zahráli {{kde}}. Stačí nám uhradit cestu a klidně zahrajeme i jako předkapela.

Ukázka: https://www.youtube.com/watch?v=QAKYTG0TAAE
Web: https://www.rezatyrakety.cz

Píšeme správně vám, nebo nám poradíte, na koho se obrátit (ideálně e-mail)? Děkujeme!
Rezatý Rakety`;
    const facebookText = (kde, name) => mdToText((TEMPLATE.fb || FB_DEFAULT).replaceAll('{{kde}}', kde).replaceAll('{{name}}', name));

    function logText(rec) {
        return [...(rec?.log || [])]
            .sort((a, b) => a.d.localeCompare(b.d))
            .map((e) => `${e.d} ${METHOD_LABEL[e.how] || e.how}${e.to ? ` (${e.to})` : ''}${e.note ? `: ${e.note}` : ''}`)
            .join(' | ');
    }

    // ---------- viditelnost ----------
    function festVisible(f, q, st = state.outreach) {
        // Festivaly na našem seznamu zůstanou na mapě i mimo filtr žánru a data.
        if (f._a.tier === 'idle' && !isMarked('festival', f)) return false;
        if (!outreachOk('festival', f, st)) return false;
        if (q && !fold(`${f.name} ${f.city} ${f.venue || ''} ${f.bands.map((b) => b[0]).join(' ')}`).includes(q)) return false;
        return true;
    }
    const dateRange = (f) => niceDate(f.start) + (f.end ? ` – ${niceDate(f.end)}` : '');

    function clubVisible(c, q, st = state.outreach) {
        if (state.contact && !(c.emails || c.phones)) return false;
        if (!outreachOk('club', c, st)) return false;
        if (q && !fold(`${c.name} ${c.city}`).includes(q)) return false;
        if (c._a.tier === 'idle' && !state.inactive && !isMarked('club', c)) return false;
        return true;
    }

    function townVisible(t, q, st = state.outreach) {
        if (t._a.tier === 'idle' && !isMarked('town', t)) return false;
        if (!outreachOk('town', t, st)) return false;
        if (q && !fold(`${t.city} ${t.venues.map((v) => v.name).join(' ')}`).includes(q)) return false;
        return true;
    }

    // ---------- mapa ----------
    const cssVar = (name) => getComputedStyle(root || document.documentElement).getPropertyValue(name).trim();

    /** Barva = jen stav oslovení (oranžová = nezpracované), velikost = jak živé místo je. */
    const statusColor = (kind, item) => {
        const stage = stageOf(recOf(kind, item));
        return cssVar(stage ? `--st-${stage}` : '--bk-none');
    };
    const statusClass = (kind, item) => {
        const stage = stageOf(recOf(kind, item));
        return stage ? `st-${stage}` : 'none';
    };

    function markerStyle(kind, a, item) {
        const marked = isMarked(kind, item);
        const fill = statusColor(kind, item);
        const panel = cssVar('--bk-panel');
        if (kind === 'town') {
            return { radius: 4 + Math.min(7, Math.sqrt(a.score) * 1.6), color: fill, weight: marked ? 3.5 : 2, fillColor: fill, fillOpacity: marked ? 0.45 : 0.12 };
        }
        if (a.tier === 'idle' && !marked) return { radius: 3.5, stroke: false, fillColor: fill, fillOpacity: 0.55 };
        return {
            radius: (a.tier === 'idle' ? 4 : 5 + Math.min(8, Math.sqrt(a.score) * 1.8)) + (marked ? 1 : 0),
            color: panel,
            weight: 1.5,
            dashArray: item.approx && !marked ? '2 3' : null,
            fillColor: fill,
            fillOpacity: marked ? 0.95 : 0.8,
        };
    }

    function tooltipHtml(kind, item) {
        const a = item._a;
        const rec = recOf(kind, item);
        const reach = rec ? reachText(rec, { ago: false }) : '';
        const out = rec ? `<div class="bk-tip-out">${tagHtml(rec)}${reach ? ` ${esc(reach)}` : ''}</div>` : '';
        const km = `<div class="bk-tip-sub">${kmText(item._km)} ${HOME.from}</div>`;
        if (kind === 'festival') {
            return `<b>${esc(item.name)}</b><div class="bk-tip-sub">${esc(dateRange(item))} · ${esc(item.city || '')} · ${n_(item.bands.length, 'band')}</div>${km}${out}`;
        }
        if (kind === 'town') {
            return `<b>${esc(item.city)}</b><div class="bk-tip-sub">${n_(item.venues.length, 'venue')} bez profilu klubu · ${n_(a.past + a.upcoming, 'gig')}</div>${km}${out}`;
        }
        const bits = [];
        if (a.past) bits.push(`${n_(a.past, 'gig')} ${windowLabel()}`);
        if (a.upcoming) bits.push(`${a.upcoming} chystaných`);
        if (!bits.length) bits.push('žádné akce');
        const ours = LINKS[keyOf(kind, item)] ? ' · <b>náš klub</b>' : '';
        return `<b>${esc(item.name)}</b><div class="bk-tip-sub">${esc(item.city || '')} · ${bits.join(' · ')}${ours}</div>${km}${out}`;
    }

    function drawMarkers() {
        markerLayer.clearLayers();
        const q = fold(state.q.trim());
        const items = [];
        const listOnly = state.tab === 'outreach'; // „Vše“: všechny typy
        const show = () => true;
        if (listOnly || state.tab === 'clubs') for (const c of DATA.clubs) if (clubVisible(c, q) && show('club', c)) items.push(['club', c]);
        if (listOnly || state.tab === 'towns') for (const t of DATA.towns) if (townVisible(t, q) && show('town', t)) items.push(['town', t]);
        // Klidná místa první, ať nejaktivnější (a náš seznam) leží nahoře.
        const rank = ([kind, it]) => (isMarked(kind, it) ? 1e6 : 0) + (kind === 'town' ? 0.5 : TIER_RANK[it._a.tier]) * 1000 + it._a.score;
        items.sort((x, y) => rank(x) - rank(y));
        for (const [kind, it] of items) {
            L.circleMarker([it.lat, it.lng], markerStyle(kind, it._a, it))
                .bindTooltip(() => tooltipHtml(kind, it), { direction: 'top', offset: [0, -6] })
                .on('click', () => select(kind, it, { pan: false }))
                .on('contextmenu', (e) => onMarkerContext(e, kind, it))
                .addTo(markerLayer);
        }
        const panel = cssVar('--bk-panel');
        const ring = cssVar('--bk-ring');
        const urgency = (f) => {
            const s = stageOf(recOf('festival', f));
            return s ? STAGES.length - STAGE_ORDER[s] : 0;
        };
        const fests = DATA.festivals
            .filter((f) => (listOnly || state.tab === 'fests') && festVisible(f, q) && show('festival', f))
            .sort((a, b) => urgency(a) - urgency(b) || TIER_RANK[a._a.tier] - TIER_RANK[b._a.tier] || a.bands.length - b.bands.length);
        for (const f of fests) {
            const stage = stageOf(recOf('festival', f));
            const size = Math.round(18 + Math.min(10, Math.sqrt(f.bands.length) * 2.2)) + (stage ? 4 : 0);
            const fill = statusColor('festival', f);
            L.marker([f.lat, f.lng], {
                icon: L.divIcon({ className: 'bk-fest-icon', iconSize: [size, size], iconAnchor: [Math.round((size * 5.5) / 24), Math.round(size * 0.9)], html: FLAG_SVG(fill, stage ? ring : panel) }),
                keyboard: false,
                riseOnHover: true,
            })
                .bindTooltip(() => tooltipHtml('festival', f), { direction: 'top', offset: [0, -size * 0.7] })
                .on('click', () => select('festival', f, { pan: false }))
                .on('contextmenu', (e) => onMarkerContext(e, 'festival', f))
                .addTo(markerLayer);
        }
        drawSelectionRing();
    }

    function drawSelectionRing() {
        if (selectionRing) selectionRing.remove();
        selectionRing = null;
        if (!selected || !map) return;
        selectionRing = L.circleMarker([selected.item.lat, selected.item.lng], { radius: 16, color: cssVar('--bk-ring'), weight: 2.5, fill: false, interactive: false }).addTo(map);
    }

    // ---------- seznam ----------
    function rowSub(kind, item) {
        const a = item._a;
        if (kind === 'festival')
            return [dateRange(item), item.city, kmText(item._km), item.bands.length ? n_(item.bands.length, 'band') : null, item.years ? `↻ od ${item.years[0]}` : null, item.orgs ? 'kontakt na pořadatele' : null]
                .filter(Boolean)
                .join(' · ');
        const parts = kind === 'town' ? [kmText(item._km), n_(item.venues.length, 'venue')] : [item.city || '', kmText(item._km)];
        if (a.past) parts.push(`${n_(a.past, 'gig')} · naposledy ${niceDate(a.last)}`);
        else if (a.last) parts.push(`naposledy ${niceDate(a.last)}`);
        if (a.next) parts.push(`příště ${niceDate(a.next)}`);
        if (!a.past && !a.next && !a.last) parts.push('žádné akce');
        return parts.filter(Boolean).join(' · ');
    }

    function outreachSub(kind, item, rec) {
        const last = lastReach(rec);
        if (!last) return rowSub(kind, item);
        const place = kind === 'town' ? n_(item.venues.length, 'venue') : kind === 'festival' ? `${item.city || ''} · ${niceDate(item.start)}` : item.city || '';
        const n = rec.log.length;
        return [place, kmText(item._km), reachText(rec), n > 1 ? n_(n, 'contact') : null].filter(Boolean).join(' · ');
    }

    function rowHtml(kind, item, i, { outreachView = false } = {}) {
        const a = item._a;
        const rec = recOf(kind, item);
        const icons = [];
        if (LINKS[keyOf(kind, item)]) icons.push('<span class="bk-tag bk-ours" title="Propojeno s naším klubem">náš</span>');
        icons.push(mailIcon(kind, item));
        if (kind === 'club' && !outreachView) {
            icons.push(`<span class="${item.phones ? 'on' : ''}" title="${item.phones ? 'Má telefon' : 'Bez telefonu'}">${ICONS.phone}</span>`);
        }
        if (rec) icons.push(tagHtml(rec));
        const marker =
            kind === 'festival'
                ? `<span class="bk-flag ${statusClass(kind, item)}">${FLAG_SVG('currentColor', 'var(--bk-panel)')}</span>`
                : `<span class="bk-dot ${kind === 'town' ? 'town ' : ''}${statusClass(kind, item)}${a.tier === 'idle' ? ' small' : ''}"></span>`;
        const sub = outreachView ? outreachSub(kind, item, rec) : rowSub(kind, item);
        return `<li><button type="button" class="bk-row" data-i="${i}">
            ${marker}
            <span class="bk-row-main"><span class="bk-row-title">${esc(kind === 'town' ? item.city : item.name)}</span>
            <span class="bk-row-sub">${esc(sub)}</span></span>
            <span class="bk-row-icons">${icons.join('')}</span></button></li>`;
    }

    function outreachRows(q) {
        const rows = [];
        const orphans = [];
        const counts = { all: 0 };
        for (const [key, rec] of Object.entries(OUT)) {
            const [kind, id] = splitKey(key);
            const item = INDEX[kind]?.get(id);
            if (isLeftover(kind, id, rec)) continue;
            const stage = stageOf(rec);
            const text = fold(`${rec.name || ''} ${rec.city || ''} ${(rec.log || []).map((e) => `${e.to || ''} ${e.note || ''}`).join(' ')}`);
            if (q && !text.includes(q)) continue;
            counts.all++;
            counts[stage] = (counts[stage] || 0) + 1;
            if (STAGE_LABEL[state.outreach] && stage !== state.outreach) continue;
            (item ? rows : orphans).push({ key, kind, item, rec, stage });
        }
        const recent = (r) => latestLog(r.rec) || (r.rec.updated || '').slice(0, 10);
        rows.sort(
            (x, y) =>
                STAGE_ORDER[x.stage] - STAGE_ORDER[y.stage] ||
                (x.stage === 'todo'
                    ? TIER_RANK[y.item._a.tier] - TIER_RANK[x.item._a.tier] || y.item._a.score - x.item._a.score
                    : recent(y).localeCompare(recent(x))),
        );
        return { rows, orphans, counts };
    }

    /** Stav oslovení jako čipy: v záložce Oslovení jen stavy, u klubů/festivalů/měst i Nezpracované. */
    function renderStageChips(counts, { typeTab = false } = {}) {
        const pressed = (stage) => (stage ? state.outreach === stage : typeTab ? !state.outreach : !STAGE_LABEL[state.outreach]);
        const chip = (stage, label, n) =>
            `<button type="button" class="chip bk-chip${n ? '' : ' zero'}${STAGE_LABEL[stage] || stage === 'none' ? ` st-chip st-${stage}` : ''}" data-stage="${stage}" aria-pressed="${pressed(stage)}">${esc(label)} <span class="n">${n || 0}</span></button>`;
        const extra = typeTab ? chip('none', 'Nezpracované', counts.none) : '';
        $('#bk-stage-chips').innerHTML = chip('', 'Vše', counts.all) + extra + STAGES.map(([s, label]) => chip(s, label, counts[s])).join('');
    }

    /** Kolik míst daného typu (ve výřezu, s ostatními filtry) je v jakém stavu oslovení. */
    function statusCounts(kind, q, inScope) {
        const visible = { club: clubVisible, festival: festVisible, town: townVisible }[kind];
        const items = { club: DATA.clubs, festival: DATA.festivals, town: DATA.towns }[kind];
        const counts = { all: 0, none: 0 };
        for (const it of items) {
            if (!inScope(it) || !visible(it, q, '')) continue;
            if (kind === 'club' && it._a.tier === 'idle' && !isMarked('club', it)) continue; // jako počet v záložce
            counts.all++;
            const stage = stageOf(recOf(kind, it));
            if (!stage) counts.none++;
            else counts[stage] = (counts[stage] || 0) + 1;
        }
        return counts;
    }

    function renderOutreachList(q, all) {
        const out = outreachRows(q);
        renderStageChips({ ...out.counts, all: all.all, none: all.none }, { typeTab: true });
        currentRows = out.rows.map((r) => [r.kind, r.item]);
        const n = out.rows.length + out.orphans.length;
        $('#bk-summary').textContent = !Object.keys(OUT).length
            ? 'Seznam je prázdný'
            : STAGE_LABEL[state.outreach]
              ? `${n_(n, 'place')}: ${STAGE_LABEL[state.outreach].toLowerCase()}`
              : `${n_(n, 'place')} na seznamu, celá mapa`;
        $('#bk-copy').hidden = $('#bk-csv').hidden = !n;
        let html = out.rows.map((r, i) => rowHtml(r.kind, r.item, i, { outreachView: true })).join('');
        html += out.orphans
            .map(
                (r) =>
                    `<li class="bk-orphan"><span class="bk-row-main"><span class="bk-row-title">${esc(r.rec.name || r.key)}</span><span class="bk-row-sub">${esc(
                        [r.rec.city, 'už není v datech', reachText(r.rec)].filter(Boolean).join(' · '),
                    )}</span></span><span class="bk-row-icons">${tagHtml(r.rec)}</span></li>`,
            )
            .join('');
        if (!n)
            html = Object.keys(OUT).length
                ? `<li class="bk-empty">Nic${STAGE_LABEL[state.outreach] ? ` ve stavu „${esc(STAGE_LABEL[state.outreach])}“` : ''}${q ? ' pro hledaný text' : ''}.</li>`
                : '<li class="bk-empty">Otevřete klub, festival nebo město a zvolte <b>Oslovit</b>, nebo zapište kontakt, až se ozvete. Všechno označené se ukáže tady.</li>';
        $('#bk-list').innerHTML = html;
    }

    function renderList() {
        const q = fold(state.q.trim());

        const bounds = map.getBounds();
        const inScope = (it) => !!q || bounds.contains([it.lat, it.lng]); // seznam = to, co je vidět na mapě (hledání platí pro celou ČR)
        const byActivity = (x, y) =>
            TIER_RANK[y._a.tier] - TIER_RANK[x._a.tier] || y._a.score - x._a.score || (y._a.last || '').localeCompare(x._a.last || '') || x.name?.localeCompare(y.name, 'cs');

        const clubs = DATA.clubs.filter((c) => clubVisible(c, q) && inScope(c)).sort(byActivity);
        const towns = DATA.towns.filter((t) => townVisible(t, q) && inScope(t)).sort((x, y) => y._a.score - x._a.score);
        const fests = DATA.festivals
            .filter((f) => festVisible(f, q) && inScope(f))
            .sort((x, y) => (x._a.upcoming === y._a.upcoming ? (x._a.upcoming ? x.start.localeCompare(y.start) : y.start.localeCompare(x.start)) : x._a.upcoming ? -1 : 1));
        const activeClubs = clubs.filter((c) => c._a.tier !== 'idle').length;

        $('#bk-n-clubs').textContent = activeClubs;
        $('#bk-n-towns').textContent = towns.length;
        $('#bk-n-fests').textContent = fests.length;
        $('#bk-n-out').textContent = activeClubs + fests.length + towns.length;
        $$('.bk-tabs button', root).forEach((b) => b.setAttribute('aria-selected', String(b.dataset.tab === state.tab)));
        const where = q ? 'pro hledaný text' : 've výřezu mapy';
        if (state.tab === 'outreach') {
            const sum = { all: 0, none: 0 };
            for (const kind of ['club', 'festival', 'town']) for (const [k, n] of Object.entries(statusCounts(kind, q, inScope))) sum[k] = (sum[k] || 0) + n;
            if (STAGE_LABEL[state.outreach]) return renderOutreachList(q, sum);
            renderStageChips(sum, { typeTab: true });
            currentRows = [
                ...clubs.filter((c) => c._a.tier !== 'idle' || isMarked('club', c)).map((c) => ['club', c]),
                ...fests.map((f) => ['festival', f]),
                ...towns.map((t) => ['town', t]),
            ].sort(([, x], [, y]) => TIER_RANK[y._a.tier] - TIER_RANK[x._a.tier] || y._a.score - x._a.score);
            $('#bk-summary').textContent = `${n_(currentRows.length, 'place')} ${where}`;
        } else {
            renderStageChips(statusCounts({ clubs: 'club', fests: 'festival', towns: 'town' }[state.tab], q, inScope), { typeTab: true });
        }
        if (state.tab === 'clubs') {
            currentRows = clubs.map((c) => ['club', c]);
            const idle = clubs.length - activeClubs;
            $('#bk-summary').textContent = `${pl(activeClubs, 'aktivní klub', 'aktivní kluby', 'aktivních klubů')} ${where}${idle ? ` · ${idle} bez akcí` : ''}`;
        } else if (state.tab === 'fests') {
            currentRows = fests.map((f) => ['festival', f]);
            const soon = fests.filter((f) => f._a.upcoming).length;
            $('#bk-summary').textContent = `${n_(fests.length, 'fest')} ${where}${soon ? ` · ${soon} chystaných` : ''}`;
        } else if (state.tab === 'towns') {
            currentRows = towns.map((t) => ['town', t]);
            $('#bk-summary').textContent = `${n_(towns.length, 'town')} s akcemi mimo kluby ${where}`;
        }
        if (state.outreach) $('#bk-summary').textContent += ` · ${OUTREACH_FILTER_LABEL[state.outreach].toLowerCase()}`;
        $('#bk-copy').hidden = $('#bk-csv').hidden = state.tab === 'towns';

        const shown = currentRows.slice(0, LIST_LIMIT);
        let html = shown.map(([kind, it], i) => rowHtml(kind, it, i)).join('');
        if (!currentRows.length) {
            const go = (tab, label) => `<button type="button" class="bk-link" data-goto-tab="${tab}">${label}</button>`;
            const elsewhere = [['clubs', 'Kluby', clubs.length], ['fests', 'Festivaly', fests.length], ['towns', 'Další', towns.length]]
                .filter(([tab, , n]) => tab !== state.tab && n)
                .map(([tab, label, n]) => go(tab, `${label} (${n})`));
            if (state.tab !== 'outreach') elsewhere.push(go('outreach', 'všechny typy'));
            html = `<li class="bk-empty">Nic tu není. ${elsewhere.length ? `Zkuste ${elsewhere.join(', ')}, nebo u` : 'U'}volněte filtry či posuňte mapu.</li>`;
        } else if (currentRows.length > shown.length) html += `<li class="bk-more">…a dalších ${currentRows.length - shown.length}. Přibližte mapu.</li>`;
        $('#bk-list').innerHTML = html;
    }

    // ---------- detail ----------
    function hostOf(url) {
        try {
            return new URL(url).hostname.replace(/^(www|m|web)\./, '');
        } catch {
            return url;
        }
    }
    const safeUrl = (u) => (/^https?:\/\//i.test(u || '') ? u : null);
    // Odkazy v popisech akcí, které o pořadateli nic neříkají.
    const GENERIC_HOSTS = /(^|\.)(facebook\.com|fb\.me|fb\.com|goout\.net|instagram\.com|google\.[a-z.]+|goo\.gl|forms\.gle|bit\.ly|linktr\.ee|tickets?[a-z]*\.[a-z]+|ticketportal\.cz|ticketmaster\.[a-z.]+|ticketstream\.cz|smsticket\.cz|eventim\.[a-z.]+|bandcamp\.com|soundcloud\.com|youtube\.com|youtu\.be|spotify\.com|apple\.com|tiktok\.com|x\.com|twitter\.com|wikipedia\.org)$/i;
    const isGenericHost = (url) => GENERIC_HOSTS.test(hostOf(url));
    const gigEmails = (gigs) => [...new Set(gigs.flatMap((g) => [...(g.c?.emails || []), ...(g.o?.email ? [g.o.email] : [])]))];
    const telHref = (p) => `tel:${esc(p.replace(/[^\d+]/g, ''))}`;
    const extLink = (url, label) => (safeUrl(url) ? `<a href="${esc(url)}" target="_blank" rel="noopener">${esc(label)}</a>` : '');

    function orgHtml(o) {
        const bits = [];
        if (o.email) bits.push(`<a href="mailto:${esc(o.email)}">${esc(o.email)}</a>`);
        if (o.phone) bits.push(`<a href="${telHref(o.phone)}">${esc(o.phone)}</a>`);
        if (o.web) bits.push(extLink(o.web, hostOf(o.web)));
        return `<div class="bk-bands"><span class="bk-meta">pořadatel${o.name ? ` ${esc(o.name)}` : ''}</span>${bits.join('')}</div>`;
    }

    function gigHtml(g, { showVenue = false } = {}) {
        const d = toDate(g.d);
        const upcoming = g.d >= ASOF;
        const genres = (g.g || []).map((i) => DATA.genres[i]).join(', ');
        const meta = [niceDate(g.d) + (g.e ? ` – ${niceDate(g.e)}` : ''), g.t, relDay(g.d), genres].filter(Boolean).join(' · ');
        const bands = (g.b || [])
            .map(([name, slug]) => (slug ? `<a href="https://bandzone.cz/${encodeURIComponent(slug)}" target="_blank" rel="noopener">${esc(name)}</a>` : `<span>${esc(name)}</span>`))
            .join('');
        const extraBands = g.bt && g.b ? `<span class="bk-meta">+${g.bt - g.b.length} dalších</span>` : '';
        const hosts = new Map();
        for (const u of g.c?.links || []) if (!isGenericHost(u) && !hosts.has(hostOf(u))) hosts.set(hostOf(u), u);
        const contactBits = [...(g.c?.emails || []).map((e) => `<a href="mailto:${esc(e)}">${esc(e)}</a>`), ...[...hosts].map(([h, u]) => extLink(u, h))];
        const contacts = contactBits.length ? `<div class="bk-bands"><span class="bk-meta">přes</span>${contactBits.join('')}</div>` : '';
        const href = safeUrl(g.u) || `https://bandzone.cz/akce/${encodeURIComponent(g.id)}`;
        const source = g.s ? `<span class="bk-src" title="Zdroj">${esc(DATA.sources?.[g.s] || g.s)}</span>` : '';
        return `<li class="bk-gig ${upcoming ? 'upcoming' : 'past'} ${g.x ? 'cancelled' : ''}">
            <div class="bk-gig-date" aria-hidden="true"><b>${d.getDate()}</b><span>${MONTHS_S[d.getMonth()]}</span></div>
            <div>
                <a class="bk-gig-name" href="${esc(href)}" target="_blank" rel="noopener">${esc(g.n)}</a>${g.x ? ' <span class="bk-meta">(zrušeno)</span>' : ''} ${source}
                <div class="bk-meta">${esc(meta)}</div>
                ${bands ? `<div class="bk-bands">${bands}${extraBands}</div>` : ''}
                ${g.o ? orgHtml(g.o) : ''}
                ${contacts}
                ${g.nt ? `<div class="bk-gig-note">${esc(g.nt)}</div>` : ''}
                ${g.vn && showVenue ? `<div class="bk-gig-note">uvedeno jako „${esc(g.vn)}“</div>` : ''}
            </div></li>`;
    }

    function gigSection(title, gigs, firstN = 6) {
        if (!gigs.length) return '';
        const head = gigs.slice(0, firstN).map((g) => gigHtml(g, { showVenue: true })).join('');
        const rest = gigs.slice(firstN);
        return `<section><h3>${esc(title)} (${gigs.length})</h3><ol class="bk-gigs">${head}</ol>${
            rest.length ? `<details class="bk-all-gigs"><summary>Ukázat dalších ${rest.length}</summary><ol class="bk-gigs">${rest.map((g) => gigHtml(g, { showVenue: true })).join('')}</ol></details>` : ''
        }</section>`;
    }

    function promoterHosts(gigs) {
        const counts = new Map();
        for (const g of gigs)
            for (const h of new Set((g.c?.links || []).filter((u) => !isGenericHost(u)).map(hostOf))) {
                const url = g.c.links.find((u) => hostOf(u) === h);
                const cur = counts.get(h) || { n: 0, url };
                cur.n++;
                counts.set(h, cur);
            }
        return [...counts].sort((a, b) => b[1].n - a[1].n);
    }

    const copyBtn = (v) => `<button type="button" class="btn btn-ghost btn-sm bk-copy" data-copy="${esc(v)}">Kopírovat</button>`;
    const mailLi = (e) => `<li>${ICONS.mail}<a href="mailto:${esc(e)}">${esc(e)}</a>${copyBtn(e)}</li>`;

    function promotersSection(gigs) {
        const hosts = promoterHosts(gigs);
        const emails = gigEmails(gigs);
        if (!hosts.length && !emails.length) return '';
        const items = [...emails.map(mailLi), ...hosts.slice(0, 8).map(([h, { n, url }]) => `<li>${ICONS.web}${extLink(url, h)}<span class="bk-meta">${n_(n, 'gig')}</span></li>`)];
        return `<section><h3>Promotéři a pořadatelé, kteří tu pořádali</h3><ul class="bk-contacts">${items.join('')}</ul>
            <p class="bk-note">Z popisů akcí. Promotéři obvykle bookují víc podniků, vyplatí se oslovit i je.</p></section>`;
    }

    /** Kontakty, které jsme dohledali ručně (dřív found-contacts.json). */
    function foundSection(kind, item) {
        const f = recOf(kind, item)?.found;
        if (!f) return '';
        const items = [
            ...(f.emails || []).map((e) => `<li>${ICONS.mail}<a href="mailto:${esc(e.email)}">${esc(e.email)}</a>${e.type ? `<span class="bk-meta">${esc(e.type)}</span>` : ''}${copyBtn(e.email)}</li>`),
            f.phone ? `<li>${ICONS.phone}<a href="${telHref(f.phone)}">${esc(f.phone)}</a></li>` : '',
            f.web ? `<li>${ICONS.web}${extLink(f.web, hostOf(f.web))}</li>` : '',
            f.facebook ? `<li>${ICONS.fb}${extLink(f.facebook, 'Facebook')}</li>` : '',
        ].filter(Boolean);
        return `<section class="bk-card"><h3>Dohledané kontakty</h3>
            ${f.organiser ? `<p class="bk-note"><b>${esc(f.organiser)}</b></p>` : ''}
            ${items.length ? `<ul class="bk-contacts">${items.join('')}</ul>` : ''}
            ${f.note ? `<p class="bk-note">${esc(f.note)}</p>` : ''}
            ${f.confidence ? `<p class="bk-note">Jistota: ${esc(f.confidence)}</p>` : ''}</section>`;
    }

    // ---------- e-mail místa: ručně opravený má přednost a import ho nepřepíše ----------
    const EMAIL_SRC = { club: 'Z profilu na Bandzone', festival: 'Od pořadatele nebo z popisů akcí', town: 'Z popisů akcí' };

    function emailCard(kind, item) {
        const own = EMAILS[keyOf(kind, item)];
        const scraped = scrapedEmailsOf(kind, item);
        const found = recOf(kind, item)?.found?.emails?.[0]?.email;
        const main = own?.email || scraped[0] || '';
        let note;
        if (own) {
            note = `Opraveno ručně${own.by ? ` (${esc(own.by)}, ${esc(fmtFull(String(own.at).slice(0, 10)))})` : ''}, import ze scraperů ho nepřepíše.`;
            if (scraped.length && !scraped.includes(own.email)) note += ` Ze scraperu: ${esc(scraped[0])}.`;
        } else if (main) note = `${EMAIL_SRC[kind]}. Když nesedí, opravte ho.`;
        else note = found ? `Zatím žádný. Dohledaný kontakt: ${esc(found)}.` : 'Zatím žádný.';
        return `<section class="bk-card" id="bk-email">
            <div class="bk-card-head"><h3>E-mail</h3>${main ? '<button type="button" class="bk-link" data-email="edit">Upravit</button>' : ''}</div>
            ${main ? `<p class="bk-email-main">${ICONS.mail}<a href="mailto:${esc(main)}">${esc(main)}</a>${copyBtn(main)}</p>` : '<p><button type="button" class="btn btn-ghost btn-sm" data-email="edit">+ Zadat e-mail</button></p>'}
            <p class="bk-note">${note}</p>
            ${main ? '' : facebookLine(kind, item)}</section>`;
    }

    /** Bez e-mailu: napsat přes Facebook (text se při kliknutí zkopíruje). */
    function facebookLine(kind, item) {
        const fb = facebookOf(kind, item, recOf(kind, item));
        if (!fb) return '';
        return `<p><a class="btn btn-ghost btn-sm" href="${esc(fb.open)}" data-fb="${esc(fb.url)}" target="_blank" rel="noopener">${ICONS.fb} Zkopírovat text a otevřít Facebook</a></p>
            ${FB_HOW[fb.type] ? `<p class="bk-note">${FB_HOW[fb.type]}</p>` : ''}`;
    }

    function editEmail(kind, item) {
        const key = keyOf(kind, item);
        const own = EMAILS[key]?.email || '';
        const scraped = scrapedEmailsOf(kind, item);
        const found = (recOf(kind, item)?.found?.emails || []).map((e) => e.email);
        const known = [...new Set([...scraped, ...found])].filter((e) => e && e !== own);
        modal.open({
            title: 'E-mail',
            submitLabel: 'Uložit',
            body: `<p class="bk-note"><b>${esc(kind === 'town' ? item.city : item.name)}</b>${item.city && kind !== 'town' ? ` · ${esc(item.city)}` : ''}</p>
                ${field('E-mail', `<input name="email" type="email" maxlength="255" value="${esc(own)}" placeholder="${esc(scraped[0] || 'booking@klub.cz')}">`, {
                    full: true,
                    help: `Má přednost před e-maily ze scraperů a použije se i pro oslovení.${scraped.length ? ` Prázdné = zpět na ${esc(scraped[0])}.` : ''}`,
                })}
                ${known.length ? `<div class="bk-email-known"><span class="bk-label">Známé adresy (klikem vybrat)</span>${known.map((e) => `<button type="button" class="btn btn-ghost btn-sm" data-pick="${esc(e)}">${esc(e)}</button>`).join('')}</div>` : ''}`,
            onSubmit: async (v) => {
                const res = await api('booking_email_set', { key, email: v.email.trim() });
                if (res.email) EMAILS[key] = res.email;
                else delete EMAILS[key];
                modal.close(true);
                toast(res.email ? 'E-mail uložen.' : 'Platí zase e-mail ze scraperu.');
                if (selected?.item === item) renderDetail();
            },
        });
        $$('[data-pick]', $('#modal-body')).forEach((b) =>
            b.addEventListener('click', () => {
                const input = $('#modal-body input[name=email]');
                input.value = b.dataset.pick;
                input.focus();
            }),
        );
    }

    const LINK_LABEL = { www: 'Web', web: 'Web', facebook: 'Facebook', instagram: 'Instagram', youtube: 'YouTube', twitter: 'X / Twitter' };
    const mapyUrl = (lat, lng) => `https://mapy.cz/zakladni?x=${lng}&y=${lat}&z=17&source=coor&id=${lng}%2C${lat}`;
    const gmapsUrl = (lat, lng) => `https://www.google.com/maps/search/?api=1&query=${lat},${lng}`;
    const webSearch = (q) => `https://www.google.com/search?q=${encodeURIComponent(q)}`;

    function capacityOf(club) {
        for (const s of club.tech || []) for (const [k, v] of s.rows) if (/kapacit/i.test(k)) return v;
        return null;
    }

    function genreBars(gigs) {
        const counts = new Map();
        for (const g of gigs) for (const i of g.g || []) counts.set(i, (counts.get(i) || 0) + 1);
        if (!counts.size) return '';
        const max = Math.max(...counts.values());
        const rows = [...counts]
            .sort((a, b) => b[1] - a[1])
            .map(([i, n]) => `<div class="bk-bar"><span>${esc(DATA.genres[i])}</span><span class="bk-bar-track"><span class="bk-bar-fill" data-w="${(n / max) * 100}"></span></span><span class="n">${n}</span></div>`)
            .join('');
        return `<section><h3>Žánry, které tu hrají</h3><div class="bk-bars">${rows}</div></section>`;
    }

    function clubDetail(c) {
        const a = c._a;
        const gigs = c.gigs || [];
        const upcoming = gigs.filter((g) => g.d >= ASOF).sort((x, y) => x.d.localeCompare(y.d));
        const past = gigs.filter((g) => g.d < ASOF);
        const pills = [];
        if (a.past) pills.push(`<span class="bk-pill">${n_(a.past, 'gig')} ${esc(windowLabel())}</span>`);
        if (a.last) pills.push(`<span class="bk-pill">naposledy ${esc(niceDate(a.last))}</span>`);
        if (a.next) pills.push(`<span class="bk-pill"><span class="bk-dot soon"></span>příště ${esc(niceDate(a.next))}</span>`);
        if (!gigs.length) pills.push(`<span class="bk-pill"><span class="bk-dot idle"></span>žádné akce ${esc(niceDate(DATA.from))} – ${esc(niceDate(DATA.to))}</span>`);
        pills.push(kmPill(c));
        const cap = capacityOf(c);
        if (cap) pills.push(`<span class="bk-pill">kapacita ${esc(cap)}</span>`);

        const contacts = [];
        for (const e of c.emails || []) contacts.push(mailLi(e));
        for (const p of c.phones || []) contacts.push(`<li>${ICONS.phone}<a href="${telHref(p)}">${esc(p)}</a></li>`);
        for (const l of c.links || []) if (safeUrl(l.url)) contacts.push(`<li>${isFacebook(l.url) ? ICONS.fb : ICONS.web}${extLink(l.url, `${LINK_LABEL[l.type] || l.type} · ${hostOf(l.url)}`)}</li>`);
        const booking = contacts.length
            ? `<ul class="bk-contacts">${contacts.join('')}</ul>`
            : c.pending
              ? '<p class="bk-note">Kontakty se ještě nestáhly. Lokálně <code>npm run fetch:details</code>, <code>npm run build</code> a <code>npm run push</code>.</p>'
              : '<p class="bk-note">Na profilu Bandzone nejsou kontakty.</p>';

        const tech = (c.tech || []).map((s) => `<h4>${esc(s.title)}</h4><dl class="bk-kv">${s.rows.map(([k, v]) => `<dt>${esc(k)}</dt><dd>${esc(v)}</dd>`).join('')}</dl>`).join('');

        return `
            <div class="bk-detail-body">
                <div>
                    <h2>${esc(c.name)}</h2>
                    <p class="bk-sub">${esc([c.city, c.region && c.region !== c.city ? `kraj ${c.region}` : null].filter(Boolean).join(' · '))}</p>
                    <div class="bk-pills">${pills.join('')}</div>
                </div>

                <section class="bk-card bk-booking">
                    <h3>Kontakty na booking</h3>
                    ${booking}
                    <div class="bk-linkrow">
                        <a href="https://bandzone.cz/klub/${encodeURIComponent(c.id)}" target="_blank" rel="noopener">Profil na Bandzone</a>
                        <a href="https://bandzone.cz/klub/${encodeURIComponent(c.id)}?at=tech" target="_blank" rel="noopener">Info pro kapely</a>
                        ${!c.emails ? `<a href="${webSearch(`${c.name} ${c.city || ''} booking kontakt`)}" target="_blank" rel="noopener">Hledat na webu</a>` : ''}
                    </div>
                </section>

                ${foundSection('club', c)}
                ${emailCard('club', c)}
                ${outreachCard('club', c)}
                <section class="bk-card" id="bk-ours" data-kind="club"></section>

                <section>
                    <h3>Kde to je</h3>
                    <p class="bk-note bk-ink">${esc(c.address || c.city || '')}</p>
                    ${c.approx ? '<p class="bk-note">Špendlík je jen přibližně (střed města): profil nemá polohu.</p>' : ''}
                    <div class="bk-linkrow">
                        <a href="${mapyUrl(c.lat, c.lng)}" target="_blank" rel="noopener">Mapy.cz</a>
                        <a href="${gmapsUrl(c.lat, c.lng)}" target="_blank" rel="noopener">Google Maps</a>
                    </div>
                    <div class="bk-linkrow">${routeLinks(c)}</div>
                </section>

                ${clubFestivals(c)}
                ${promotersSection(gigs)}
                ${genreBars(gigs)}
                ${gigSection('Chystané akce', upcoming)}
                ${gigSection('Poslední akce', past)}
                ${tech ? `<section><h3>Pro kapely</h3><details class="bk-more-info"><summary>Pódium, aparatura, backline${cap ? ` · kapacita ${esc(cap)}` : ''}</summary>${tech}</details></section>` : ''}
            </div>`;
    }

    function clubFestivals(c) {
        const fests = DATA.festivals.filter((f) => f.club === c.id);
        if (!fests.length) return '';
        return `<section><h3>Festivaly v klubu</h3><ul class="bk-contacts">${fests
            .map((f) => `<li><span class="bk-flag ${statusClass('festival', f)}">${FLAG_SVG('currentColor', 'var(--bk-panel)')}</span><button type="button" class="bk-link" data-open="festival:${esc(f.id)}">${esc(f.name)}</button><span class="bk-meta">${esc(dateRange(f))}</span></li>`)
            .join('')}</ul></section>`;
    }

    function editionLabel(f) {
        const ys = f.years || [];
        if (!ys.length) return '';
        return ys.length >= 3 ? `${ys.length + 1}× od ${ys[0]}` : `také ${ys.join(', ')}`;
    }

    function festDetail(f) {
        const club = f.club && INDEX.club.get(f.club);
        const a = f._a;
        const when = a.upcoming ? (f.start <= ASOF ? 'právě probíhá' : relDay(f.start)) : relDay(f.end || f.start);
        const genres = [...new Set(f.gigs.flatMap((g) => g.g || []))].map((i) => DATA.genres[i]);
        const year = Number(f.start.slice(0, 4));
        const baseName = f.name.replace(/\b20\d\d\b/g, '').replace(/\s{2,}/g, ' ').trim();
        const lineup = f.bands
            .map(([name, slug]) => (slug ? `<a href="https://bandzone.cz/${encodeURIComponent(slug)}" target="_blank" rel="noopener">${esc(name)}</a>` : `<span>${esc(name)}</span>`))
            .join('');
        const orgs = (f.orgs || [])
            .map(
                (o) =>
                    `${o.name ? `<li><strong>${esc(o.name)}</strong></li>` : ''}${o.email ? mailLi(o.email) : ''}${o.phone ? `<li>${ICONS.phone}<a href="${telHref(o.phone)}">${esc(o.phone)}</a></li>` : ''}${o.web ? `<li>${ICONS.web}${extLink(o.web, hostOf(o.web))}</li>` : ''}`,
            )
            .join('');
        return `<div class="bk-detail-body">
            <div>
                <h2>${esc(f.name)}</h2>
                <p class="bk-sub">${esc(dateRange(f))} · ${esc(when)}</p>
                <p class="bk-sub">${club ? `v klubu <button type="button" class="bk-link" data-open="club:${esc(club.id)}">${esc(club.name)}</button>, ` : f.venue ? `${esc(f.venue)}, ` : ''}${esc(f.city || '')}${f.region ? ` · kraj ${esc(f.region)}` : ''}</p>
                <div class="bk-pills">
                    <span class="bk-pill">${f.bands.length ? `známe ${n_(f.bands.length, 'band')}` : 'line-up neznámý'}</span>
                    ${kmPill(f)}
                    ${f.years ? `<span class="bk-pill" title="${esc(f.years.join(', '))}">↻ ${editionLabel(f)}</span>` : ''}
                    ${genres.map((g) => `<span class="bk-pill">${esc(g)}</span>`).join('')}
                </div>
            </div>

            <section class="bk-card bk-booking">
                <h3>Jak se dostat na program</h3>
                ${orgs ? `<ul class="bk-contacts">${orgs}</ul><p class="bk-note">Pořadatel podle Kudy z nudy.</p>` : ''}
                ${club && (club.emails || club.phones) ? `<p class="bk-note">Koná se v klubu s kontakty: <button type="button" class="bk-link" data-open="club:${esc(club.id)}">otevřít ${esc(club.name)}</button>.</p>` : ''}
                <p class="bk-note">Festivaly vybírají kapely na příští rok s předstihem. Hledejte „přihlášky kapel“ na webu festivalu.</p>
                <div class="bk-linkrow">
                    <a href="${webSearch(`${baseName} ${year + 1} přihlášky kapel`)}" target="_blank" rel="noopener">Hledat přihlášky kapel</a>
                    <a href="${webSearch(`${baseName} festival ${f.city || ''}`)}" target="_blank" rel="noopener">Najít web festivalu</a>
                    <a href="https://www.facebook.com/search/events/?q=${encodeURIComponent(baseName)}" target="_blank" rel="noopener">Hledat na Facebooku</a>
                </div>
            </section>

            ${foundSection('festival', f)}
            ${emailCard('festival', f)}
                ${outreachCard('festival', f)}
            <section class="bk-card" id="bk-ours" data-kind="festival"></section>
            ${promotersSection(f.gigs)}

            <section><h3>Známý line-up (${f.bands.length})</h3><div class="bk-lineup">${lineup || '<span>nic neuvedeno</span>'}</div>
                <p class="bk-note">Kapely, které festival uvedly na Bandzone, nebo jsou v programu na plzenskahudba.cz. Skutečný line-up bývá větší.</p></section>

            <section>
                <h3>Kde to je</h3>
                ${f.approx ? '<p class="bk-note">Špendlík je střed města, ne místo festivalu.</p>' : ''}
                <div class="bk-linkrow">
                    <a href="${mapyUrl(f.lat, f.lng)}" target="_blank" rel="noopener">Mapy.cz</a>
                    <a href="${gmapsUrl(f.lat, f.lng)}" target="_blank" rel="noopener">Google Maps</a>
                </div>
                <div class="bk-linkrow">${routeLinks(f)}</div>
            </section>

            ${gigSection(`Záznamy (${(f.src || ['bz']).map((s) => DATA.sources?.[s] || s).join(', ')})`, f.gigs, 10)}
        </div>`;
    }

    function townDetail(t) {
        const venues = [...t.venues].sort((x, y) => !x.name - !y.name || y.gigs.length - x.gigs.length);
        const blocks = venues
            .map((v) => {
                const name = v.name || 'Podnik neuveden';
                const up = v.gigs.filter((g) => g.d >= ASOF).sort((x, y) => x.d.localeCompare(y.d));
                const past = v.gigs.filter((g) => g.d < ASOF);
                const q = `${v.name || ''} ${t.city}`.trim();
                return `<div class="bk-venue">
                    <h4>${esc(name)}</h4>
                    ${v.address ? `<p class="bk-note">${esc(v.address)}</p>` : ''}
                    <div class="bk-linkrow">
                        ${v.web ? extLink(v.web, hostOf(v.web)) : ''}
                        ${v.name ? `<a href="${webSearch(q)}" target="_blank" rel="noopener">Hledat na webu</a>` : ''}
                        ${v.name ? `<a href="https://mapy.cz/zakladni?q=${encodeURIComponent(q)}" target="_blank" rel="noopener">Najít na Mapy.cz</a>` : ''}
                    </div>
                    <ol class="bk-gigs">${[...up, ...past].map((g) => gigHtml(g)).join('')}</ol>
                </div>`;
            })
            .join('');
        return `<div class="bk-detail-body">
            <div>
                <h2>${esc(t.city)}</h2>
                <p class="bk-sub">${n_(venues.length, 'venue')} bez profilu klubu na Bandzone${t.region ? ` · kraj ${esc(t.region)}` : ''}</p>
                <div class="bk-pills">${kmPill(t)}</div>
                <div class="bk-linkrow">${routeLinks(t)}</div>
            </div>
            <section class="bk-card bk-booking">
                <h3>Jak zastihnout pořadatele</h3>
                <p class="bk-note">Tyhle podniky nemají profil klubu. Zkuste web pořadatele nebo podniku, zeptejte se kapel, které tam hrály (kontakty mají na Bandzone), nebo vyhledejte název podniku.</p>
                <p class="bk-note">Špendlík označuje střed města, ne podnik.</p>
            </section>
            ${foundSection('town', t)}
            ${emailCard('town', t)}
                ${outreachCard('town', t)}
            ${promotersSection(venues.flatMap((v) => v.gigs))}
            ${blocks}
        </div>`;
    }

    /** Stav, historie kontaktů a formulář „zapsat kontakt“ pro klub / festival / město. */
    function outreachCard(kind, item) {
        const rec = recOf(kind, item);
        const stage = stageOf(rec);
        const last = lastReach(rec);
        const log = [...(rec?.log || [])].sort((a, b) => b.d.localeCompare(a.d) || b.id.localeCompare(a.id));

        const chips = [['', 'Nezpracované'], ...STATUSES.map((s) => [s, STAGE_LABEL[s]])]
            .map(([s, label]) => `<button type="button" class="chip bk-chip st-chip st-${s || 'none'}" data-status="${s}" aria-pressed="${(rec?.status || '') === s}">${esc(label)}</button>`)
            .join('');

        let hint = '';
        if (!rec) hint = '<p class="bk-note">Označte <b>Oslovit</b> a místo se objeví na našem seznamu. Nebo rovnou zapište kontakt, až se ozvete.</p>';
        else if (rec.status === 'contacted' && last) {
            const left = FOLLOW_UP_DAYS - daysAgo(last.d);
            hint = `<p class="bk-note">Čekáme na odpověď. Připomenout se ${left > 0 ? `za ${n_(left, 'day')}` : 'teď'}, pokud se neozvou.</p>`;
        }

        const entries = log
            .map(
                (e) => `<li class="bk-log-entry${e.how === 'reply' ? ' reply' : ''}">
                    <div class="bk-log-head"><b>${esc(logDate(e.d))}</b><span class="bk-log-how" title="${esc(`${METHOD_LABEL[e.how] || e.how}${e.to ? ` · ${e.to}` : ''}`)}">${esc(METHOD_LABEL[e.how] || e.how)}${e.to ? ` · ${esc(e.to)}` : ''}</span><span class="bk-log-ago">${esc(agoText(e.d))}${e.by && e.by !== 'import' ? ` · ${esc(e.by)}` : ''}</span><button type="button" class="bk-log-del" data-del="${esc(e.id)}" title="Smazat záznam" aria-label="Smazat záznam z ${esc(logDate(e.d))}">×</button></div>
                    ${e.note ? `<div class="bk-log-note">${esc(e.note)}</div>` : ''}</li>`,
            )
            .join('');

        const form = `<form class="bk-log-form" id="bk-log-form" autocomplete="off">
                <div class="bk-log-row">
                    <input type="date" name="d" value="${todayIso()}" required aria-label="Datum">
                    <select name="how" aria-label="Jak">
                        <optgroup label="Ozvali jsme se my">${METHODS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</optgroup>
                        <optgroup label="Ozvali se oni"><option value="reply">Odpověděli</option></optgroup>
                    </select>
                </div>
                <input type="text" name="to" list="bk-log-to" placeholder="S kým / na jakou adresu (nepovinné)" aria-label="S kým">
                <datalist id="bk-log-to">${contactOptions(kind, item).map((v) => `<option value="${esc(v)}"></option>`).join('')}</datalist>
                <textarea name="note" rows="2" placeholder="Poznámka: co jsme poslali nebo se ptali, co odpověděli" aria-label="Poznámka"></textarea>
                <div><button type="submit" class="btn btn-rust btn-sm">Zapsat kontakt</button></div>
            </form>`;

        return `<section class="bk-card bk-outreach" id="bk-outreach">
                <div class="bk-card-head"><h3>Oslovení</h3>${rec?.by ? `<span class="bk-meta">naposledy upravil ${esc(rec.by)}</span>` : ''}</div>
                <div class="chips bk-status-chips" role="group" aria-label="Stav">${chips}</div>
                ${hint}
                ${entries ? `<ol class="bk-log" aria-label="Historie kontaktů">${entries}</ol>` : ''}
                ${log.length ? `<details class="bk-log-more"><summary>+ Zapsat další kontakt</summary>${form}</details>` : form}
            </section>`;
    }

    // ---------- propojení s našimi kluby a koncerty ----------
    const ourClubs = () => loadClubs().catch(() => []);

    function clubSuggestions(clubs, kind, item) {
        const name = fold(kind === 'town' ? item.city : item.name).replace(/\b(klub|club|music|bar|festival|fest|20\d\d)\b/g, '').trim();
        const city = fold(item.city);
        if (name.length < 3) return [];
        const scored = [];
        for (const c of clubs) {
            const cn = fold(c.name);
            let s = 0;
            if (cn === name) s += 10;
            else if (cn.includes(name) || (cn.length >= 4 && name.includes(cn))) s += 6;
            else {
                const words = name.split(/\W+/).filter((w) => w.length >= 4);
                if (words.some((w) => cn.includes(w))) s += 3;
            }
            if (s && city && fold(c.city) === city) s += 4;
            if (s >= 6) scored.push([s, c]);
        }
        return scored.sort((a, b) => b[0] - a[0]).slice(0, 3).map(([, c]) => c);
    }

    /** Karta „Náš klub“: propojení, koncerty, nový koncert, založení klubu z místa. */
    async function fillOurClub() {
        const el = $('#bk-ours', root);
        if (!el || !selected) return;
        const { kind, item } = selected;
        const key = keyOf(kind, item);
        const clubs = await ourClubs();
        if ($('#bk-ours', root) !== el) return; // mezitím jiný detail
        const linked = LINKS[key] && clubs.find((c) => +c.id === LINKS[key]);
        if (linked) {
            const played = +linked.concert_count;
            el.innerHTML = `<div class="bk-card-head"><h3>Náš klub</h3><button type="button" class="bk-link" data-ours="unlink">Zrušit propojení</button></div>
                <p><b>${esc(linked.name)}</b> <span class="bk-meta">${esc(linked.city || '')}</span></p>
                <p class="bk-note">${played ? `Hráli jsme tu ${played}× · naposledy ${esc(fmtFull(linked.last_concert.slice(0, 10)))}` : 'Zatím jsme tu nehráli.'}${linked.next_concert ? ` · <b>příště ${esc(fmtFull(linked.next_concert.slice(0, 10)))}</b>` : ''}</p>
                <div class="bk-linkrow"><button type="button" class="btn btn-rust btn-sm" data-ours="concert">+ Koncert</button><button type="button" class="btn btn-ghost btn-sm" data-ours="edit">Upravit klub</button></div>`;
            return;
        }
        const sugg = clubSuggestions(clubs, kind, item);
        const options = clubs
            .slice()
            .sort((a, b) => a.name.localeCompare(b.name, 'cs'))
            .map((c) => `<option value="${c.id}">${esc(c.name)} — ${esc(c.city || '')}</option>`)
            .join('');
        el.innerHTML = `<div class="bk-card-head"><h3>Náš klub</h3></div>
            <p class="bk-note">Propojte s klubem z naší administrace: uvidíte tu naše koncerty a jedním klikem zapíšete další.</p>
            ${sugg.length ? `<div class="bk-linkrow">${sugg.map((c) => `<button type="button" class="btn btn-ghost btn-sm" data-ours="link" data-club="${c.id}">Propojit: ${esc(c.name)}${c.city ? ` (${esc(c.city)})` : ''}</button>`).join('')}</div>` : ''}
            <div class="bk-link-pick"><select id="bk-ours-pick" aria-label="Náš klub"><option value="">— vybrat klub —</option>${options}</select><button type="button" class="btn btn-ghost btn-sm" data-ours="link-pick">Propojit</button></div>
            <div class="bk-linkrow"><button type="button" class="btn btn-ghost btn-sm" data-ours="create">+ Založit jako náš klub</button></div>
            <p class="bk-note"><button type="button" class="bk-link" data-ours="matcher">Propojit všechny naše kluby najednou…</button></p>`;
    }

    async function setLink(kind, item, clubId) {
        const key = keyOf(kind, item);
        try {
            const res = await api('booking_link', { key, club_id: clubId || 0 });
            if (res.club_id) LINKS[key] = res.club_id;
            else delete LINKS[key];
            toast(res.club_id ? 'Propojeno s naším klubem.' : 'Propojení zrušeno.');
            refresh({ recalc: false });
        } catch (err) {
            toast(err.message, 'error');
        }
    }

    /** Údaje pro nový klub v administraci z místa v bookingu. */
    function clubDraft(kind, item) {
        const www = (item.links || []).find((l) => l.type === 'www' || l.type === 'web')?.url || item.orgs?.find((o) => o.web)?.web || '';
        const street = (item.address || '').split(',')[0].trim();
        return {
            name: kind === 'town' ? item.city : item.name,
            city: item.city || '',
            street: street && fold(street) !== fold(item.city) ? street : '',
            website: www,
            gps: item.approx ? '' : `${(+item.lat).toFixed(6)}, ${(+item.lng).toFixed(6)}`,
            is_festival: kind === 'festival' ? 1 : 0,
        };
    }

    function createOurClub(kind, item, then) {
        openClub(clubDraft(kind, item), {
            afterSave: async (id) => {
                await setLink(kind, item, id);
                if (then) then(id);
            },
        });
    }

    async function newConcert(kind, item) {
        const id = LINKS[keyOf(kind, item)];
        if (id) return openConcert({ club_id: id });
        createOurClub(kind, item, (clubId) => openConcert({ club_id: clubId }));
    }

    function offerConcert(kind, item) {
        offer(`${kind === 'festival' ? item.name : item.name} je domluveno. Zapsat koncert?`, {
            label: 'Zapsat koncert',
            run: () => newConcert(kind, item),
        });
    }

    // ---------- „Propojit kluby“: ke každému našemu klubu najde místo ze scraperů ----------
    function kmBetween(lat1, lng1, lat2, lng2) {
        const rad = Math.PI / 180;
        const dLat = (lat2 - lat1) * rad;
        const dLng = (lng2 - lng1) * rad;
        const a = Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLng / 2) ** 2;
        return 6371 * 2 * Math.asin(Math.sqrt(a));
    }

    const stem = (t) => (t.length > 6 ? t.slice(0, 6) : t); // „pivovar“ i „pivovaru“
    // Obecná slova v názvech: samotná shoda v nich nestačí („Klub“ × „Klub“).
    const GENERIC = new Set(
        'klub club music musik hudebni hudba bar pub restaurant restaurace hospoda hostinec pivnice pivovar kavarna cafe caffe kulturni dum domu centrum sal stage scena open air festival fest rock blues jazz folk live u na v ve a and the of pod nad za pri mestsky mestske letni leto den dny pout slavnosti sport areal amfiteatr namesti park zahrada kd mks'
            .split(' ')
            .map(stem),
    );
    // „Praha 9 – Klánovice“ → „praha“, „Mariánské Lázně-Hamrníky“ → „marianske lazne“
    const cityKey = (c) => fold(c).replace(/\s*[-–,(].*$/, '').replace(/\s+\d+$/, '').trim();

    function nameTokens(name, city) {
        const cityT = new Set(fold(city).split(/[^a-z0-9]+/).filter(Boolean).map(stem));
        const all = fold(name)
            .split(/[^a-z0-9]+/)
            .filter((t) => t && !/^(19|20)\d\d$/.test(t) && !/^\d{1,2}$/.test(t) && t.length >= 2)
            .map(stem);
        let toks = all.filter((t) => !cityT.has(t));
        if (!toks.length) toks = all; // název je jen město
        return [...new Set(toks)].map((t) => ({ s: t, w: GENERIC.has(t) ? 0.3 : 1 }));
    }

    function nameScore(A, B) {
        const as = new Set(A.map((t) => t.s));
        const bs = new Set(B.map((t) => t.s));
        let ca = 0, ta = 0, cb = 0, tb = 0, strong = false;
        for (const t of A) {
            ta += t.w;
            if (bs.has(t.s)) {
                ca += t.w;
                if (t.w === 1) strong = true;
            }
        }
        for (const t of B) {
            tb += t.w;
            if (as.has(t.s)) cb += t.w;
        }
        if (!ta || !tb) return null;
        const ra = ca / ta, rb = cb / tb;
        if (!strong && !(ra === 1 && rb === 1)) return null; // jen obecná slova: jen při úplné shodě
        return { max: Math.max(ra, rb), avg: (ra + rb) / 2 };
    }

    let matchIdx = null;
    let matchIdxData = null;
    /** Slovo → místa (kluby a festivaly), postaví se jednou na import. */
    function matchIndex() {
        if (matchIdxData === DATA) return matchIdx;
        matchIdx = new Map();
        for (const [kind, list] of [['club', DATA.clubs], ['festival', DATA.festivals]]) {
            for (const item of list) {
                const p = { kind, item, key: keyOf(kind, item), toks: nameTokens(item.name, item.city), city: cityKey(item.city) };
                for (const t of p.toks) {
                    if (!matchIdx.has(t.s)) matchIdx.set(t.s, []);
                    matchIdx.get(t.s).push(p);
                }
            }
        }
        matchIdxData = DATA;
        return matchIdx;
    }

    function placeKm(gps, item) {
        return gps && item.lat != null ? kmBetween(gps[0], gps[1], +item.lat, +item.lng) : null;
    }

    /** Návrhy pro náš klub: název (max 6) + GPS (max 3) + město (2) + druh (1). */
    function candidatesFor(club, taken) {
        const idx = matchIndex();
        const A = nameTokens(club.name, club.city);
        const strong = A.filter((t) => t.w === 1);
        const pool = new Set();
        for (const t of strong.length ? strong : A) for (const p of idx.get(t.s) || []) pool.add(p);
        const gps = parseGps(club.gps);
        const city = cityKey(club.city);
        const out = [];
        for (const p of pool) {
            if (taken.has(p.key)) continue;
            const ns = nameScore(A, p.toks);
            if (!ns) continue;
            const generic = !p.toks.some((t) => t.w === 1 && A.some((a) => a.s === t.s)); // „KD“ × „KD Bezdružice“
            let score = 4 * ns.max + 2 * ns.avg;
            const km = placeKm(gps, p.item);
            if (km != null) {
                if (p.item.approx) score += km < 10 ? 0.5 : km > 40 ? -4 : 0;
                else score += km < 0.3 ? 3 : km < 1 ? 2 : km < 5 ? 0.5 : km < 15 ? -1 : km < 40 ? -2.5 : -4;
            }
            const sameCity = !!city && p.city === city;
            if (sameCity) score += 2;
            else if (city && p.city && km == null) score -= 1;
            score += (p.kind === 'festival') === !!+club.is_festival ? 1 : -0.5;
            if (generic && !sameCity && !(km != null && km < 1)) continue;
            if (score >= 5) out.push({ ...p, score, km, sameCity, full: ns.max === 1 });
        }
        out.sort((a, b) => b.score - a.score);
        const [top, second] = out;
        const sure = !!top && top.full && top.score >= 9 && (top.sameCity || (top.km != null && top.km < 1)) && (!second || top.score - second.score >= 2);
        return { list: out.slice(0, 4), sure };
    }

    function searchPlaces(q, taken, gps) {
        const f = fold(q.trim());
        if (f.length < 2) return [];
        const out = [];
        for (const [kind, list] of [['club', DATA.clubs], ['festival', DATA.festivals]]) {
            for (const item of list) {
                const key = keyOf(kind, item);
                if (taken.has(key)) continue;
                const i = fold(`${item.name} ${item.city || ''}`).indexOf(f);
                if (i >= 0) out.push({ kind, item, key, km: placeKm(gps, item), score: i === 0 ? 1 : 0 });
            }
        }
        return out.sort((a, b) => b.score - a.score || (a.km ?? 999) - (b.km ?? 999)).slice(0, 6);
    }

    const matchKm = (km) => (km == null ? '' : km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(km < 10 ? 1 : 0).replace('.', ',')} km`);

    function candLabel(p) {
        const it = p.item;
        const bits = [it.city, p.kind === 'festival' ? `festival${it.start ? ` ${fmtShort(it.start)}` : ''}` : 'klub', matchKm(p.km)].filter(Boolean);
        return `<b>${esc(it.name)}</b> <span class="bk-meta">${esc(bits.join(' · '))}</span>`;
    }

    function candList(c, list, m) {
        const id = +c.id;
        if (!list.length) return '<p class="bk-note">Žádný návrh. Zkuste místo vyhledat.</p>';
        const chosen = list.some((p) => p.key === m.pick[id]) ? m.pick[id] : list[0].key;
        return list
            .map(
                (p) => `<label class="bk-match-cand"><input type="radio" name="m-${id}" value="${esc(p.key)}" ${p.key === chosen ? 'checked' : ''}>
                    <span>${candLabel(p)}</span>
                    <a href="#/booking/${p.kind}/${encodeURIComponent(p.item.id)}" class="bk-meta" data-m="map">na mapě</a></label>`,
            )
            .join('');
    }

    function matchRow(c, x, m) {
        const played = +c.all_concerts;
        const meta = [c.city, played ? `koncertů: ${played}` : 'bez koncertů', +c.is_active ? '' : 'neaktivní', +c.is_festival ? 'festival' : ''].filter(Boolean).join(' · ');
        return `<li class="bk-match-row${x.sure ? ' sure' : ''}" data-club="${c.id}">
            <div class="bk-match-ours"><b>${esc(c.name)}</b>${x.sure ? ' <span class="bk-tag bk-sure">jisté</span>' : ''}<span class="bk-meta">${esc(meta)}</span></div>
            <div class="bk-match-cands">
                <div class="bk-match-cands-list">${candList(c, x.list, m)}</div>
                <input type="search" class="bk-match-search" data-search="${c.id}" placeholder="Hledat jiné místo…" value="${esc(m.extraQ[c.id] || '')}" aria-label="Hledat místo pro ${esc(c.name)}">
            </div>
            <div class="bk-match-act">
                <button type="button" class="btn btn-dark btn-sm" data-m="link" ${x.list.length ? '' : 'disabled'}>Propojit</button>
                <button type="button" class="bk-link" data-m="none">Nemá protějšek</button>
            </div>
        </li>`;
    }

    function linkedRow(c, keys) {
        const places = keys.map((k) => {
            const [kind, pid] = splitKey(k);
            const it = INDEX[kind]?.get(pid);
            const label = it ? (kind === 'town' ? it.city : it.name) : `${k} (není v posledním importu)`;
            return `<a href="#/booking/${kind}/${encodeURIComponent(pid)}" data-m="map">${esc(label)}</a> <button type="button" class="bk-link" data-m="unlink" data-key="${esc(k)}">zrušit</button>`;
        });
        return `<li><b>${esc(c.name)}</b> <span class="bk-meta">${esc(c.city || '')}</span> → ${places.join(', ')}</li>`;
    }

    function drawMatcher(box, m) {
        const byClub = new Map();
        for (const [key, id] of Object.entries(LINKS)) {
            if (!byClub.has(id)) byClub.set(id, []);
            byClub.get(id).push(key);
        }
        const taken = new Set(Object.keys(LINKS));
        const q = fold(m.q.trim());
        const rows = [], linked = [], none = [];
        let inactive = 0;
        for (const c of m.clubs) {
            const id = +c.id;
            if (q && !fold(`${c.name} ${c.city || ''}`).includes(q)) continue;
            if (byClub.has(id)) linked.push([c, byClub.get(id)]);
            else if (NO_MATCH.has(id)) none.push(c);
            else if (!+c.is_active && !m.inactive) inactive++;
            else rows.push([c, m.extra[id] ? { list: m.extra[id], sure: false } : candidatesFor(c, taken)]);
        }
        // Dva naše kluby se stejným jistým místem (např. „Highway 61“ dvakrát): rozhodne člověk.
        const tops = new Map();
        for (const [, x] of rows) if (x.sure) tops.set(x.list[0].key, (tops.get(x.list[0].key) || 0) + 1);
        for (const [, x] of rows) if (x.sure && tops.get(x.list[0].key) > 1) x.sure = false;
        const rank = (x) => (x.sure ? 0 : x.list.length ? 1 : 2);
        rows.sort((a, b) => rank(a[1]) - rank(b[1]) || (b[1].list[0]?.score || 0) - (a[1].list[0]?.score || 0) || +b[0].all_concerts - +a[0].all_concerts);
        const sure = rows.filter(([, x]) => x.sure);
        m.sure = sure.map(([c, x]) => ({ key: x.list[0].key, club_id: +c.id }));
        const open = new Set($$('details[open]', box).map((d) => d.dataset.sec));
        const body = box.closest('.modal-body');
        const scroll = body?.scrollTop;
        box.innerHTML = `
            <p class="bk-note">Ke každému našemu klubu hledá místo ze scraperů podle názvu, města a GPS. „Jisté“ sedí názvem i polohou. Propojené místo má na mapě štítek „náš“ a v detailu jde rovnou zapsat koncert.</p>
            <div class="bk-match-bar">
                <input type="search" id="bk-match-q" placeholder="Hledat náš klub" value="${esc(m.q)}" aria-label="Hledat náš klub">
                <label class="check"><input type="checkbox" id="bk-match-inactive" ${m.inactive ? 'checked' : ''}> i neaktivní${inactive ? ` (${inactive})` : ''}</label>
                <button type="button" class="btn btn-rust btn-sm" data-m="all" ${sure.length ? '' : 'disabled'}>Propojit všechny jisté (${sure.length})</button>
            </div>
            <p class="bk-match-msg" role="status">${esc(m.msg || '')}</p>
            <p class="bk-label">K propojení ${rows.length} · propojeno ${linked.length} · bez protějšku ${none.length}</p>
            ${rows.length ? `<ol class="bk-match-list">${rows.map(([c, x]) => matchRow(c, x, m)).join('')}</ol>` : '<p class="bk-note">Nic dalšího k propojení.</p>'}
            ${linked.length ? `<details class="bk-match-more" data-sec="linked" ${open.has('linked') ? 'open' : ''}><summary>Propojené (${linked.length})</summary><ul>${linked.map(([c, keys]) => linkedRow(c, keys)).join('')}</ul></details>` : ''}
            ${none.length ? `<details class="bk-match-more" data-sec="none" ${open.has('none') ? 'open' : ''}><summary>Bez protějšku (${none.length})</summary><ul>${none.map((c) => `<li><b>${esc(c.name)}</b> <span class="bk-meta">${esc(c.city || '')}</span> <button type="button" class="bk-link" data-m="unnone" data-club="${c.id}">vrátit do seznamu</button></li>`).join('')}</ul></details>` : ''}`;
        if (body && scroll != null) body.scrollTop = scroll;
    }

    async function onMatchClick(e, box, m) {
        const b = e.target.closest('[data-m]');
        if (!b) return;
        const act = b.dataset.m;
        if (act === 'map') return modal.close(true); // odkaz pak otevře místo na mapě
        const row = b.closest('[data-club]');
        const id = +(b.dataset.club || row?.dataset.club || 0);
        b.disabled = true;
        try {
            if (act === 'all') {
                const items = m.sure;
                const res = await api('booking_link_many', { items });
                for (const [k, v] of Object.entries(res.links)) LINKS[k] = +v;
                m.msg = `Propojeno: ${n_(items.length, 'club')}.`;
            } else if (act === 'link') {
                const key = $(`input[name="m-${id}"]:checked`, row)?.value;
                if (!key) return;
                const res = await api('booking_link', { key, club_id: id });
                LINKS[key] = res.club_id;
                delete m.extra[id];
                delete m.extraQ[id];
                m.msg = `Propojeno: ${$('.bk-match-ours b', row).textContent}.`;
            } else if (act === 'unlink') {
                await api('booking_link', { key: b.dataset.key, club_id: 0 });
                delete LINKS[b.dataset.key];
                m.msg = 'Propojení zrušeno.';
            } else if (act === 'none' || act === 'unnone') {
                const res = await api('booking_no_match', { club_id: id, on: act === 'none' });
                NO_MATCH = new Set(res.noMatch);
                m.msg = act === 'none' ? 'Přesunuto mezi kluby bez protějšku.' : 'Vráceno do seznamu.';
            }
            drawMatcher(box, m);
        } catch (err) {
            m.msg = err.message;
            const msg = $('.bk-match-msg', box);
            if (msg) msg.textContent = err.message;
        } finally {
            b.disabled = false;
        }
    }

    function onMatchInput(e, box, m) {
        const t = e.target;
        if (t.id === 'bk-match-q') {
            clearTimeout(m.timer);
            m.timer = setTimeout(() => {
                m.q = t.value;
                drawMatcher(box, m);
                const el = $('#bk-match-q', box);
                el.focus();
                el.setSelectionRange(el.value.length, el.value.length);
            }, 200);
        } else if (t.dataset.search) {
            clearTimeout(m.timer);
            m.timer = setTimeout(() => {
                const id = +t.dataset.search;
                const c = m.clubs.find((x) => +x.id === id);
                const row = t.closest('[data-club]');
                const taken = new Set(Object.keys(LINKS));
                m.extraQ[id] = t.value;
                const list = t.value.trim() ? searchPlaces(t.value, taken, parseGps(c.gps)) : candidatesFor(c, taken).list;
                if (t.value.trim()) m.extra[id] = list;
                else delete m.extra[id];
                delete m.pick[id];
                $('.bk-match-cands-list', row).innerHTML = candList(c, list, m);
                $('[data-m="link"]', row).disabled = !list.length;
            }, 200);
        }
    }

    async function openMatcher() {
        await ensureData();
        if (!DATA) return toast('Booking zatím nemá data ze scraperů.', 'error');
        let clubs;
        try {
            clubs = await loadClubs(true);
        } catch (err) {
            return toast(err.message, 'error');
        }
        const m = { clubs, q: '', inactive: false, pick: {}, extra: {}, extraQ: {}, sure: [], msg: '', timer: 0 };
        modal.open({ title: 'Propojit kluby', submitLabel: 'Hotovo', body: '<div class="bk-match" id="bk-match"></div>', onSubmit: async () => modal.close(true) });
        const dlg = $('#modal');
        dlg.classList.add('modal-wide');
        dlg.addEventListener(
            'close',
            () => {
                dlg.classList.remove('modal-wide');
                clearTimeout(m.timer);
                if (map) refresh({ recalc: false });
                if (selected && map) fillOurClub();
            },
            { once: true },
        );
        const box = $('#bk-match');
        drawMatcher(box, m);
        box.addEventListener('click', (e) => onMatchClick(e, box, m));
        box.addEventListener('input', (e) => onMatchInput(e, box, m));
        box.addEventListener('change', (e) => {
            if (e.target.id === 'bk-match-inactive') {
                m.inactive = e.target.checked;
                drawMatcher(box, m);
            } else if (e.target.name?.startsWith('m-')) m.pick[e.target.name.slice(2)] = e.target.value;
        });
    }

    // ---------- detail: otevření a zavření ----------
    function renderDetail() {
        const { kind, item } = selected;
        const rec = recOf(kind, item);
        const reach = reachText(rec, { ago: false });
        const top = rec
            ? `<button type="button" class="btn btn-ghost btn-sm" id="bk-jump" title="K oslovení">${tagHtml(rec)}${reach ? ` <span class="bk-jump-sub">${esc(reach)}</span>` : ''}</button>`
            : '<button type="button" class="btn btn-rust btn-sm" id="bk-mark">☆ Oslovit</button>';
        const scroll = $('#bk-scroll', root).scrollTop;
        $('#bk-detail', root).innerHTML = `
            <div class="bk-detail-top">
                <button type="button" class="btn btn-ghost btn-sm" id="bk-back">← Zpět na seznam</button>
                ${top}
            </div>
            ${kind === 'club' ? clubDetail(item) : kind === 'festival' ? festDetail(item) : townDetail(item)}`;
        $('#bk-scroll', root).scrollTop = scroll;
        // CSP nepovoluje inline style: šířky pruhů přes CSSOM
        $$('.bk-bar-fill', root).forEach((b) => (b.style.width = `${b.dataset.w}%`));
        fillOurClub();
    }

    const collectionFor = (kind) => (kind === 'club' ? DATA.clubs : kind === 'festival' ? DATA.festivals : DATA.towns);

    function select(kind, item, { pan = true, updateHash = true } = {}) {
        if (!selected) listScroll = $('#bk-scroll', root).scrollTop;
        if (selected && selected.item !== item) hideOffer();
        selected = { kind, item };
        $('#bk-scroll', root).scrollTop = 0;
        renderDetail();
        $('#bk-controls', root).hidden = true;
        $('#bk-results', root).hidden = true;
        $('#bk-detail', root).hidden = false;
        $('#bk-scroll', root).scrollTop = 0;
        drawSelectionRing();
        if (pan) map.flyTo([item.lat, item.lng], Math.max(map.getZoom(), kind === 'town' ? 11 : 14), { duration: 0.6 });
        if (updateHash) history.replaceState(null, '', `#/booking/${kind}/${encodeURIComponent(item.id)}`);
    }

    function closeDetail() {
        selected = null;
        hideOffer();
        $('#bk-detail', root).hidden = true;
        $('#bk-controls', root).hidden = false;
        $('#bk-results', root).hidden = false;
        drawSelectionRing();
        renderList();
        $('#bk-scroll', root).scrollTop = listScroll;
        history.replaceState(null, '', '#/booking');
    }

    function selectFromHash() {
        const m = /^#\/booking\/(club|town|festival)\/(.+)$/.exec(location.hash);
        if (!m) return false;
        const item = INDEX[m[1]].get(decodeURIComponent(m[2]));
        if (item) select(m[1], item, { updateHash: false });
        return !!item;
    }

    // ---------- akce ----------
    function hideOffer() {
        if (offerToast) offerToast.remove();
        offerToast = null;
    }

    /** Hláška s jedním tlačítkem (zůstane, dokud se nepoužije nebo nezavře). */
    function offer(msg, action) {
        hideOffer();
        const el = document.createElement('div');
        el.className = 'toast bk-offer';
        const text = Object.assign(document.createElement('span'), { textContent: msg });
        const go = Object.assign(document.createElement('button'), { type: 'button', className: 'btn btn-rust btn-sm', textContent: action.label });
        go.addEventListener('click', () => {
            hideOffer();
            action.run();
        });
        const x = Object.assign(document.createElement('button'), { type: 'button', className: 'bk-offer-x', textContent: '×', title: 'Zavřít' });
        x.setAttribute('aria-label', 'Zavřít');
        x.addEventListener('click', hideOffer);
        el.append(text, go, x);
        $('#toasts').append(el);
        offerToast = el;
        setTimeout(() => el === offerToast && hideOffer(), 180_000);
    }

    // ---------- kontextové menu: stav oslovení pravým tlačítkem na mapě i v seznamu ----------
    function hideCtx({ restoreFocus = false } = {}) {
        if (!ctxMenu) return;
        const { el, returnTo } = ctxMenu;
        ctxMenu = null;
        el.remove();
        document.removeEventListener('pointerdown', onCtxOutside, true);
        window.removeEventListener('scroll', onCtxScroll, true);
        window.removeEventListener('resize', onCtxScroll);
        window.removeEventListener('blur', onCtxScroll);
        if (restoreFocus && returnTo?.isConnected) returnTo.focus();
    }
    const onCtxOutside = (e) => ctxMenu && !ctxMenu.el.contains(e.target) && hideCtx();
    const onCtxScroll = (e) => ctxMenu && !(e?.target instanceof Node && ctxMenu.el.contains(e.target)) && hideCtx();

    function showCtx(x, y, kind, item, returnTo = null) {
        hideCtx();
        const current = recOf(kind, item)?.status || '';
        const el = document.createElement('div');
        el.className = 'bk-ctx';
        el.setAttribute('role', 'menu');
        el.setAttribute('aria-label', 'Oslovení');
        const title = kind === 'town' ? item.city : item.name;
        el.innerHTML = `
            <div class="bk-ctx-head">${esc(title)}<small>Oslovení</small></div>
            ${[['', 'Nezpracované'], ...STATUSES.map((s) => [s, STAGE_LABEL[s]])]
                .map(
                    ([s, label]) =>
                        `<button type="button" role="menuitemradio" class="bk-ctx-item st-${s || 'none'}" data-ctx-status="${s}" aria-checked="${current === s}"><span class="bk-ctx-dot"></span>${esc(label)}</button>`,
                )
                .join('')}
            <div class="bk-ctx-sep" role="separator"></div>
            <button type="button" role="menuitem" class="bk-ctx-item" data-ctx-open>Otevřít detail</button>`;
        el.addEventListener('click', (e) => {
            const b = e.target.closest('button');
            if (!b) return;
            hideCtx();
            if ('ctxOpen' in b.dataset) return select(kind, item);
            const status = b.dataset.ctxStatus;
            if (status === current) return;
            setStatus(kind, item, status)
                .then(() => {
                    if (recOf(kind, item)?.status === status || (!status && !recOf(kind, item))) toast(status ? `${title}: ${STAGE_LABEL[status]}` : `${title}: odebráno ze seznamu`);
                })
                .catch(() => {});
        });
        el.addEventListener('contextmenu', (e) => e.preventDefault());
        el.addEventListener('keydown', (e) => {
            const items = $$('button', el);
            const i = items.indexOf(document.activeElement);
            if (e.key === 'Escape' || e.key === 'Tab') {
                e.preventDefault();
                e.stopPropagation(); // Escape nesmí zavřít i detail
                hideCtx({ restoreFocus: true });
            } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
            } else if (e.key === 'Home' || e.key === 'End') {
                e.preventDefault();
                items[e.key === 'Home' ? 0 : items.length - 1].focus();
            }
        });
        document.body.append(el);
        // CSP nepovoluje inline style: pozice přes CSSOM, menu se nesmí vejít mimo okno
        const r = el.getBoundingClientRect();
        el.style.left = `${Math.max(4, Math.min(x, window.innerWidth - r.width - 4))}px`;
        el.style.top = `${Math.max(4, y + r.height > window.innerHeight - 4 ? y - r.height : y)}px`;
        ctxMenu = { el, returnTo };
        document.addEventListener('pointerdown', onCtxOutside, true);
        window.addEventListener('scroll', onCtxScroll, true);
        window.addEventListener('resize', onCtxScroll);
        window.addEventListener('blur', onCtxScroll);
        (el.querySelector('[aria-checked="true"]') || el.querySelector('button')).focus({ preventScroll: true });
    }

    function onMarkerContext(e, kind, item) {
        L.DomEvent.preventDefault(e.originalEvent);
        L.DomEvent.stopPropagation(e);
        e.target.closeTooltip();
        showCtx(e.originalEvent.clientX, e.originalEvent.clientY, kind, item);
    }

    /** Po kliknutí na e-mail nebo telefon (nebo zkopírování adresy) nabídne zapsat kontakt. */
    function offerLog(how, to) {
        const { kind, item } = selected;
        offer(how === 'facebook' ? 'Text je ve schránce, vložte ho do zprávy. Odesláno?' : how === 'email' ? `Poslali jste e-mail na ${to}?` : `Volali jste ${to}?`, {
            label: 'Zapsat',
            run: () => logContact(kind, item, { d: todayIso(), how, to }).then(() => toast('Zapsáno. Poznámku přidáte v „Zapsat další kontakt“.')),
        });
    }

    /** Synchronně: jde použít v kliknutí na odkaz do nového okna (stránka pak ztratí fokus a clipboard API selže). */
    function copySync(text) {
        const ta = Object.assign(document.createElement('textarea'), { value: text });
        document.body.append(ta);
        ta.select();
        const ok = document.execCommand('copy');
        ta.remove();
        return ok;
    }

    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch {
            return copySync(text);
        }
    }

    function downloadCsv(header, rows, name) {
        const cell = (v) => {
            const s = String(v ?? '');
            return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
        };
        // Středníky + BOM, ať český Excel otevře rovnou do sloupců.
        const csv = '\ufeff' + [header, ...rows].map((r) => r.map(cell).join(';')).join('\r\n');
        const a = Object.assign(document.createElement('a'), {
            href: URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' })),
            download: `booking-${name}-${ASOF}.csv`,
        });
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }

    const OUTREACH_COLS = ['Stav oslovení', 'Naposledy osloveno', 'Jak', 'Historie kontaktů'];
    const KM_COL = `Km ${HOME.from} (vzdušnou čarou)`;
    function outreachCols(kind, item) {
        const rec = recOf(kind, item);
        const last = lastReach(rec);
        return [rec ? STAGE_LABEL[stageOf(rec)] : '', last?.d || '', last ? METHOD_LABEL[last.how] || last.how : '', logText(rec)];
    }

    function exportOutreachCsv() {
        const link = (c, ...types) => (c.links || []).find((l) => types.includes(l.type))?.url || '';
        const header = ['Druh', 'Název', 'Město', 'Kraj', KM_COL, 'Stav', 'Naposledy osloveno', 'Jak', 'S kým', 'Dní od kontaktu', 'Kontaktů', 'Odpovědí', 'E-maily', 'Telefony', 'Web', 'Historie kontaktů', 'Odkaz'];
        const app = location.origin + location.pathname;
        const rows = currentRows.map(([kind, it]) => {
            const rec = recOf(kind, it);
            const last = lastReach(rec);
            const phones = kind === 'club' ? it.phones || [] : kind === 'festival' ? (it.orgs || []).map((o) => o.phone).filter(Boolean) : [];
            const web = kind === 'club' ? link(it, 'www', 'web') : kind === 'festival' ? it.orgs?.find((o) => o.web)?.web : it.venues.find((v) => v.web)?.web;
            return [
                { club: 'Klub', festival: 'Festival', town: 'Další podniky' }[kind], kind === 'town' ? it.city : it.name, it.city, it.region, Math.round(it._km),
                STAGE_LABEL[stageOf(rec)], last?.d, last ? METHOD_LABEL[last.how] : '', last?.to, last ? daysAgo(last.d) : '',
                (rec.log || []).filter((e) => e.how !== 'reply').length, (rec.log || []).filter((e) => e.how === 'reply').length,
                emailsOf(kind, it).join(', '), phones.join(', '), web, logText(rec), `${app}#/booking/${kind}/${encodeURIComponent(it.id)}`,
            ];
        });
        downloadCsv(header, rows, STAGE_LABEL[state.outreach] ? `osloveni-${state.outreach}` : 'osloveni');
        toast(`Export: ${n_(rows.length, 'place')}`);
    }

    function exportFestivalsCsv() {
        const fests = currentRows.filter(([k]) => k === 'festival').map(([, f]) => f);
        const header = ['Festival', 'Začátek', 'Konec', 'Město', 'Kraj', KM_COL, 'Místo', 'Pořadatel', 'E-mail pořadatele', 'Telefon pořadatele', 'Web pořadatele', 'Dřívější ročníky', 'Známých kapel', 'Line-up', 'Žánry', 'Odkazy promotérů', 'Všechny e-maily', 'Záznamy', ...OUTREACH_COLS];
        const rows = fests.map((f) => {
            const o = f.orgs?.[0] || {};
            return [
                f.name, f.start, f.end || f.start, f.city, f.region, Math.round(f._km), f.club ? INDEX.club.get(f.club)?.name : f.venue,
                o.name, o.email, o.phone, o.web, (f.years || []).join(', '), f.bands.length, f.bands.map((b) => b[0]).join(', '),
                [...new Set(f.gigs.flatMap((g) => g.g || []))].map((i) => DATA.genres[i]).join(', '),
                promoterHosts(f.gigs).map(([, { url }]) => url).join(' '), gigEmails(f.gigs).join(', '),
                f.gigs.map((g) => g.u || `https://bandzone.cz/akce/${g.id}`).join(' '), ...outreachCols('festival', f),
            ];
        });
        downloadCsv(header, rows, 'festivaly');
        toast(`Export: ${n_(fests.length, 'fest')}`);
    }

    function exportCsv() {
        if (state.tab === 'outreach' && STAGE_LABEL[state.outreach]) return exportOutreachCsv();
        if (state.tab === 'fests') return exportFestivalsCsv();
        const clubs = currentRows.filter(([kind]) => kind === 'club').map(([, c]) => c);
        const link = (c, ...types) => (c.links || []).find((l) => types.includes(l.type))?.url || '';
        const header = ['Název', 'Město', 'Kraj', KM_COL, 'E-mail', 'Telefon', 'Web', 'Facebook', 'Instagram', 'Kapacita', `Akce ${windowLabel()}`, 'Chystané akce', 'Poslední akce', 'Příští akce', 'Žánry', 'Adresa', 'Bandzone', ...OUTREACH_COLS, 'Lat', 'Lng'];
        const rows = clubs.map((c) => {
            const genres = new Map();
            for (const g of c.gigs || []) for (const i of g.g || []) genres.set(DATA.genres[i], (genres.get(DATA.genres[i]) || 0) + 1);
            return [
                c.name, c.city, c.region, Math.round(c._km), (c.emails || []).join(', '), (c.phones || []).join(', '), link(c, 'www', 'web'), link(c, 'facebook'), link(c, 'instagram'),
                capacityOf(c), c._a.past, c._a.upcoming, c._a.last, c._a.next, [...genres].sort((a, b) => b[1] - a[1]).map(([g]) => g).join(', '),
                c.address, `https://bandzone.cz/klub/${c.id}`, ...outreachCols('club', c), c.lat, c.lng,
            ];
        });
        downloadCsv(header, rows, 'kluby');
        toast(`Export: ${n_(clubs.length, 'club')}`);
    }

    async function copyEmails() {
        const emails = [...new Set(currentRows.flatMap(([kind, it]) => emailsOf(kind, it)))];
        if (!emails.length) return toast('V seznamu nejsou žádné e-maily.');
        if (await copyText(emails.join(', '))) toast(`Zkopírováno: ${n_(emails.length, 'email')}`);
    }

    // ---------- import a token ----------
    function openImport() {
        const imp = DATA?.import;
        modal.open({
            title: 'Import dat ze scraperů',
            submitLabel: 'Zavřít',
            body: `<div class="bk-import">
                <p>${imp ? `Poslední import ${esc(imp.at || '')}, data k <b>${esc(fmtFull(ASOF))}</b>: ${n_(DATA.clubs.length, 'club')}, ${n_(DATA.festivals.length, 'fest')}, ${n_(DATA.towns.length, 'town')}.` : 'Zatím žádná data.'}</p>
                <p>Scrapery běží lokálně ve složce <code>admin/booking/</code> repozitáře:</p>
                <pre>cd admin/booking
npm install            # jen poprvé
npm run update         # stáhne a sestaví data (poprvé ~1 h)
npm run push           # nahraje je sem</pre>
                <p><code>npm run push</code> potřebuje token v souboru <code>admin/booking/.env</code> jako <code>BOOKING_TOKEN=…</code>.
                ${TOKEN_SET ? 'Token už existuje; nový ten starý zneplatní.' : 'Token zatím není.'}</p>
                <p><button type="button" class="btn btn-dark btn-sm" id="bk-token-new">Vygenerovat nový token</button></p>
                <div id="bk-token-out"></div>
            </div>`,
            onSubmit: async () => modal.close(true),
        });
        $('#bk-token-new').addEventListener('click', async (e) => {
            if (TOKEN_SET && !confirm('Vygenerovat nový token? Starý přestane fungovat.')) return;
            e.target.disabled = true;
            try {
                const { token } = await api('booking_token_new', {});
                TOKEN_SET = true;
                $('#bk-token-out').innerHTML = `<p class="bk-note">Zkopírujte teď, znovu se už neukáže:</p><pre class="bk-token">BOOKING_TOKEN=${esc(token)}</pre>${copyBtn(`BOOKING_TOKEN=${token}`)}`;
                $('#bk-token-out .bk-copy').addEventListener('click', async (ev) => (await copyText(ev.target.dataset.copy)) && toast('Zkopírováno.'));
            } catch (err) {
                modal.error(err.message);
            } finally {
                e.target.disabled = false;
            }
        });
    }

    // ---------- ovládání ----------
    function syncControls() {
        $('#bk-f-contact').checked = state.contact;
        $('#bk-f-inactive').checked = state.inactive;
        $('#bk-f-drive').checked = state.drive;
        // Zavřený výběr žánru musí i tak prozradit, že nějaký filtr platí.
        const gs = $('#bk-genre-sum');
        gs.textContent = state.genres.length ? state.genres.join(', ') : 'všechny';
        gs.classList.toggle('on', state.genres.length > 0);
        $$('#bk-genre-chips .chip').forEach((b) => {
            const g = b.dataset.genre;
            b.setAttribute('aria-pressed', String(g ? state.genres.includes(g) : state.genres.length === 0));
        });
    }

    function refresh({ recalc = true } = {}) {
        if (!root || !map) return;
        if (recalc) recompute();
        savePrefs();
        syncControls();
        drawMarkers();
        if (selected) renderDetail();
        else renderList();
    }

    function fitToOutreach() {
        if (!state.outreach || state.outreach === 'none') return;
        const q = fold(state.q.trim());
        const pts = [...DATA.clubs.filter((c) => clubVisible(c, q)), ...DATA.towns.filter((t) => townVisible(t, q)), ...DATA.festivals.filter((f) => festVisible(f, q))].map((it) => [it.lat, it.lng]);
        if (pts.length) map.fitBounds(pts, { padding: [40, 40], maxZoom: 13 });
        else toast(`S aktuálními filtry nic ve stavu „${STAGE_LABEL[state.outreach]}“.`);
    }

    function bindControls() {
        $('#bk-range-note').textContent = `Všechny akce a festivaly od ${fmtFull(DATA.from)} a vše ohlášené dopředu.`;
        $('#bk-genre-chips').innerHTML =
            '<button type="button" class="chip bk-chip" data-genre="">Vše</button>' +
            DATA.genres.map((g) => `<button type="button" class="chip bk-chip${/underground/i.test(g) ? ' focus' : ''}" data-genre="${esc(g)}">${esc(g)}</button>`).join('');
        state.genres = state.genres.filter((g) => DATA.genres.includes(g));

        $('#bk-genre-chips').addEventListener('click', (e) => {
            const b = e.target.closest('.chip');
            if (!b) return;
            const g = b.dataset.genre;
            if (!g) state.genres = [];
            else state.genres = state.genres.includes(g) ? state.genres.filter((x) => x !== g) : [...state.genres, g];
            refresh();
        });
        const onCheck = (id, key, recalc = false) =>
            $(id).addEventListener('change', (e) => {
                state[key] = e.target.checked;
                refresh({ recalc });
            });
        onCheck('#bk-f-contact', 'contact');
        onCheck('#bk-f-inactive', 'inactive');
        $('#bk-f-drive').addEventListener('change', (e) => {
            state.drive = e.target.checked;
            savePrefs();
            drawDrive();
        });
        if (!(state.outreach in OUTREACH_FILTER_LABEL)) state.outreach = '';
        $('#bk-stage-chips').addEventListener('click', (e) => {
            const b = e.target.closest('[data-stage]');
            if (!b) return;
            state.outreach = b.dataset.stage && state.outreach !== b.dataset.stage ? b.dataset.stage : '';
            refresh({ recalc: false });
            // Místa v jednom stavu bývají po celé republice: ukázat je, ne jen výřez mapy.
            fitToOutreach();
        });
        let t;
        $('#bk-f-q').addEventListener('input', (e) => {
            clearTimeout(t);
            t = setTimeout(() => {
                state.q = e.target.value;
                refresh({ recalc: false });
            }, 150);
        });
        $('.bk-tabs', root).addEventListener('click', (e) => {
            const b = e.target.closest('button[data-tab]');
            if (!b) return;
            state.tab = b.dataset.tab;
            refresh({ recalc: false });
        });
        $('#bk-list').addEventListener('click', (e) => {
            const goto = e.target.closest('[data-goto-tab]');
            if (goto) {
                state.tab = goto.dataset.gotoTab;
                return refresh({ recalc: false });
            }
            const b = e.target.closest('.bk-row');
            if (!b) return;
            const [kind, item] = currentRows[Number(b.dataset.i)];
            select(kind, item);
        });
        $('#bk-list').addEventListener('contextmenu', (e) => {
            const b = e.target.closest('.bk-row');
            if (!b) return;
            e.preventDefault();
            const [kind, item] = currentRows[Number(b.dataset.i)];
            // Z klávesnice (klávesa Menu, Shift+F10) nemá událost polohu myši: menu pod řádkem.
            const r = b.getBoundingClientRect();
            const mouse = e.button === 2 && (e.clientX || e.clientY);
            showCtx(mouse ? e.clientX : r.left + 24, mouse ? e.clientY : r.bottom, kind, item, b);
        });
        $('#bk-csv').addEventListener('click', exportCsv);
        $('#bk-copy').addEventListener('click', copyEmails);
        $('#bk-import').addEventListener('click', openImport);
        $('#bk-match-open').addEventListener('click', openMatcher);

        const detail = $('#bk-detail');
        detail.addEventListener('click', async (e) => {
            if (e.target.closest('#bk-back')) return closeDetail();
            if (e.target.closest('#bk-mark')) return setStatus(selected.kind, selected.item, 'todo').catch(() => {});
            if (e.target.closest('#bk-jump')) return $('#bk-outreach')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            const status = e.target.closest('[data-status]');
            if (status) return setStatus(selected.kind, selected.item, status.dataset.status).catch(() => {});
            const del = e.target.closest('[data-del]');
            if (del) return deleteLogEntry(selected.kind, selected.item, del.dataset.del).catch(() => {});
            if (e.target.closest('[data-email]')) return editEmail(selected.kind, selected.item);
            const ours = e.target.closest('[data-ours]');
            if (ours) {
                const { kind, item } = selected;
                const act = ours.dataset.ours;
                if (act === 'link') return setLink(kind, item, +ours.dataset.club);
                if (act === 'link-pick') {
                    const v = +$('#bk-ours-pick').value;
                    return v ? setLink(kind, item, v) : toast('Vyberte klub.', 'error');
                }
                if (act === 'unlink') return confirm('Zrušit propojení s naším klubem?') && setLink(kind, item, 0);
                if (act === 'create') return createOurClub(kind, item);
                if (act === 'matcher') return openMatcher();
                if (act === 'concert') return newConcert(kind, item);
                if (act === 'edit') {
                    const club = (await ourClubs()).find((c) => +c.id === LINKS[keyOf(kind, item)]);
                    return club && openClub(club);
                }
            }
            const fb = e.target.closest('[data-fb]');
            if (fb) {
                const { kind, item } = selected;
                if (!copySync(facebookText(kdeOf(kind, recOf(kind, item) || {}, item), kind === 'town' ? item.city : item.name))) return toast('Text se nepodařilo zkopírovat, najdete ho v Messagingu.', 'error');
                return offerLog('facebook', fb.dataset.fb);
            }
            // Klik na e-mail nebo telefon: nabídne zapsat kontakt (odkaz se otevře i tak).
            const contact = e.target.closest('a[href^="mailto:"], a[href^="tel:"]');
            if (contact) {
                const email = contact.protocol === 'mailto:';
                return offerLog(email ? 'email' : 'phone', email ? decodeURIComponent(contact.href.slice(7)) : contact.textContent.trim());
            }
            const open = e.target.closest('[data-open]');
            if (open) {
                const [kind, id] = splitKey(open.dataset.open);
                const item = collectionFor(kind).find((x) => x.id === id);
                if (item) select(kind, item);
                return;
            }
            const copy = e.target.closest('[data-copy]');
            if (copy && (await copyText(copy.dataset.copy))) {
                const addr = copy.dataset.copy;
                if (/@/.test(addr)) {
                    const { kind, item } = selected;
                    offer(`Zkopírováno: ${addr}`, { label: 'Zapsat jako e-mail', run: () => logContact(kind, item, { d: todayIso(), how: 'email', to: addr }).then(() => toast('Zapsáno.')) });
                } else toast('Zkopírováno.');
            }
        });
        detail.addEventListener('change', (e) => {
            // Výběr adresy v „S kým“ zvolí i způsob kontaktu.
            if (e.target.name !== 'to') return;
            const how = e.target.form.elements.how;
            if (/@/.test(e.target.value)) how.value = 'email';
            else if (isFacebook(e.target.value)) how.value = 'facebook';
            else if (/^\+?[\d\s/-]{6,}$/.test(e.target.value)) how.value = 'phone';
        });
        detail.addEventListener('submit', (e) => {
            if (e.target.id !== 'bk-log-form') return;
            e.preventDefault();
            const f = new FormData(e.target);
            const entry = { d: f.get('d') || todayIso(), how: f.get('how') };
            const to = f.get('to').trim();
            const note = f.get('note').trim();
            if (to) entry.to = to;
            if (note) entry.note = note;
            const btn = $('button[type=submit]', e.target);
            btn.disabled = true;
            logContact(selected.kind, selected.item, entry)
                .then(() => toast(entry.how === 'reply' ? 'Odpověď zapsána.' : 'Kontakt zapsán.'))
                .catch(() => (btn.disabled = false));
        });
    }

    function onKey(e) {
        // Escape ve formuláři nesmí zahodit rozepsaný text; v otevřeném modalu ho řeší modal.
        if (e.key === 'Escape' && selected && !e.target.closest('input, textarea, select') && !$('#modal').open) closeDetail();
    }

    // ---------- načtení dat ----------
    async function ensureData(force = false) {
        if (DATA && !force) return;
        if (loading && !force) return loading;
        loading = (async () => {
            const [data, out] = await Promise.all([api('booking_data'), api('booking_outreach')]);
            OUT = out.records || {};
            LINKS = out.links || {};
            TEMPLATE = out.template || TEMPLATE;
            TOKEN_SET = !!out.tokenSet;
            EMAILS = out.emails || {};
            NO_MATCH = new Set(out.noMatch || []);
            if (data.empty) {
                DATA = null;
                return;
            }
            DATA = { ...data.meta, clubs: data.clubs, festivals: data.festivals || [], towns: data.towns, import: data.import };
            ASOF = DATA.asOf;
            INDEX = Object.fromEntries(['club', 'festival', 'town'].map((k) => [k, new Map(collectionFor(k).map((x) => [x.id, x]))]));
            for (const it of [...DATA.clubs, ...DATA.festivals, ...DATA.towns]) it._km = kmFromHome(it.lat, it.lng);
            await relinkOutreach();
        })();
        try {
            await loading;
        } finally {
            loading = null;
        }
    }

    // ---------- pohled #/booking ----------
    const LAYOUT = `
        <div class="bk">
            <aside class="bk-panel" aria-label="Místa">
                <div class="bk-scroll" id="bk-scroll">
                    <section class="bk-controls" id="bk-controls">
                        <div class="bk-head"><h1>Booking</h1><span class="bk-head-btns"><button type="button" class="btn btn-ghost btn-sm" id="bk-match-open">Propojit kluby</button><button type="button" class="btn btn-ghost btn-sm" id="bk-import">Import…</button></span></div>
                        <p class="bk-label" id="bk-range-note"></p>
                        <details class="bk-field bk-genre">
                            <summary class="bk-label">Žánr: <span id="bk-genre-sum"></span></summary>
                            <p class="bk-genre-note">Počítají se jen akce těchto žánrů.</p>
                            <div class="chips" id="bk-genre-chips"></div>
                        </details>
                        <input id="bk-f-q" class="search" type="search" placeholder="Hledat klub, podnik nebo město" aria-label="Hledat">
                        <div class="bk-toggles">
                            <label class="check"><input type="checkbox" id="bk-f-contact"> Kluby s e-mailem nebo telefonem</label>
                            <label class="check"><input type="checkbox" id="bk-f-inactive"> Ukázat kluby bez akcí</label>
                            <label class="check"><input type="checkbox" id="bk-f-drive"> Dojezd autem z Plzně (1–4 h)</label>
                        </div>
                        <details class="bk-legend-wrap"><summary>Legenda</summary>
                            <ul class="bk-legend">
                                <li><span class="bk-dot none"></span>nezpracované</li>
                                ${STAGES.map(([st, label]) => `<li><span class="bk-dot st-${st}"></span>${esc(label)}</li>`).join('')}
                                <li><span class="bk-dot none"></span>klub (větší = víc akcí)</li>
                                <li><span class="bk-dot town none"></span>další podniky (město)</li>
                                <li><span class="bk-flag none">${FLAG_SVG('currentColor', 'var(--bk-panel)')}</span>festival</li>
                            </ul>
                        </details>
                    </section>

                    <section class="bk-results" id="bk-results">
                        <div class="bk-tabs" role="tablist">
                            <button type="button" role="tab" data-tab="clubs">Kluby <span class="n" id="bk-n-clubs"></span></button>
                            <button type="button" role="tab" data-tab="fests">Festivaly <span class="n" id="bk-n-fests"></span></button>
                            <button type="button" role="tab" data-tab="towns" title="Podniky bez profilu klubu">Další <span class="n" id="bk-n-towns"></span></button>
                            <button type="button" role="tab" data-tab="outreach" title="Kluby, festivaly i další podniky dohromady">Vše <span class="n" id="bk-n-out"></span></button>
                        </div>
                        <div class="bk-status"><div class="chips bk-stage-chips" id="bk-stage-chips" role="group" aria-label="Filtr podle stavu"></div></div>
                        <div class="bk-results-bar">
                            <span id="bk-summary"></span>
                            <div class="bk-actions">
                                <button type="button" class="btn btn-ghost btn-sm" id="bk-copy" title="Zkopírovat všechny e-maily ze seznamu">E-maily</button>
                                <button type="button" class="btn btn-ghost btn-sm" id="bk-csv" title="Stáhnout seznam jako CSV (Excel)">CSV</button>
                            </div>
                        </div>
                        <ol class="bk-list" id="bk-list"></ol>
                    </section>

                    <section class="bk-detail" id="bk-detail" hidden></section>
                </div>
                <footer class="bk-foot" id="bk-foot"></footer>
            </aside>
            <div id="bk-map" class="bk-map" aria-label="Mapa"></div>
        </div>`;

    function setTopbarHeight() {
        const h = $('.topbar')?.offsetHeight || 0;
        document.documentElement.style.setProperty('--topbar-h', `${h}px`);
        map?.invalidateSize();
    }

    async function mount(el) {
        root = el;
        root.innerHTML = '<p class="loading">Načítám data bookingu…</p>';
        await ensureData();
        if (root !== el) return;
        if (!DATA) {
            root.innerHTML = `<div class="bk-nodata paper"><h2>Booking zatím nemá data</h2>
                <p>Scrapery běží lokálně ve složce <code>admin/booking/</code>. Vygenerujte token, uložte ho do <code>admin/booking/.env</code> a spusťte <code>npm run push</code>.</p>
                <p><button type="button" class="btn btn-rust" id="bk-import">Import a token…</button></p></div>`;
            $('#bk-import').addEventListener('click', openImport);
            return unmount;
        }
        root.innerHTML = LAYOUT;
        setTopbarHeight();
        window.addEventListener('resize', setTopbarHeight);
        document.addEventListener('keydown', onKey);

        map = L.map('bk-map', { preferCanvas: true, zoomControl: true, minZoom: 6 }).setView([49.8, 15.5], 7);
        L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
            maxZoom: 19,
            // Admin posílá Referrer-Policy: same-origin, OSM ale dlaždice bez Refereru blokuje.
            // Pošle se jen doména webu, nikdy cesta /admin/.
            referrerPolicy: 'strict-origin',
            attribution: '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> · data <a href="https://bandzone.cz/kluby.html" target="_blank" rel="noopener">bandzone.cz</a>',
        }).addTo(map);
        markerLayer = L.layerGroup().addTo(map);
        // Časy autem do karet míst; samotná pásma se kreslí, jen když je zapnete.
        loadDrive().then(() => {
            drawDrive();
            if (selected) renderDetail();
        });

        const totalGigs = DATA.clubs.reduce((n, c) => n + (c.gigs?.length || 0), 0) + DATA.towns.reduce((n, t) => n + townGigs(t).length, 0);
        $('#bk-foot').innerHTML = `Zdroje: <a href="https://bandzone.cz/kluby.html" target="_blank" rel="noopener">bandzone.cz</a>, <a href="https://www.kudyznudy.cz/kalendar-akci/festivaly" target="_blank" rel="noopener">Kudy z nudy</a>, <a href="https://plzenskahudba.cz" target="_blank" rel="noopener">plzenskahudba.cz</a> · data k ${esc(fmtFull(ASOF))} · ${n_(DATA.clubs.length, 'club')} · ${n_(DATA.festivals.length, 'fest')} · ${n_(totalGigs, 'gig')}`;

        bindControls();
        recompute();
        syncControls();
        drawMarkers();
        renderList();
        map.on('moveend', () => {
            if (!selected) renderList();
        });
        map.on('movestart zoomstart', () => hideCtx());
        selectFromHash();
        ourClubs(); // načíst dopředu pro kartu „Náš klub“
        return unmount;
    }

    /** Změna hashe uvnitř #/booking (zpět/vpřed) a návrat po uložení koncertu či klubu. */
    async function onRoute() {
        if (!map || !DATA) return;
        const m = /^#\/booking\/(club|town|festival)\/(.+)$/.exec(location.hash);
        if (!m) {
            if (selected) closeDetail();
            return;
        }
        const item = INDEX[m[1]].get(decodeURIComponent(m[2]));
        if (!item) return;
        // stejné místo (např. po uložení koncertu): jen překreslit, mapou nehýbat
        if (selected?.item === item) renderDetail();
        else select(m[1], item, { updateHash: false });
    }

    function unmount() {
        hideOffer();
        hideCtx();
        window.removeEventListener('resize', setTopbarHeight);
        document.removeEventListener('keydown', onKey);
        if (map) map.remove();
        map = markerLayer = selectionRing = driveLayer = driveLegend = null;
        selected = null;
        root = null;
    }

    // ---------- pohled #/messaging ----------
    /** Název festivalu bez roku, čísla ročníku a úvodního „Festival“. */
    const cleanName = (n) =>
        n
            .replace(/\s*\(?20\d\d\)?\s*$/, '')
            .replace(/\s+(vol\.?\s*\d+\.?|[IVXL]+\.)\s*$/i, '')
            .replace(/^(\d+|[IVXL]+)\.\s*/, '')
            .replace(/^(hudební\s+)?festival\s+/i, '')
            .trim();

    // malý markdown: odstavce, odrážky „- “, **tučně**, *kurzíva*, holé odkazy
    function inline(s) {
        return esc(s)
            .replace(/\*\*(.+?)\*\*/g, '<b>$1</b>')
            .replace(/\*(.+?)\*/g, '<i>$1</i>')
            .replace(/(https?:\/\/[^\s<]+)/g, '<a href="$1" target="_blank" rel="noopener">$1</a>');
    }
    function mdToHtml(md) {
        return md
            .trim()
            .split(/\n\s*\n/)
            .map((b) => {
                const lines = b.split('\n');
                const items = lines.filter((l) => /^\s*-\s+/.test(l));
                const rest = lines.filter((l) => !/^\s*-\s+/.test(l));
                let html = rest.length ? `<p>${rest.map(inline).join('<br>')}</p>` : '';
                if (items.length) html += `<ul>${items.map((l) => `<li>${inline(l.replace(/^\s*-\s+/, ''))}</li>`).join('')}</ul>`;
                return html;
            })
            .join('\n');
    }
    const mdToText = (md) => md.trim().replace(/\*\*(.+?)\*\*/g, '$1').replace(/\*(.+?)\*/g, '$1');

    /**
     * Komu psát (stejně jako dřív outreach-mail.js): ručně zadaná adresa, nebo dohledaný
     * pořadatel/booking. Ostatní adresy (obecní úřad, profil klubu…) jsou jen návrh u „Bez adresy“.
     */
    function recipientOf(key, rec) {
        if (rec.mailTo) return { to: rec.mailTo, src: 'ručně zadaná' };
        if (EMAILS[key]) return { to: EMAILS[key].email, src: 'opravený e-mail místa' };
        const found = rec.found?.emails?.find((e) => e.type === 'organiser' || e.type === 'booking');
        if (found) return { to: found.email, src: `dohledaná (${found.type})` };
        return { to: '', src: '' };
    }

    /** Holá adresa z návrhu (stejné pořadí jako suggestionOf). */
    const suggestedEmail = (rec, item, kind) => rec.found?.emails?.[0]?.email || (item && emailsOf(kind, item)[0]) || '';

    /** Hledání kontaktu na Googlu: ten na rozdíl od scraperů vidí i facebookové stránky akcí. */
    function googleUrl(rec, item, kind, name) {
        const city = rec.city || item?.city || '';
        const q = [cleanName(name), fold(name).includes(fold(city)) ? '' : city, kind === 'festival' ? 'pořadatel' : '', 'kontakt e-mail'].filter(Boolean).join(' ');
        return `https://www.google.com/search?q=${encodeURIComponent(q)}`;
    }

    function suggestionOf(rec, item, kind) {
        const any = rec.found?.emails?.[0];
        if (any) return `${any.email} (${any.type || 'dohledaná'})`;
        const e = item && emailsOf(kind, item)[0];
        return e ? `${e} (${kind === 'club' ? 'profil klubu' : 'z dat'})` : '';
    }

    function kdeOf(kind, rec, item) {
        if (rec.mailKde) return rec.mailKde;
        const name = item ? (kind === 'town' ? item.city : item.name) : rec.name;
        if (kind === 'club') return `v klubu ${name}`;
        if (kind === 'festival') return `na festivalu ${cleanName(name)}`;
        return 'u vás';
    }

    function buildMails() {
        const mails = [];
        const social = []; // bez adresy pořadatele, ale s Facebookem
        const skipped = [];
        const missing = [];
        for (const [key, rec] of Object.entries(OUT)) {
            if (rec.status !== 'todo') continue;
            const [kind, id] = splitKey(key);
            const item = INDEX?.[kind]?.get(id) || null;
            if (isLeftover(kind, id, rec)) continue;
            const name = rec.name || (item && (item.name || item.city)) || key;
            if (rec.mailSkip) {
                skipped.push({ key, kind, rec, name });
                continue;
            }
            const { to, src } = recipientOf(key, rec);
            const kde = kdeOf(kind, rec, item);
            const fill = (s) => s.replaceAll('{{kde}}', kde).replaceAll('{{name}}', name);
            const entry = { key, kind, rec, item, name, to, src, kde, hint: to ? '' : suggestionOf(rec, item, kind), suggest: to ? '' : suggestedEmail(rec, item, kind), google: to ? '' : googleUrl(rec, item, kind, name), subject: fill(TEMPLATE.subject), body: fill(TEMPLATE.body) };
            if (!to) entry.fb = facebookOf(kind, item, rec);
            if (entry.fb) entry.fbText = facebookText(kde, name);
            (to ? mails : entry.fb ? social : missing).push(entry);
        }
        const byName = (a, b) => a.name.localeCompare(b.name, 'cs');
        return { mails: mails.sort(byName), social: social.sort(byName), skipped: skipped.sort(byName), missing: missing.sort(byName) };
    }

    async function mountMessaging(el) {
        root = null;
        el.innerHTML = '<p class="loading">Načítám…</p>';
        await ensureData();
        const draw = () => {
            const { mails, social, skipped, missing } = buildMails();
            const open = new Set($$('details[data-key][open]', el).map((d) => d.dataset.key));
            el.innerHTML = `
                <div class="page-head"><div><h1>Messaging</h1><span class="rule"></span></div>
                    <div class="toolbar">
                        <a class="btn btn-ghost" href="#/booking">Mapa bookingu</a>
                        ${social.length ? `<button type="button" class="btn btn-ghost" id="em-to-fb">${ICONS.fb} Jen Facebook (${social.length})</button>` : ''}
                        ${mails.length ? '<button class="btn btn-rust" id="em-copy-all">Kopírovat adresy</button>' : ''}
                    </div></div>
                <div class="grid grid-2 bk-mail-grid">
                    <section class="paper">
                        <h2>Šablona</h2>
                        <form id="em-tpl" class="fields">
                            ${field('Předmět', `<input name="subject" required maxlength="250" value="${esc(TEMPLATE.subject)}">`, { full: true, required: true })}
                            ${field('Text', `<textarea name="body" required rows="16">${esc(TEMPLATE.body)}</textarea>`, { full: true, required: true, help: '<code>{{kde}}</code> = „v klubu X“ / „na festivalu Y“ (u každého místa jde přepsat), <code>{{name}}</code> = název. Odstavce oddělte prázdným řádkem; <code>**tučně**</code>, <code>*kurzíva*</code>, řádky začínající „- “ jsou odrážky.' })}
                            ${field('Zpráva na Facebook', `<textarea name="fb" rows="12" class="bk-fb-tpl">${esc(TEMPLATE.fb || FB_DEFAULT)}</textarea>`, { full: true, help: 'Kratší text pro místa, která mají jen Facebook. Zástupky fungují stejně, tučné a kurzíva ne. Prázdné = výchozí text.' })}
                            <div class="field full"><button class="btn btn-dark" type="submit">Uložit šablonu</button></div>
                        </form>
                    </section>
                    <div class="bk-mail-col">
                    <section class="paper">
                        <div class="paper-head"><h2>E-mailem (${mails.length})</h2><span class="eyebrow">stav „Oslovit“ s adresou</span></div>
                        <p class="bk-note">Nic se neodesílá samo. „Napsat“ otevře e-mail v poštovním programu, po odeslání klikněte „Odesláno“: zapíše se kontakt a místo přejde do stavu „Osloveno“.</p>
                        ${mails.length ? `<ul class="bk-mails">${mails.map((m) => `
                            <li><details data-key="${esc(m.key)}" ${open.has(m.key) ? 'open' : ''}>
                                <summary><span class="bk-mail-main"><b>${esc(m.name)}</b><span class="bk-meta">${esc(m.to)} · ${esc(m.src)}</span></span>
                                    <span class="bk-mail-acts">
                                        <a class="btn btn-ghost btn-sm" href="mailto:${encodeURIComponent(m.to)}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(mdToText(m.body))}">Napsat</a>
                                        <button type="button" class="btn btn-rust btn-sm" data-sent="${esc(m.key)}">Odesláno</button>
                                    </span></summary>
                                <div class="bk-mail-body">
                                    <p class="bk-meta"><b>Předmět:</b> ${esc(m.subject)}</p>
                                    <div class="bk-mail-preview">${mdToHtml(m.body)}</div>
                                    <div class="bk-linkrow">
                                        <button type="button" class="btn btn-ghost btn-sm" data-copy-text="${esc(m.key)}">Kopírovat text</button>
                                        <button type="button" class="btn btn-ghost btn-sm" data-edit="${esc(m.key)}">Adresa a oslovení…</button>
                                        ${m.item ? `<a class="btn btn-ghost btn-sm" href="#/booking/${m.kind}/${encodeURIComponent(m.item.id)}">Na mapě</a>` : ''}
                                    </div>
                                </div>
                            </details></li>`).join('')}</ul>` : '<p class="empty">Nikdo ve stavu „Oslovit“ s e-mailovou adresou.</p>'}
                        ${missing.length ? `<h3 class="bk-mail-h3">Bez adresy (${missing.length})</h3><ul class="bk-mails bk-mails-plain">${missing.map((m) => `<li><span class="bk-mail-main">${m.item ? `<a class="bk-link" href="#/booking/${m.kind}/${encodeURIComponent(m.item.id)}" title="Otevřít v bookingu"><b>${esc(m.name)}</b></a>` : `<b>${esc(m.name)}</b>`}${m.hint ? `<span class="bk-meta">návrh: ${esc(m.hint)}</span>` : ''}</span><span class="bk-mail-acts"><a class="btn btn-ghost btn-sm" href="${esc(m.google)}" target="_blank" rel="noopener">Google</a>${m.suggest ? `<button type="button" class="btn btn-ghost btn-sm" data-use="${esc(m.key)}" title="Použít ${esc(m.suggest)}">Použít návrh</button>` : ''}<button type="button" class="btn btn-ghost btn-sm" data-edit="${esc(m.key)}">Zadat adresu…</button></span></li>`).join('')}</ul>` : ''}
                        ${skipped.length ? `<h3 class="bk-mail-h3">Vynechané (${skipped.length})</h3><ul class="bk-mails bk-mails-plain">${skipped.map((m) => `<li><span class="bk-mail-main"><b>${esc(m.name)}</b><span class="bk-meta">${esc(m.rec.mailSkip)}</span></span><button type="button" class="btn btn-ghost btn-sm" data-edit="${esc(m.key)}">Upravit…</button></li>`).join('')}</ul>` : ''}
                    </section>
                    ${social.length ? `<section class="paper" id="em-fb">
                        <div class="paper-head"><h2>${ICONS.fb} Přes Facebook (${social.length})</h2><span class="eyebrow">bez adresy pořadatele</span></div>
                        <p class="bk-note">„Napsat“ zkopíruje zprávu a otevře Messenger nebo událost. Zprávu tam vložte, odešlete a pak klikněte „Odesláno“.</p>
                        <ul class="bk-mails">${social.map((m) => `
                            <li><details data-key="${esc(m.key)}" ${open.has(m.key) ? 'open' : ''}>
                                <summary><span class="bk-mail-main"><b>${esc(m.name)}</b><span class="bk-meta">${ICONS.fb} ${FB_TYPE[m.fb.type]} · ${esc(readableUrl(m.fb.url))}</span></span>
                                    <span class="bk-mail-acts">
                                        <a class="btn btn-ghost btn-sm" href="${esc(m.fb.open)}" data-fb-open="${esc(m.key)}" target="_blank" rel="noopener">Napsat</a>
                                        <button type="button" class="btn btn-rust btn-sm" data-sent="${esc(m.key)}">Odesláno</button>
                                    </span></summary>
                                <div class="bk-mail-body">
                                    ${FB_HOW[m.fb.type] ? `<p class="bk-note">${FB_HOW[m.fb.type]}</p>` : ''}
                                    ${m.rec.found?.organiser ? `<p class="bk-meta"><b>Pořadatel:</b> ${esc(m.rec.found.organiser)}</p>` : ''}
                                    ${m.rec.found?.note ? `<p class="bk-meta">${esc(m.rec.found.note)}</p>` : ''}
                                    <div class="bk-mail-preview">${mdToHtml(m.fbText)}</div>
                                    ${m.hint ? `<p class="bk-meta">Náhradní e-mail: ${esc(m.hint)}</p>` : ''}
                                    <div class="bk-linkrow">
                                        <button type="button" class="btn btn-ghost btn-sm" data-copy-text="${esc(m.key)}">Kopírovat text</button>
                                        ${m.fb.open !== m.fb.url ? `<a class="btn btn-ghost btn-sm" href="${esc(m.fb.url)}" target="_blank" rel="noopener">Stránka na Facebooku</a>` : ''}
                                        ${m.suggest ? `<button type="button" class="btn btn-ghost btn-sm" data-use="${esc(m.key)}" title="Použít ${esc(m.suggest)}">Psát radši na e-mail</button>` : ''}
                                        <a class="btn btn-ghost btn-sm" href="${esc(m.google)}" target="_blank" rel="noopener">Google</a>
                                        <button type="button" class="btn btn-ghost btn-sm" data-edit="${esc(m.key)}">Adresa a oslovení…</button>
                                        ${m.item ? `<a class="btn btn-ghost btn-sm" href="#/booking/${m.kind}/${encodeURIComponent(m.item.id)}">Na mapě</a>` : ''}
                                    </div>
                                </div>
                            </details></li>`).join('')}</ul>
                    </section>` : ''}
                    </div>
                </div>`;
            return mails;
        };
        let mails = draw();
        const find = (key) => {
            const { mails: m, social } = buildMails();
            return [...m, ...social].find((x) => x.key === key);
        };

        el.onsubmit = async (e) => {
            if (e.target.id !== 'em-tpl') return;
            e.preventDefault();
            const fd = Object.fromEntries(new FormData(e.target));
            try {
                await api('booking_template_save', fd);
                TEMPLATE = { subject: fd.subject.trim(), body: fd.body.trim(), fb: fd.fb.trim() };
                toast('Šablona uložena.');
                mails = draw();
            } catch (err) {
                toast(err.message, 'error');
            }
        };
        el.onclick = async (e) => {
            const t = e.target;
            if (t.closest('#em-copy-all')) {
                const list = [...new Set(mails.map((m) => m.to))];
                if (await copyText(list.join(', '))) toast(`Zkopírováno: ${n_(list.length, 'email')}`);
                return;
            }
            if (t.closest('#em-to-fb')) return $('#em-fb', el)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
            const fbOpen = t.closest('[data-fb-open]');
            if (fbOpen) {
                // Odkaz se otevře sám, tady jen text do schránky (musí být synchronně).
                const m = find(fbOpen.dataset.fbOpen);
                const ok = m && copySync(m.fbText);
                toast(ok ? 'Zpráva je ve schránce, vložte ji na Facebooku.' : 'Text se nepodařilo zkopírovat, použijte „Kopírovat text“.', ok ? undefined : 'error');
                return;
            }
            const sent = t.closest('[data-sent]');
            if (sent) {
                e.preventDefault();
                const m = find(sent.dataset.sent);
                if (!m) return;
                sent.disabled = true;
                try {
                    await recCall('booking_log_add', m.fb ? { key: m.key, d: todayIso(), how: 'facebook', to: m.fb.url.slice(0, 255) } : { key: m.key, d: todayIso(), how: 'email', to: m.to, note: `Předmět: ${m.subject}` });
                    toast(`${m.name}: zapsáno jako osloveno.`);
                    mails = draw();
                } catch {
                    sent.disabled = false;
                }
                return;
            }
            const use = t.closest('[data-use]');
            if (use) {
                const lists = buildMails();
                const m = [...lists.missing, ...lists.social].find((x) => x.key === use.dataset.use);
                if (!m?.suggest) return;
                use.disabled = true;
                try {
                    await recCall('booking_mail_set', { key: m.key, mailTo: m.suggest, mailKde: m.rec.mailKde || '', mailSkip: m.rec.mailSkip || '' });
                    toast(`${m.name}: ${m.suggest}`);
                    mails = draw();
                } catch {
                    use.disabled = false;
                }
                return;
            }
            const ct = t.closest('[data-copy-text]');
            if (ct) {
                const m = find(ct.dataset.copyText);
                if (m && (await copyText(m.fb ? m.fbText : `${m.subject}\n\n${mdToText(m.body)}`))) toast('Text zkopírován.');
                return;
            }
            const ed = t.closest('[data-edit]');
            if (ed) {
                e.preventDefault();
                const key = ed.dataset.edit;
                const rec = OUT[key];
                const [kind, id] = splitKey(key);
                const item = INDEX?.[kind]?.get(id);
                const auto = recipientOf(key, { ...rec, mailTo: null });
                const hint = auto.to ? '' : suggestionOf(rec, item, kind);
                modal.open({
                    title: rec.name || key,
                    body: `<div class="fields">
                        ${field('Komu', `<input name="mailTo" type="email" maxlength="255" value="${esc(rec.mailTo || '')}" placeholder="${esc(auto.to || 'e-mailová adresa')}">`, { full: true, help: auto.to ? `Prázdné = ${esc(auto.to)} (${esc(auto.src)})` : hint ? `Návrh: ${esc(hint)}` : '' })}
                        ${field('Facebook', `<input name="facebook" maxlength="500" value="${esc(rec.found?.facebook || '')}" placeholder="https://www.facebook.com/…">`, { full: true, help: 'Stránka, profil nebo událost pořadatele. Použije se, když není adresa.' })}
                        ${field('Oslovení {{kde}}', `<input name="mailKde" maxlength="255" value="${esc(rec.mailKde || '')}" placeholder="${esc(kdeOf(kind, { ...rec, mailKde: null }, item))}">`, { full: true, help: 'Např. „na Pivních slavnostech Pod vrčeňskou pípou“. Prázdné = výchozí.' })}
                        ${field('Vynechat (důvod)', `<input name="mailSkip" maxlength="255" value="${esc(rec.mailSkip || '')}" placeholder="vyplňte, pokud sem nepsat">`, { full: true })}
                    </div>`,
                    onSubmit: async (v) => {
                        await recCall('booking_mail_set', { key, ...v });
                        modal.close(true);
                        toast('Uloženo.');
                        mails = draw();
                    },
                });
            }
        };
        return () => {
            el.onclick = el.onsubmit = null;
        };
    }

    window.RRBooking = { mount, onRoute, unmount, mountMessaging, openMatcher, reload: () => ensureData(true) };
})();
