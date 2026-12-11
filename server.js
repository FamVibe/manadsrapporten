// Startar Månadsrapporten lokalt: npm start (eller node server.js). Inga externa paket, Node 18+.
// Utan nyckel visar sidan ett påhittat exempelföretag. Med en API-nyckel från Accounted läser den din bokföring:
//   Windows PowerShell:  $env:ACCOUNTED_API_KEY="gnubok_sk_..."; npm start
//   macOS/Linux:         ACCOUNTED_API_KEY=gnubok_sk_... npm start
// Eller klistra in nyckeln på sidan. Den hålls bara i minnet i den här servern tills du stänger den
// och skickas aldrig tillbaka till webbläsaren. Servern läser bara: den har inga anrop som ändrar något i Accounted.
const http = require('http');
const fs = require('fs');
const path = require('path');
const { exec } = require('child_process');

const root = __dirname;
const port = Number(process.env.PORT) || 5174;
let KEY = (process.env.ACCOUNTED_API_KEY || '').trim();
const BASE = (process.env.ACCOUNTED_API_URL || 'https://app.accounted.se/api/v1').replace(/\/$/, '');
const types = {
  '.html': 'text/html; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.png': 'image/png',
  '.mp4': 'video/mp4',
};

// ---- Accounted, read-only, through the key in this process only ----
let company = null;
let companyName = '';

async function get(p, query) {
  const url = new URL(BASE + p);
  for (const [k, v] of Object.entries(query || {})) if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
  const r = await fetch(url, { headers: { Authorization: `Bearer ${KEY}`, Accept: 'application/json' } });
  const text = await r.text();
  let json = null;
  try { json = text ? JSON.parse(text) : null; } catch { json = null; }
  if (!r.ok) {
    const e = (json && json.error) || {};
    throw Object.assign(new Error(e.message || text.slice(0, 300) || `HTTP ${r.status}`), { status: r.status, code: e.code || `HTTP_${r.status}` });
  }
  return json || {};
}
const bad = (msg) => Object.assign(new Error(msg), { status: 400, code: 'BAD_INPUT' });
const isDate = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
const isId = (s) => /^[0-9a-f-]{36}$/i.test(s || '');
const isAcc = (s) => /^\d{3,8}$/.test(s || '');

async function status() {
  if (!KEY) return { connected: false, reason: 'no_key' };
  const g = (await get('/api-key')).data || {};
  const list = g.companies || [];
  const wanted = process.env.ACCOUNTED_COMPANY_ID;
  const pick = wanted ? list.find((c) => c.id === wanted) : list[0];
  if (!pick) return { connected: false, reason: 'no_company' };
  company = pick.id;
  companyName = pick.name || '';
  if (!companyName) {
    try {
      const c = (await get('/companies')).data;
      const arr = Array.isArray(c) ? c : (c && c.companies) || [];
      const hit = arr.find((x) => x.id === company);
      if (hit) companyName = hit.name || '';
    } catch { /* companies:read saknas, namnet är valfritt */ }
  }
  return { connected: true, mode: g.mode, company_name: companyName, companies: list.length, scopes: Array.isArray(g.scopes) ? g.scopes.filter((x) => typeof x === 'string') : [] };
}
const cid = async () => { if (!company) await status(); if (!company) throw Object.assign(new Error('Nyckeln når inget företag.'), { status: 400, code: 'NO_COMPANY' }); return company; };
const report = async (name, query) => {
  const j = await get(`/companies/${await cid()}/reports/${name}`, query);
  const d = j.data || {};
  if (!d.data_status && j.meta && j.meta.data_status) d.data_status = j.meta.data_status;
  return d;
};
const listOf = (d, key) => (Array.isArray(d) ? d : (d && d[key]) || []);

// Every route here reads. Nothing in this file writes to Accounted.
const routes = {
  status: async () => status(),
  periods: async () => {
    const d = (await get(`/companies/${await cid()}/fiscal-periods`)).data;
    return { periods: listOf(d, 'fiscal_periods').map((p) => ({ id: p.id, name: p.name, period_start: p.period_start, period_end: p.period_end, status: p.is_closed ? 'closed' : p.locked_at ? 'locked' : 'active' })) };
  },
  kpi: async (q) => {
    if (!isId(q.get('period_id'))) throw bad('Ogiltigt räkenskapsår');
    const d = await report('kpi', { period_id: q.get('period_id') });
    const months = (d.months || []).map((m) => {
      const income = Number(m.income ?? m.revenue ?? 0);
      const expenses = Number(m.expenses ?? m.costs ?? 0);
      return { label: m.label || '', year: m.year, month: m.month, income, expenses, net: Number(m.net ?? income - expenses) };
    });
    return { months, cash_position: d.cashPosition ?? d.cash_position ?? null, vat_liability: d.vatLiability ?? d.vat_liability ?? null, data_status: d.data_status };
  },
  income: async (q) => {
    if (!isId(q.get('period_id')) || !isDate(q.get('from')) || !isDate(q.get('to'))) throw bad('Ogiltig period');
    return report('income-statement', { period_id: q.get('period_id'), from_date: q.get('from'), to_date: q.get('to') });
  },
  balance: async (q) => {
    if (!isId(q.get('period_id')) || !isDate(q.get('as_of'))) throw bad('Ogiltigt datum');
    return report('balance-sheet', { period_id: q.get('period_id'), as_of: q.get('as_of') });
  },
  ledger: async (q) => {
    if (!isId(q.get('period_id')) || !isDate(q.get('from')) || !isDate(q.get('to')) || !isAcc(q.get('account_from')) || !isAcc(q.get('account_to'))) throw bad('Ogiltigt urval');
    const d = await report('general-ledger', { period_id: q.get('period_id'), from_date: q.get('from'), to_date: q.get('to'), account_from: q.get('account_from'), account_to: q.get('account_to') });
    return { accounts: d.accounts || [], has_more: false, data_status: d.data_status };
  },
  unpaid: async () => {
    const id = await cid();
    const inv = [];
    const missing = [];
    for (const s of ['sent', 'partially_paid', 'overdue']) {
      try { inv.push(...listOf((await get(`/companies/${id}/invoices`, { status: s, document_type: 'invoice', limit: 100 })).data, 'invoices')); }
      catch (e) { missing.push('invoices'); break; }
    }
    let sup = [];
    try { sup = listOf((await get(`/companies/${id}/supplier-invoices`, { limit: 100 })).data, 'supplier_invoices'); } catch { missing.push('supplier_invoices'); }
    const seen = new Set();
    const pick = (x) => ({ id: x.id, number: x.invoice_number || x.supplier_invoice_number || x.arrival_number || '', name: x.customer_name || x.supplier_name || '', due_date: x.due_date, remaining_amount: Number(x.remaining_amount ?? x.total ?? 0), currency: x.currency || 'SEK' });
    return {
      invoices: inv.filter((x) => !seen.has(x.id) && seen.add(x.id) && Number(x.remaining_amount) > 0).map(pick),
      supplier_invoices: sup.filter((x) => Number(x.remaining_amount) > 0 && !['paid', 'credited', 'cancelled'].includes(x.status) && !x.is_credit_note).map(pick),
      missing,
    };
  },
};

