// ⛔ tipout-v6 (Jarvis's LOW 1 on H7, 12/23). Before H7 the log read asked .../api/tipout-log?key=<the Schedule key>, and
// sw.js kept that answer as the offline fallback in tipout-v5. After H7 the read asks the keyless address with the key
// as a header, and only a read whose header form fails is asked once more the old way. So right after the update, on a
// device that is offline (or whose pre-request fails):
//   - the header read finds nothing cached under the keyless address yet, and fails (a TypeError);
//   - the old-way retry goes through sw.js, whose network fetch fails too, so it answers from the OLD v5 entry;
//   - that answer is ok, so a red line says the header way didn't work, when nothing is wrong with it.
// (12/24: the name is now tipout-v7, for the closed-day fix; activate clears v6 and v5 alike.)
// v6 makes the new worker delete tipout-v5 on activate. That takes away the false red line, and with it every answer
// stored under an address that carried the key.
//
//     node tools/check-sw-cache.mjs
//
// It RUNS the real sw.js (its activate and fetch handlers) over a stand-in Cache Storage, and the real schedFetch out of
// index.html, with the page's fetch going through that worker the way a browser sends it. Made-up key.
import { readFileSync } from 'node:fs';
const SWJS = readFileSync(new URL('../sw.js', import.meta.url), 'utf8');
const src = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let bad = 0;
const ok = (t, c, x) => { if (!c) bad++; console.log((c ? '  ok  ' : '  FAIL') + '  ' + t + (c || x === undefined ? '' : '  → ' + JSON.stringify(x).slice(0, 400))); };
const brace = (from) => { const i = src.indexOf(from); if (i < 0) return ''; let d = 0; for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); } } return ''; };
const line = (from) => { const i = src.indexOf(from); return i < 0 ? '' : src.slice(i, src.indexOf('\n', i)); };
const KEY = 'tipsched-Made_Up.Key-42';   // made up; never a real key
const LOG = (line("const TIPOUT_LOG_URL = ").match(/= '([^']+)'/) || [])[1];
const OLD_ADDRESS = LOG + '?key=' + encodeURIComponent(KEY);

// a stand-in Cache Storage: cache name → (address → answer), searched in creation order like caches.match
const store = new Map();
const caches = {
  keys: async () => [...store.keys()],
  delete: async (n) => store.delete(n),
  open: async (n) => { if (!store.has(n)) store.set(n, new Map()); const m = store.get(n); return { put: async (req, resp) => { m.set(typeof req === 'string' ? req : req.url, resp); } }; },
  match: async (req) => { const u = typeof req === 'string' ? req : req.url; for (const m of store.values()) if (m.has(u)) return m.get(u); return undefined; },
};
let online = false;
const answer = (tag) => ({ ok: true, status: 200, tag, clone() { return this; } });
const netFetch = async (req) => { if (!online) throw new TypeError('Failed to fetch'); return answer('network:' + (req.url || req)); };
const handlers = {};
const self = { addEventListener: (t, f) => { handlers[t] = f; }, skipWaiting() {}, clients: { claim() {} } };
let loaded = true;
try { new Function('self', 'caches', 'fetch', 'Request', SWJS)(self, caches, netFetch, function (r) { return r; }); } catch (e) { loaded = false; }
const CACHE_NAME = (SWJS.match(/const CACHE_NAME = '([^']+)'/) || [])[1];
// the page's fetch, sent through the worker the way a browser does it: no answer from respondWith = a network error
const pageFetch = async (url, opts = {}) => {
  let p; handlers.fetch({ request: { url: String(url), mode: 'cors', cache: opts.cache || 'default', method: opts.method || 'GET', headers: opts.headers }, respondWith: (x) => { p = x; } });
  const r = await p; if (!r) throw new TypeError('Failed to fetch'); return r;
};
const flush = () => new Promise((r) => setTimeout(r, 0));
// the real schedFetch, with just enough page for the red line
const AK = line('function schedAsciiKey(k){'), SF = brace('async function schedFetch(url,opts){'), SW = brace('function schedKeyWarn(');
const page = () => { const els = {}; return { els, document: { getElementById: (id) => els[id] || null, createElement: () => ({ style: {}, set id(v) { this._id = v; els[v] = this; }, get id() { return this._id; }, remove() { delete els[this._id]; } }), body: { appendChild: (el) => { els[el.id] = el; } } }, console: { warn() {} } }; };
const make = (pg) => new Function('SCHEDULER_API_KEY', 'fetch', 'console', 'document', 'Headers', 'URL', AK + '\n' + SF + '\n' + SW + '\nreturn schedFetch;')(KEY, pageFetch, pg.console, pg.document, Headers, URL);
const run = async (fn) => { try { return { v: await fn() }; } catch (e) { return { err: String((e && e.message) || e), name: e && e.name }; } };

