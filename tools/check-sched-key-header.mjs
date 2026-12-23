// ⛔ H7 step 1 (Jarvis 12/23): the tip-out calculator never puts the Schedule key in an address it sends to the staff
// scheduler. It goes as the x-api-key header (schedFetch), because an address is kept in browser history, in this app's
// offline cache (sw.js) and in the server's request logs. The scheduler takes both forms until the drain step. Until the
// contract step, a read whose header form is refused (401) or can't be sent (a TypeError, such as a failed pre-request) is
// asked ONCE more the old way, and a red line says so; a write is never asked twice.
//
//     node tools/check-sched-key-header.mjs
//
//   A. schedFetch itself, RUN out of index.html with a recording fetch;
//   B. each of the 11 calls that used to put ?key= in the address, RUN in its new form and in its old form (the old text
//      is kept below exactly as it was at 62e9438), with a made-up key. The new one must send the same request (address
//      minus key=, method, body, Content-Type, keepalive) with x-api-key exactly the value the old one put in ?key=;
//   C. a scan of the whole page backs it up.
import { readFileSync } from 'node:fs';
const src = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
let bad = 0;
const ok = (t, c, x) => { if (!c) bad++; console.log((c ? '  ok  ' : '  FAIL') + '  ' + t + (c || x === undefined ? '' : '  → ' + JSON.stringify(x).slice(0, 500))); };
const brace = (from) => { const i = src.indexOf(from); if (i < 0) return ''; let d = 0; for (let k = src.indexOf('{', i); k < src.length; k++) { if (src[k] === '{') d++; else if (src[k] === '}') { d--; if (!d) return src.slice(i, k + 1); } } return ''; };
const line = (from) => { const i = src.indexOf(from); return i < 0 ? '' : src.slice(i, src.indexOf('\n', i)); };
const hdr = (o, n) => (o && o.headers ? new Headers(o.headers).get(n) : null);
const run = async (fn) => { try { return { v: await fn() }; } catch (e) { return { err: String((e && e.message) || e), name: e && e.name }; } };
const SCHED = 'https://restaurant-scheduler-hh5e.onrender.com';
const KEY = 'tipsched-Made_Up.Key-42';   // made up; never a real key
// answers: a list of what each request in turn gets: {status} or 'throw' (a TypeError, as a failed pre-request gives)
const recorder = (...answers) => { const rec = []; const f = async (u, o) => { if (o && o.headers) new Headers(o.headers); rec.push({ u: String(u), o: o || {} }); const a = answers.length ? answers.shift() : { status: 200 }; if (a === 'throw') throw new TypeError('Failed to fetch'); const status = a.status ?? 200; return { ok: status >= 200 && status < 300, status, json: async () => a.body || {}, tag: a.tag }; }; return { rec, f }; };
// a stand-in page: console and just enough document for the red line. localStorage holds a DIFFERENT key on purpose:
// schedFetch must send SCHEDULER_API_KEY, the value the old code put in ?key=, not re-read storage.
const page = () => {
  const logged = [], body = [];
  const els = {};
  const document = {
    getElementById: (id) => els[id] || null,
    createElement: () => ({ style: {}, set id(v) { this._id = v; els[v] = this; }, get id() { return this._id; }, remove() { delete els[this._id]; } }),
    body: { appendChild: (el) => { body.push(el); els[el.id] = el; } },
  };
  return { localStorage: { getItem: () => 'tipsched-NOT-this-one' }, console: { warn: (...a) => logged.push(a.map(String).join(' ')) }, document, logged, body, els };
};
const AK = line('function schedAsciiKey(k){'), SF = brace('async function schedFetch(url,opts){'), SW = brace('function schedKeyWarn(');
const make = (pg, f, key) => new Function('SCHEDULER_API_KEY', 'localStorage', 'fetch', 'console', 'document', 'Headers', 'URL', AK + '\n' + SF + '\n' + SW + '\nreturn schedFetch;')(key, pg.localStorage, f, pg.console, pg.document, Headers, URL);

