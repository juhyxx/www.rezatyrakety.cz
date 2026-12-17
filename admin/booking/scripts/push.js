#!/usr/bin/env node
// Nahraje data/venues.json (výsledek `npm run build`) do administrace webu.
//
//   npm run push                 kluby, festivaly a města → DB na webu (nahradí předchozí import)
//   npm run push:outreach        jednorázově převede starý seznam z cluuble (data/outreach.json,
//                                found-contacts, email-include/skip/kde, data/legacy/sablona.md);
//                                slučuje, nic na webu nepřepíše
//   … -- --url http://localhost:8080/admin/api.php    jiný server (výchozí: produkce)
//
// Token: v administraci Booking → Import → „Nový token“, uložit do admin/booking/.env:
//   BOOKING_TOKEN=rrb_…
//   BOOKING_URL=https://www.rezatyrakety.cz/admin/api.php   (volitelné)
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, DATA_DIR, arg } from './lib/http.js';

const CHUNK_BYTES = 600_000; // jeden požadavek; hosting může mít malý post_max_size
const CHUNK_MAX = 400;

function loadEnv() {
  const file = path.join(ROOT, '.env');
  if (!fs.existsSync(file)) return;
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*?)\s*$/.exec(line);
    if (m && !(m[1] in process.env)) process.env[m[1]] = m[2].replace(/^(['"])(.*)\1$/, '$2');
  }
}
loadEnv();

const URL_ = arg('url', process.env.BOOKING_URL || 'https://www.rezatyrakety.cz/admin/api.php');
const TOKEN = process.env.BOOKING_TOKEN || '';
if (!TOKEN) {
  console.error('Chybí BOOKING_TOKEN. Vygenerujte ho v administraci (Booking → Import) a uložte do admin/booking/.env.');
  process.exit(1);
}

async function call(action, body) {
  const res = await fetch(`${URL_}?a=${action}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Push-Token': TOKEN },
    body: JSON.stringify(body),
  });
  let data;
  try {
    data = await res.json();
  } catch {
    throw new Error(`${action}: neplatná odpověď serveru (HTTP ${res.status})`);
  }
  if (!res.ok) throw new Error(`${action}: ${data.error || `HTTP ${res.status}`}`);
  return data;
}

const readJson = (name, fallback) => {
  const file = path.join(DATA_DIR, name);
  if (!fs.existsSync(file)) return fallback;
  return JSON.parse(fs.readFileSync(file, 'utf8'));
};

async function pushPlaces() {
  const data = readJson('venues.json', null);
  if (!data) throw new Error('Chybí data/venues.json. Nejdřív `npm run update` (nebo aspoň `npm run build`).');
  const { clubs = [], festivals = [], towns = [], ...meta } = data;
  // fotky klubů (bzmedia.cz) se do administrace nenahrávají
  const places = [
    ...clubs.map(({ image, ...item }) => ({ kind: 'club', item })),
    ...festivals.map((item) => ({ kind: 'festival', item })),
    ...towns.map((item) => ({ kind: 'town', item })),
  ];
  console.log(`${URL_}\n  ${clubs.length} klubů, ${festivals.length} festivalů, ${towns.length} měst (data k ${meta.asOf})`);

  const { import_id } = await call('push_begin', { meta });
  let batch = [];
  let size = 0;
  let sent = 0;
  const flush = async () => {
    if (!batch.length) return;
    await call('push_places', { import_id, places: batch });
    sent += batch.length;
    process.stdout.write(`\r  odesláno ${sent}/${places.length}`);
    batch = [];
    size = 0;
  };
  for (const p of places) {
    const n = JSON.stringify(p).length;
    if (batch.length && (size + n > CHUNK_BYTES || batch.length >= CHUNK_MAX)) await flush();
    batch.push(p);
    size += n;
  }
  await flush();
  const res = await call('push_commit', { import_id, count: places.length });
  console.log(`\n  hotovo: ${res.places} míst na webu`);
}

async function pushOutreach() {
  const records = readJson('outreach.json', {});
  let template = null;
  const tplFile = path.join(DATA_DIR, 'legacy', 'sablona.md');
  if (fs.existsSync(tplFile)) {
    const tpl = fs.readFileSync(tplFile, 'utf8');
    const m = tpl.match(/^subject:\s*(.*)\n/i);
    if (m) template = { subject: m[1].trim(), body: tpl.slice(m[0].length).trim() };
  }
  const body = {
    records,
    found: readJson('found-contacts.json', {}),
    include: readJson('email-include.json', {}),
    skip: readJson('email-skip.json', {}),
    kde: readJson('email-kde.json', {}),
    template,
  };
  console.log(`${URL_}\n  ${Object.keys(records).length} záznamů z data/outreach.json`);
  const res = await call('push_outreach', body);
  console.log(`  nových záznamů ${res.records}, kontaktů ${res.contacts}, e-mailových údajů ${res.mail}${res.template ? ', šablona e-mailu' : ''}${res.skipped ? `, přeskočeno ${res.skipped}` : ''}`);
}

try {
  if (process.argv.includes('--outreach')) await pushOutreach();
  else await pushPlaces();
} catch (err) {
  console.error(`\n${err.message}`);
  process.exit(1);
}