async function api(req, res, name) {
  const send = (code, obj) => res.writeHead(code, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' }).end(JSON.stringify(obj));
  const host = (req.headers.host || '').split(':')[0];
  if (!['localhost', '127.0.0.1'].includes(host)) return send(403, { error: { code: 'FORBIDDEN', message: 'Endast lokalt' } });
  const origin = req.headers.origin;
  if (origin && !/^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) return send(403, { error: { code: 'FORBIDDEN', message: 'Endast från den lokala sidan' } });
  const q = new URL(req.url, 'http://localhost').searchParams;
  if (req.method === 'POST' && (name === 'key' || name === 'logout')) {
    if (!String(req.headers['content-type'] || '').startsWith('application/json')) return send(415, { error: { code: 'JSON_ONLY', message: 'Skicka JSON' } });
    const chunks = []; let size = 0;
    for await (const c of req) { size += c.length; if (size > 4096) return send(413, { error: { code: 'TOO_LARGE', message: 'För stor' } }); chunks.push(c); }
    let body = {};
    try { body = JSON.parse(Buffer.concat(chunks).toString('utf8') || '{}'); } catch { return send(400, { error: { code: 'BAD_JSON', message: 'Ogiltig JSON' } }); }
    if (name === 'logout') { KEY = ''; company = null; companyName = ''; return send(200, { connected: false, reason: 'no_key' }); }
    const k = String(body.key || '').trim();
    if (!/^gnubok_sk_[A-Za-z0-9_-]{8,}$/.test(k)) return send(400, { error: { code: 'BAD_KEY', message: 'Det ser inte ut som en API-nyckel från Accounted (gnubok_sk_...).' } });
    const prev = KEY; KEY = k; company = null;
    try {
      const st = await status();
      if (!st.connected) throw Object.assign(new Error('Nyckeln når inget företag.'), { status: 400, code: 'NO_COMPANY' });
      return send(200, st);
    } catch (e) { KEY = prev; company = null; return send(e.status && e.status < 600 ? e.status : 502, { error: { code: e.code || 'ERROR', message: e.message } }); }
  }
  const fn = req.method === 'GET' && routes[name];
  if (!fn) return send(404, { error: { code: 'NOT_FOUND', message: 'Okänt anrop' } });
  if (name !== 'status' && !KEY) return send(400, { error: { code: 'NO_KEY', message: 'Ingen API-nyckel.' } });
  try { send(200, await fn(q)); }
  catch (e) { send(e.status && e.status < 600 ? e.status : 502, { error: { code: e.code || 'ERROR', message: e.message } }); }
}

// ---- Static files ----
const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, 'http://localhost').pathname;
  const m = /^\/api\/accounted\/([a-z]+)$/.exec(pathname);
  if (m) { api(req, res, m[1]); return; }
  let rel;
  try { rel = decodeURIComponent(pathname); } catch { res.writeHead(400).end(); return; }
  if (rel === '/') rel = '/index.html';
  const file = path.normalize(path.join(root, rel));
  const hidden = path.relative(root, file).split(path.sep).some((part) => part.startsWith('.'));
  if (!file.startsWith(root + path.sep) || hidden || /server\.js$|package\.json$/.test(file)) {
    res.writeHead(403).end('Ingen åtkomst');
    return;
  }
  fs.readFile(file, (err, data) => {
    if (err) { res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' }).end('Hittades inte'); return; }
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream' }).end(data);
  });
});

server.listen(port, '127.0.0.1', () => {
  const url = `http://localhost:${port}/`;
  console.log(`Månadsrapporten körs på ${url}`);
  console.log(KEY ? 'Accounted: API-nyckel hittad i ACCOUNTED_API_KEY. Sidan läser din bokföring.' : 'Accounted: ingen API-nyckel än. Sidan visar ett exempelföretag tills du klistrar in nyckeln.');
  console.log('Stoppa med Ctrl+C.');
  if (process.env.NO_OPEN) return;
  const cmd = process.platform === 'win32' ? `start "" "${url}"` : process.platform === 'darwin' ? `open "${url}"` : `xdg-open "${url}"`;
  exec(cmd, () => {});
});