console.log('A. schedFetch: the Schedule key in x-api-key, never in the address');
ok('(schedAsciiKey, schedFetch and schedKeyWarn are where this check expects them)', !!AK && !!SF && !!SW);
if (AK && SF && SW) {
  const U = SCHED + '/api/roster/today';
  { const pg = page(), R = recorder(); const r = await run(() => make(pg, R.f, KEY)(U));
    ok('a read goes to exactly the address it was given, once, with SCHEDULER_API_KEY as x-api-key (not what storage holds now)', !r.err && R.rec.length === 1 && R.rec[0].u === U && hdr(R.rec[0].o, 'x-api-key') === KEY, { err: r.err, sent: R.rec.map((x) => x.u), h: R.rec[0] && hdr(R.rec[0].o, 'x-api-key') });
    ok('…and nothing on the page changes (no red line)', !pg.els['sched-key-warn'] && !pg.logged.length, pg.logged); }
  { const pg = page(), R = recorder(); await run(() => make(pg, R.f, KEY)(SCHED + '/api/tipout-log', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{"a":1}', keepalive: true }));
    const g = R.rec[0] || { o: {} };
    ok('a caller\'s own method, headers, body and keepalive are kept beside x-api-key', g.o.method === 'POST' && hdr(g.o, 'content-type') === 'application/json' && g.o.body === '{"a":1}' && g.o.keepalive === true && hdr(g.o, 'x-api-key') === KEY, { method: g.o.method, keepalive: g.o.keepalive }); }
  { const pg = page(), R = recorder({ status: 401 }); const r = await run(() => make(pg, R.f, '')(U));
    ok('no key saved: nothing goes as a key and nothing is asked twice; the 401 comes back, with no red line (as before)', !r.err && r.v.status === 401 && R.rec.length === 1 && hdr(R.rec[0].o, 'x-api-key') === null && !pg.els['sched-key-warn'], { n: R.rec.length, line: !!pg.els['sched-key-warn'] }); }
  for (const [label, v] of [['iOS "…"', 'tipsched-Ab3…'], ['a curly quote', 'tipsched-\u201cAb3\u201d'], ['a space inside', 'tipsched-Ab 3'], ['a newline', 'tipsched-Ab3\n'], ['a Latin-1 letter', 'tipsched-Ab3\u00e9']]) {
    const pg = page(), R = recorder({ status: 401 }); const r = await run(() => make(pg, R.f, v)(U));
    ok('a saved key with ' + label + ' goes as NO key: no TypeError, one ask, the 401 back', !r.err && r.v.status === 401 && R.rec.length === 1 && hdr(R.rec[0].o, 'x-api-key') === null, { err: r.err, n: R.rec.length });
    const el = pg.els['sched-key-warn'];
    ok('⭐ …and, not silently, a red line says the key saved on this device has a character the new way can\'t send (never the key itself)', !!el && /has a character the new way can't send/.test(el.textContent) && el.textContent.includes('/api/roster/today') &&
      /Please tell Vinny\.$/.test(el.textContent) && !el.textContent.includes(v) && pg.logged.length === 1 && !pg.logged.join(' ').includes(v), { line: el && el.textContent, logged: pg.logged });
  }
  for (const [label, u] of [['another host', 'https://evil.test/api/tipout-log'], ['a look-alike host', SCHED + '.evil.test/api/tipout-log'], ['plain http', 'http://restaurant-scheduler-hh5e.onrender.com/api/tipout-log'],
    ['the other scheduler address (it already sends its own header; not through here)', 'https://schedule.angeliscatering.com/api/roster/employees'],
    ['a path only', '/api/tipout-log'], ['"//evil"', '//evil.test/x'], ['an empty address', ''], ['not text', { toString: () => 'https://evil.test/x' }],
    ['an address that still carries key=', SCHED + '/api/tipout-log?key=abc'], ['…key= after another field', SCHED + '/api/tipout-log?id=L1&key=abc']]) {
    const pg = page(), R = recorder(); const r = await run(() => make(pg, R.f, KEY)(u));
    ok('⭐ ' + label + ' is refused before anything is sent', r.err === 'bad url' && R.rec.length === 0, { err: r.err, sent: R.rec.map((x) => x.u) });
  }
  console.log('\nA2. the safety net, reads only: a refused or unsendable header is asked once more the old way, and says so');
  { const pg = page(), R = recorder({ status: 401 }, { status: 200, tag: 'second' }); const r = await run(() => make(pg, R.f, KEY)(U));
    const [a, b] = R.rec; const bu = b ? new URL(b.u) : null;
    ok('⭐ header refused (401), the old way works: exactly two asks, and the answer is the second one', !r.err && R.rec.length === 2 && r.v.tag === 'second' && r.v.status === 200, { err: r.err, n: R.rec.length });
    ok('…the second is the same address plus key= with the same value, and without the header', !!bu && bu.origin + bu.pathname === SCHED + '/api/roster/today' && [...bu.searchParams].length === 1 &&
      bu.searchParams.get('key') === KEY && hdr(b.o, 'x-api-key') === null && hdr(a.o, 'x-api-key') === KEY, { u: b && b.u });
    const el = pg.els['sched-key-warn'];
    ok('⭐ …and a red line says the new way failed and to tell Vinny (the hosts use this page at night; "Jarvis" means nothing to them), with the feed\'s path', !!el && pg.body.length === 1 && /did not work/.test(el.textContent) && /Please tell Vinny\.$/.test(el.textContent) && !/Jarvis/.test(el.textContent) && el.textContent.includes('/api/roster/today'), el && el.textContent);
    ok('…which never shows the key, in the line or in the console', !!el && !el.textContent.includes(KEY) && pg.logged.length === 1 && !pg.logged.join(' ').includes(KEY), { line: el && el.textContent, logged: pg.logged });
    const R2 = recorder({ status: 401 }, { status: 200 }); await run(() => make(pg, R2.f, KEY)(SCHED + '/api/tipout-log'));
    ok('a second fallback reuses the same red line (one on the page, now naming the latest feed)', pg.body.length === 1 && !!pg.els['sched-key-warn'] && pg.els['sched-key-warn'].textContent.includes('/api/tipout-log'), pg.body.length);
    const shown = pg.els['sched-key-warn'];
    if (shown && shown.onclick) shown.onclick();
    ok('…and a click hides it', !!shown && !pg.els['sched-key-warn'], { shown: !!shown, still: !!pg.els['sched-key-warn'] }); }
  { const pg = page(), R = recorder('throw', { status: 200, tag: 'second' }); const r = await run(() => make(pg, R.f, KEY)(U));
    ok('⭐ the header can\'t be sent at all (TypeError, such as a failed pre-request), the old way works: two asks, the second answer, the red line', !r.err && R.rec.length === 2 && r.v.tag === 'second' && !!pg.els['sched-key-warn'], { err: r.err, n: R.rec.length }); }
  { const pg = page(), R = recorder({ status: 401, tag: 'first' }, { status: 401, tag: 'second' }); const r = await run(() => make(pg, R.f, KEY)(U));
    ok('a wrong key (401 both ways): two asks, the 401 comes back, no red line (as before)', !r.err && R.rec.length === 2 && r.v.status === 401 && !pg.els['sched-key-warn'], { err: r.err, n: R.rec.length }); }
  { const pg = page(), R = recorder('throw', 'throw'); const r = await run(() => make(pg, R.f, KEY)(U));
    ok('the scheduler can\'t be reached either way: the first error is thrown (as before), no red line', r.err === 'Failed to fetch' && r.name === 'TypeError' && R.rec.length === 2 && !pg.els['sched-key-warn'], r); }
  { const pg = page(), R = recorder({ status: 401, tag: 'first' }, 'throw'); const r = await run(() => make(pg, R.f, KEY)(U));
    ok('header refused and the old way can\'t be reached: the first 401 comes back, no red line', !r.err && r.v.tag === 'first' && r.v.status === 401 && !pg.els['sched-key-warn'], r); }
  for (const st of [403, 404, 500, 503]) {
    const pg = page(), R = recorder({ status: st }); const r = await run(() => make(pg, R.f, KEY)(U));
    ok('a ' + st + ' is the answer as it is: one ask, no second try', !r.err && r.v.status === st && R.rec.length === 1, { n: R.rec.length });
  }
  for (const m of ['POST', 'DELETE', 'put']) {
    const pg = page(), R = recorder({ status: 401 }); const r = await run(() => make(pg, R.f, KEY)(SCHED + '/api/tipout-log', { method: m, body: '{}' }));
    const pg2 = page(), R2 = recorder('throw'); const r2 = await run(() => make(pg2, R2.f, KEY)(SCHED + '/api/tipout-log', { method: m, body: '{}' }));
    ok('⭐ a write (' + m + ') is never asked twice and never puts the key in the address: a 401 comes back, a TypeError is thrown', !r.err && r.v.status === 401 && R.rec.length === 1 && r2.name === 'TypeError' && R2.rec.length === 1 &&
      !/key=/.test(R.rec[0].u) && hdr(R.rec[0].o, 'x-api-key') === KEY && !pg.els['sched-key-warn'], { n: R.rec.length, n2: R2.rec.length, err2: r2.err });
  }
  { const odd = 'tipsched-A+b/c=d&e?f#g%h~!*\'()';
    const pg = page(), R = recorder({ status: 401 }, { status: 200 }); await run(() => make(pg, R.f, odd)(SCHED + '/api/tipout-log?id=L1'));
    const bu = R.rec[1] ? new URL(R.rec[1].u) : null;
    ok('a key with + / = & ? # % in it reads back exactly from the old-way address (as encodeURIComponent did), and exactly from the header', !!bu && bu.searchParams.get('key') === odd && bu.searchParams.get('id') === 'L1' && hdr(R.rec[0].o, 'x-api-key') === odd, R.rec[1] && R.rec[1].u); }
}

console.log('\nB. each call that used to put ?key= in the address, new form vs old form, with a made-up key');
// The old forms, exactly as they were at 62e9438 (the commit before this change), in page order.
const OLD = [
  "fetch(TIPOUT_LOG_URL + '?key=' + encodeURIComponent(SCHEDULER_API_KEY))",
  "fetch(TIPOUT_LOG_URL + '?key=' + encodeURIComponent(SCHEDULER_API_KEY), {\n      method: 'POST',\n      headers: { 'Content-Type': 'application/json' },\n      body: JSON.stringify({ entries: local }),\n    })",
  "fetch(SCHEDULER_ROSTER_URL + '?key=' + encodeURIComponent(SCHEDULER_API_KEY), { method: 'GET' })",
  "fetch(TIPOUT_LOG_URL + '?key=' + encodeURIComponent(SCHEDULER_API_KEY), {\n    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry), keepalive: true\n  })",
  "fetch(TIPOUT_LOG_URL + '?key=' + encodeURIComponent(SCHEDULER_API_KEY), {\n    method: 'POST',\n    headers: { 'Content-Type': 'application/json' },\n    body: JSON.stringify(entry),\n  })",
  "fetch(TIPOUT_LOG_URL + '?key=' + encodeURIComponent(SCHEDULER_API_KEY) + '&id=' + encodeURIComponent(id), { method: 'DELETE' })",
  "fetch(TIPOUT_LOG_URL + '?key=' + encodeURIComponent(SCHEDULER_API_KEY), {\n    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry)\n  })",
  "fetch(TIPOUT_LOG_URL + '?key=' + encodeURIComponent(SCHEDULER_API_KEY) + '&id=' + encodeURIComponent(oldId), { method: 'DELETE' })",
  "fetch(TIPOUT_LOG_URL + '?key=' + encodeURIComponent(SCHEDULER_API_KEY), {\n      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(entry), keepalive: true\n    })",
  "fetch(TIPOUT_LOG_URL + '?key=' + encodeURIComponent(SCHEDULER_API_KEY) + '&id=' + encodeURIComponent(id), { method: 'DELETE' })",
  "fetch(TIPOUT_LOG_URL + '?key=' + encodeURIComponent(SCHEDULER_API_KEY) + '&id=' + encodeURIComponent(entries[i].id), { method: 'DELETE' })",
];
const code = src.split('\n').filter((l) => !/^\s*\/\//.test(l)).join('\n');
// every call of schedFetch on the page (not its own definition), with its whole argument
const calls = [];
for (const m of code.matchAll(/(?<!function )\bschedFetch\(/g)) { let d = 0, k = m.index + 'schedFetch'.length; for (; k < code.length; k++) { if (code[k] === '(') d++; else if (code[k] === ')') { d--; if (!d) break; } } calls.push(code.slice(m.index, k + 1)); }
ok('⭐ exactly 11 calls go through schedFetch (the 11 that used ?key=; a new one must be added here)', calls.length === 11 && OLD.length === 11, calls.map((c) => c.slice(0, 70)));
const consts = {};
for (const n of ['TIPOUT_LOG_URL', 'SCHEDULER_ROSTER_URL']) { const l = line('const ' + n + ' = '); const m = l.match(/= '([^']+)'/); consts[n] = m ? m[1] : null; }
ok('(the two scheduler addresses are where this check expects them, both on the scheduler)', Object.values(consts).every((v) => typeof v === 'string' && v.startsWith(SCHED + '/api/')), consts);
const sameMinusKey = (oldU, newU) => { const a = new URL(oldU), b = new URL(newU); const ka = [...a.searchParams].filter(([k]) => k !== 'key'), kb = [...b.searchParams]; return a.origin === b.origin && a.pathname === b.pathname && JSON.stringify(ka) === JSON.stringify(kb); };
const sameOpts = (o, n) => (o.method || 'GET').toUpperCase() === (n.method || 'GET').toUpperCase() && o.body === n.body && !!o.keepalive === !!n.keepalive && hdr(o, 'content-type') === hdr(n, 'content-type');
if (calls.length === 11 && AK && SF && SW) {
  const scope = { local: [{ id: 'Lmig1', date: '12/20/2026' }], entry: { id: 'La1', date: '12/23/2026', total: 41.5 }, id: 'L1798050000000ab', oldId: 'D1798049999999cd', entries: [{ id: 'Lx+1&y=2' }], i: 0 };
  const evalIn = (S, expr) => new Function('S', 'with(S){return (' + expr + ')}')(S);
  for (let i = 0; i < 11; i++) {
    const pg = page();
    const Rn = recorder(), Ro = recorder();
    const rn = await run(() => evalIn({ ...consts, ...scope, SCHEDULER_API_KEY: KEY, schedFetch: make(pg, Rn.f, KEY) }, calls[i]));
    const ro = await run(() => evalIn({ ...consts, ...scope, SCHEDULER_API_KEY: KEY, fetch: Ro.f }, OLD[i]));
    const n = Rn.rec[0], o = Ro.rec[0];
    const oldKey = o ? new URL(o.u).searchParams.get('key') : null;
    ok('call ' + (i + 1) + ' (' + ((o && o.o.method) || 'GET') + ' ' + calls[i].slice(11, 50).replace(/\s+/g, ' ') + '…): the same request as before minus key=, and as x-api-key exactly what ?key= carried',
      !rn.err && !ro.err && !!n && !!o && Rn.rec.length === 1 && !/[?&]key=/.test(n.u) && sameMinusKey(o.u, n.u) && sameOpts(o.o, n.o) && oldKey === KEY && hdr(n.o, 'x-api-key') === oldKey,
      { err: rn.err || ro.err, now: n && n.u, was: o && o.u, header: n && hdr(n.o, 'x-api-key'), opts: n && [n.o.method, n.o.keepalive, n.o.body] });
  }
  const methods = calls.map((c, i) => { const m = OLD[i].match(/method: '([A-Z]+)'/); return m ? m[1] : 'GET'; });
  ok('(the eleven are 2 reads, 5 saves and 4 deletes, as at 62e9438)', methods.filter((m) => m === 'GET').length === 2 && methods.filter((m) => m === 'POST').length === 5 && methods.filter((m) => m === 'DELETE').length === 4, methods);
}

console.log('\nC. nowhere on the page does an address to the scheduler carry a key');
{
  const uses = [...code.matchAll(/\b(TIPOUT_LOG_URL|SCHEDULER_ROSTER_URL|SCHEDULER_EMPLOYEES_URL|SCHEDULER_ALL_URL)\b[^;\n]*/g)].map((m) => m[0]);
  ok('(the scan finds the scheduler\'s addresses: ' + uses.length + ')', uses.length >= 13, uses.length);
  const keyed = uses.filter((u) => /key=/.test(u));
  ok('⛔ none of them puts key= in the address', keyed.length === 0, keyed.map((u) => u.slice(0, 120)));
  const raw = [...code.matchAll(/(?<![A-Za-z_$])fetch\(\s*(TIPOUT_LOG_URL|SCHEDULER_ROSTER_URL)\b[^;\n]*/g)].map((m) => m[0]);
  ok('⛔ no plain fetch() goes to the tip-out log or today\'s roster: every call is schedFetch', raw.length === 0, raw.map((u) => u.slice(0, 120)));
  const literal = [...code.matchAll(/(restaurant-scheduler-hh5e\.onrender\.com|schedule\.angeliscatering\.com)[^'"`\s]*/g)].map((m) => m[0]).filter((u) => /key=/.test(u));
  ok('⛔ no written-out scheduler address carries key= either', literal.length === 0, literal);
  const encoded = [...code.matchAll(/encodeURIComponent\(\s*SCHEDULER_API_KEY\s*\)/g)].map((m) => m[0]);
  ok('⛔ the Schedule key is never URL-encoded into anything any more', encoded.length === 0, encoded);
  const fnOf = (i) => { const m = [...code.slice(0, i).matchAll(/(?:^|\n)(?:async\s+)?function\s+([A-Za-z0-9_$]+)\s*\(/g)].pop(); return m ? m[1] : '?'; };
  const apiAt = [...code.matchAll(/'x-api-key'/gi)].map((m) => fnOf(m.index));
  // the roster sync and the direct-tip staff list already sent the same key as x-api-key before this change
  ok('x-api-key is attached by schedFetch (and taken off there for the old way), plus the two reads that already used it; nowhere else',
    apiAt.length === 4 && apiAt.filter((f) => f === 'schedFetch').length === 2 && apiAt.includes('syncRosterFromScheduler') && apiAt.includes('loadStaffDirectory'), apiAt);
}

console.log(bad ? `\n${bad} FAILED` : '\nall good');
process.exit(bad ? 1 : 0);