ok('(sw.js loads with its activate and fetch handlers; the log address and schedFetch are where this check expects them)', loaded && !!handlers.activate && !!handlers.fetch && !!LOG && !!AK && !!SF && !!SW, { loaded, LOG });
ok('⭐ the worker\'s cache is tipout-v7 (v5 held answers kept under ?key= addresses; v7, 12/24, brings the closed-day fix and clears v6 too)', CACHE_NAME === 'tipout-v7', CACHE_NAME);
if (loaded && handlers.activate && handlers.fetch && LOG && AK && SF && SW) {
  // a device as the old page left it: the log answer kept under the address that carried the key
  store.set('tipout-v4', new Map([['https://vinny4567.github.io/tipout/', answer('v4 page')]]));
  store.set('tipout-v5', new Map([[OLD_ADDRESS, answer('v5 stale log')]]));

  console.log('1. before the new worker takes over (what v6 is for)');
  { const pg = page(); const r = await run(() => make(pg)(LOG));
    ok('offline, the old v5 entry answers the old-way retry, so a FALSE red line shows (the case LOW 1 describes)', !r.err && r.v.tag === 'v5 stale log' && !!pg.els['sched-key-warn'], { err: r.err, tag: r.v && r.v.tag }); }

  console.log('\n2. the new worker takes over');
  let w; handlers.activate({ waitUntil: (p) => { w = p; } }); await w;
  ok('⭐ activate deletes tipout-v5 and every other old cache, and keeps only its own', !store.has('tipout-v5') && !store.has('tipout-v4') && [...store.keys()].every((k) => k === CACHE_NAME), [...store.keys()]);
  const kept = [...store.values()].flatMap((m) => [...m.keys()]);
  ok('…so no address that carried the key is left in Cache Storage', !kept.some((u) => /[?&]key=/.test(u)), kept);
  { const pg = page(); const r = await run(() => make(pg)(LOG));
    ok('⭐ offline right after the update: the log read fails as any offline read does (the first TypeError), and NO red line', r.err === 'Failed to fetch' && r.name === 'TypeError' && !pg.els['sched-key-warn'], r); }

  console.log('\n3. the next time it is online, the keyless answer is kept as the offline fallback again');
  online = true;
  { const pg = page(); const r = await run(() => make(pg)(LOG)); await flush();
    ok('online: one ask by header, answered by the network, no red line', !r.err && /^network:/.test(r.v.tag) && !pg.els['sched-key-warn'], { err: r.err, tag: r.v && r.v.tag }); }
  const v6 = store.get(CACHE_NAME);
  ok('…and the worker keeps it under the keyless address, in ' + CACHE_NAME, !!v6 && v6.has(LOG) && ![...v6.keys()].some((u) => /[?&]key=/.test(u)), v6 && [...v6.keys()]);
  online = false;
  { const pg = page(); const r = await run(() => make(pg)(LOG));
    ok('offline after that: the kept keyless answer comes back from the first ask, no retry, no red line', !r.err && /^network:/.test(r.v.tag) && !pg.els['sched-key-warn'], { err: r.err, tag: r.v && r.v.tag }); }
}

console.log(bad ? `\n${bad} FAILED` : '\nall good');
process.exit(bad ? 1 : 0);
