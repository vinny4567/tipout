// Loads the REAL tip-out page script (index.html) into a node:vm context with a fake DOM,
// a controllable clock + timer queue, seeded localStorage and a FAKE in-memory tipout-log backend.
// Nothing here touches the network: fetch is a stub. Every name used by the scenarios is made up.
//   import { loadPage } from './page.mjs';
//   const p = await loadPage({ now: '2026-12-18T21:00:00', store: {...} });
// The page's dates are local: every scenario is written in the restaurant's time zone.
process.env.TZ = process.env.TZ || 'America/Chicago';
import fs from 'node:fs';
import vm from 'node:vm';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SRC = process.env.TIPOUT_SRC || path.join(here, '..', 'index.html');
export const PAGE = fs.readFileSync(SRC, 'utf8');

export function pageScript() {
  const a = PAGE.indexOf('<script>\nlet employees');
  if (a < 0) throw new Error('main script anchor missing');
  const b = PAGE.indexOf('</script>', a);
  return PAGE.slice(a + '<script>\n'.length, b);
}

// default values of every <input id=... value=...> / checkbox in the page, so getSettings() reads
// what a fresh page would show (20 / 5.00 / 75 / 25, pool mode unticked)
function inputDefaults() {
  const out = {};
  const re = /<input\b[^>]*>/g;
  let m;
  while ((m = re.exec(PAGE))) {
    const tag = m[0];
    const id = (tag.match(/\bid="([^"]+)"/) || [])[1];
    if (!id) continue;
    const value = (tag.match(/\bvalue="([^"]*)"/) || [])[1];
    out[id] = { value: value === undefined ? '' : value, checked: /\bchecked\b/.test(tag), type: (tag.match(/\btype="([^"]+)"/) || [])[1] || 'text' };
  }
  return out;
}

function makeEl(id, init) {
  const el = {
    id, tagName: 'DIV', value: '', checked: false, disabled: false, readOnly: false, _text: '', _html: '', htmlSets: 0,
    style: {}, dataset: {}, children: [], parentNode: null, listeners: {},
    classList: { _s: new Set(), add(c) { this._s.add(c); }, remove(c) { this._s.delete(c); }, toggle(c, on) { if (on === undefined ? !this._s.has(c) : on) this._s.add(c); else this._s.delete(c); }, contains(c) { return this._s.has(c); } },
    set textContent(v) { this._text = String(v); this.children = []; }, get textContent() { return this._text + this.children.map((c) => c.textContent || '').join(''); },
    set innerHTML(v) { this.htmlSets++; this._html = String(v); this.children = []; }, get innerHTML() { return this._html; },
    appendChild(c) { this.children.push(c); c.parentNode = this; return c; },
    removeChild(c) { this.children = this.children.filter((x) => x !== c); c.parentNode = null; return c; },
    remove() { if (this.parentNode) this.parentNode.removeChild(this); },
    addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); },
    dispatchEvent(ev) { (this.listeners[ev.type] || []).forEach((f) => f(ev)); if (typeof this['on' + ev.type] === 'function') this['on' + ev.type](ev); return true; },
    getAttribute() { return null; }, setAttribute() {}, closest() { return null; }, focus() {}, blur() {}, click() { (this.listeners.click || []).forEach((f) => f()); },
  };
  if (init) { el.value = init.value; el.checked = init.checked; el.tagName = 'INPUT'; }
  return el;
}

