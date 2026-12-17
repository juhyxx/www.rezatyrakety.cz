// Polite HTTP helper: one shared rate limit per host, retries with backoff,
// and an on-disk cache so re-runs only fetch what is missing or stale.
import fs from 'node:fs/promises';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
export const DATA_DIR = path.join(ROOT, 'data');
export const CACHE_DIR = path.join(DATA_DIR, 'cache');

export const USER_AGENT = process.env.CLUUBLE_USER_AGENT || 'cluuble/0.1 (personal club map)';

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** Returns an async gate that lets one caller through every `intervalMs`. */
export function rateLimiter(intervalMs) {
  let next = 0;
  return async () => {
    const now = Date.now();
    const wait = Math.max(0, next - now);
    next = Math.max(now, next) + intervalMs;
    if (wait) await sleep(wait);
  };
}

// bandzone.cz robots.txt: "Request-Rate: 1/1s" during the day.
export const bandzoneGate = rateLimiter(Number(process.env.BZ_DELAY_MS ?? 1000));

const hash = (s) => createHash('sha1').update(s).digest('hex').slice(0, 16);

async function fetchWithRetry(url, { gate, headers, type }, attempts = 4) {
  for (let i = 1; ; i++) {
    await gate();
    let retryable = false;
    try {
      const res = await fetch(url, {
        headers: { 'User-Agent': USER_AGENT, 'Accept-Language': 'cs,en;q=0.8', ...headers },
        signal: AbortSignal.timeout(30_000),
      });
      if (!res.ok) {
        retryable = res.status === 429 || res.status >= 500;
        const err = new Error(`HTTP ${res.status} for ${url}`);
        err.status = res.status;
        throw err;
      }
      return type === 'json' ? await res.json() : await res.text();
    } catch (err) {
      // Network failures and timeouts are worth retrying; 4xx are not.
      if (err.name === 'TimeoutError' || (err.name === 'TypeError' && err.cause)) retryable = true;
      if (!retryable || i >= attempts) throw err;
      const backoff = 2000 * 2 ** i;
      console.warn(`  ! ${err.message} — retry ${i}/${attempts - 1} in ${backoff / 1000}s`);
      await sleep(backoff);
    }
  }
}

/**
 * Fetch `url`, serving it from data/cache/<namespace>/<key> if the cached copy
 * is younger than `maxAgeDays`. Returns { body, cached }.
 */
export async function cachedFetch(
  url,
  { namespace, key, maxAgeDays = 7, refresh = false, gate = bandzoneGate, headers = {}, type = 'text' },
) {
  const ext = type === 'json' ? '.json' : '.html';
  const file = path.join(CACHE_DIR, namespace, (key ?? hash(url)).replace(/[^\w.-]+/g, '_') + ext);
  if (!refresh) {
    try {
      const st = await fs.stat(file);
      if (Date.now() - st.mtimeMs < maxAgeDays * 86_400_000) {
        const text = await fs.readFile(file, 'utf8');
        return { body: type === 'json' ? JSON.parse(text) : text, cached: true };
      }
    } catch {
      /* not cached yet */
    }
  }
  const body = await fetchWithRetry(url, { gate, headers, type });
  await fs.mkdir(path.dirname(file), { recursive: true });
  await fs.writeFile(file, type === 'json' ? JSON.stringify(body) : body);
  return { body, cached: false };
}

export async function readJson(file, fallback = undefined) {
  try {
    return JSON.parse(await fs.readFile(file, 'utf8'));
  } catch (err) {
    if (fallback !== undefined && err.code === 'ENOENT') return fallback;
    throw err;
  }
}

export async function writeJson(file, data, pretty = true) {
  await fs.mkdir(path.dirname(file), { recursive: true });
  const tmp = file + '.tmp';
  await fs.writeFile(tmp, JSON.stringify(data, null, pretty ? 1 : 0));
  await fs.rename(tmp, file);
}

/** Minimal CLI flag reader: --name value | --name=value | --flag */
export function arg(name, fallback) {
  const argv = process.argv.slice(2);
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === `--${name}`) {
      const v = argv[i + 1];
      return v === undefined || v.startsWith('--') ? true : v;
    }
    if (argv[i].startsWith(`--${name}=`)) return argv[i].slice(name.length + 3);
  }
  return fallback;
}