export async function loadPage({ now = '2026-12-18T17:00:00', store = {}, backendLog = [], schedule = null, confirmAnswer = true, failWrites = false, failAll = false, postStatus = 200, deleteStatus = 200, quiet = true } = {}) {
  const RealDate = Date;
  const clock = { t: new RealDate(now).getTime() };
  class FakeDate extends RealDate {
    constructor(...a) { if (a.length === 0) super(clock.t); else super(...a); }
    static now() { return clock.t; }
  }
  const defaults = inputDefaults();
  const els = {};
  const getEl = (id) => (els[id] = els[id] || makeEl(id, defaults[id]));
  const ls = Object.assign({ ct_sched_key: 'test-key-not-real' }, store);
  const alerts = [], confirms = [], calls = [], logs = [];
  const backend = { log: JSON.parse(JSON.stringify(backendLog)), failWrites, failAll, postStatus, deleteStatus };
  const docListeners = {};
  const doc = {
    hidden: false,
    getElementById: getEl,
    querySelectorAll: () => [],
    createElement: (t) => { const e = makeEl(null); e.tagName = String(t).toUpperCase(); return e; },
    createTextNode: (t) => ({ textContent: t }),
    addEventListener: (t, f) => { (docListeners[t] = docListeners[t] || []).push(f); },
    head: makeEl('head'), body: makeEl('body'), documentElement: { scrollTop: 0 },
  };
  // ── timers on the fake clock ──
  let tid = 0; const timers = new Map();
  const setT = (fn, ms, every) => { const id = ++tid; timers.set(id, { fn, at: clock.t + Math.max(0, ms || 0), every }); return id; };
  // ── fake tipout-log backend (shape of the scheduler's /api/tipout-log: GET {log}, POST appends unless the id exists, DELETE ?id=) ──
  const reply = (status, body) => Promise.resolve({ ok: status >= 200 && status < 300, status, json: () => Promise.resolve(body), text: () => Promise.resolve(JSON.stringify(body)) });
  const fetchStub = (url, init = {}) => {
    const method = String(init.method || 'GET').toUpperCase();
    const u = new URL(String(url));
    let body = null; try { body = init.body ? JSON.parse(init.body) : null; } catch (e) {}
    calls.push({ url: String(url), method, body, at: clock.t });
    if (backend.failAll) return Promise.reject(new TypeError('Failed to fetch'));
    if (u.pathname === '/api/tipout-log') {
      if (method === 'GET') return reply(200, { log: JSON.parse(JSON.stringify(backend.log)) });
      if (backend.failWrites) return Promise.reject(new TypeError('Failed to fetch'));
      if (method === 'POST') {
        if (backend.postStatus !== 200) return reply(backend.postStatus, { error: 'nope' });
        const list = body && Array.isArray(body.entries) ? body.entries : [body];
        list.forEach((e) => { if (!backend.log.some((x) => x.id === e.id)) backend.log.push(JSON.parse(JSON.stringify(e))); });
        return reply(200, { ok: true });
      }
      if (method === 'DELETE') {
        if (backend.deleteStatus !== 200) return reply(backend.deleteStatus, { error: 'nope' });
        const id = u.searchParams.get('id');
        backend.log = backend.log.filter((x) => x.id !== id);
        return reply(200, { ok: true });
      }
    }
    if (u.pathname === '/api/roster/today' && schedule) return reply(200, schedule);
    return reply(404, { error: 'not stubbed' });
  };
  class Ev { constructor(type) { this.type = type; } }
  const ctx = vm.createContext({
    console: quiet ? { log: (...a) => logs.push(a.join(' ')), error: (...a) => logs.push('ERR ' + a.join(' ')), warn: (...a) => logs.push('WARN ' + a.join(' ')) } : console,
    alert: (m) => alerts.push(String(m)), confirm: (m) => { confirms.push(String(m)); return confirmAnswer; }, prompt: () => null,
    Date: FakeDate, Headers, URL, Event: Ev, Blob: class {}, TextEncoder,
    setTimeout: (fn, ms) => setT(fn, ms, 0), clearTimeout: (id) => timers.delete(id),
    setInterval: (fn, ms) => setT(fn, ms, ms), clearInterval: (id) => timers.delete(id),
    localStorage: { getItem: (k) => (k in ls ? ls[k] : null), setItem: (k, v) => { ls[k] = String(v); }, removeItem: (k) => { delete ls[k]; } },
    document: doc, navigator: { onLine: true },
    indexedDB: { open: () => ({}) },          // the Google-Sheets queue is dead code; its callbacks never fire here
    fetch: fetchStub,
    scrollY: 0,
  });
  ctx.window = ctx;
  vm.runInContext(pageScript(), ctx, { filename: 'index.html(script)' });
  const run = (code) => vm.runInContext(code, ctx);
  const flush = async () => { for (let i = 0; i < 12; i++) await new Promise((r) => setImmediate(r)); };
  // move the clock forward, firing due timers in order (intervals re-arm)
  const advance = async (ms) => {
    const end = clock.t + ms;
    for (;;) {
      let next = null;
      for (const [id, t] of timers) if (t.at <= end && (!next || t.at < next[1].at)) next = [id, t];
      if (!next) break;
      const [id, t] = next;
      clock.t = Math.max(clock.t, t.at);
      if (t.every) t.at = clock.t + t.every; else timers.delete(id);
      try { t.fn(); } catch (e) { logs.push('TIMER ERR ' + e.message); }
      await flush();
    }
    clock.t = end;
    await flush();
  };
  const setNow = async (iso) => { const t = new RealDate(iso).getTime(); if (t < clock.t) throw new Error('clock cannot go back'); await advance(t - clock.t); };
  // iOS suspends a locked iPad's JS: jump the clock WITHOUT firing timers (overdue ones fire on the next advance)
  const sleepUntil = (iso) => { const t = new RealDate(iso).getTime(); if (t < clock.t) throw new Error('clock cannot go back'); clock.t = t; };
  const visibility = async (hidden) => { doc.hidden = hidden; (docListeners.visibilitychange || []).forEach((f) => f()); await flush(); };
  await flush();
  return { el: getEl, ctx, run, els, ls, calls, alerts, confirms, logs, backend, clock, advance, setNow, sleepUntil, visibility, flush, timers };
}

let fails = 0, oks = 0;
export const ok = (cond, what) => { if (cond) { oks++; console.log('  ok    ' + what); } else { fails++; console.log('  FAIL  ' + what); } };
export const show = (label, v) => console.log('        ' + label + ': ' + (typeof v === 'string' ? v : JSON.stringify(v)));
export const done = () => { console.log(`\n${oks} ok, ${fails} FAIL`); console.log(fails ? `${fails} FAILED` : 'all ok'); process.exitCode = fails ? 1 : 0; };
export const money = (n) => (Math.round(n * 100) / 100).toFixed(2);
