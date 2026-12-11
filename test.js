// Tester för Månadsrapporten: npm test. Inga externa paket, bara Node 18+.
// Räknelogiken och exempelföretaget testas direkt ur index.html. Servern testas mot ett låtsas-Accounted
// som körs lokalt, så ingen riktig bokföring och ingen riktig nyckel behövs.
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('fs');
const path = require('path');
const http = require('http');
const vm = require('vm');
const { spawn } = require('child_process');

const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
const script = (id) => html.match(new RegExp(`<script id="${id}">([\\s\\S]*?)</script>`))[1];
const ctx = { window: {}, Intl, Date, Math, setTimeout, Promise };
vm.createContext(ctx);
vm.runInContext(script('core'), ctx);
vm.runInContext(script('demo'), ctx);
const MR = ctx.window.MR;
const DEMO = ctx.window.DEMO;
const plain = (o) => JSON.parse(JSON.stringify(o));
const sec = (title, rows) => ({ title, rows: rows.map(([a, v]) => ({ account_number: a, account_name: a, amount: v })), subtotal: rows.reduce((s, r) => s + r[1], 0) });

test('månader i ett brutet första räkenskapsår', () => {
  const m = MR.monthsOf({ period_start: '2026-07-16', period_end: '2027-12-31' });
  assert.equal(m.length, 18);
  assert.deepEqual(plain(m[0]), { y: 2026, m: 7, from: '2026-07-16', to: '2026-07-31', key: '2026-07' });
  assert.equal(m[7].to, '2027-02-28');
  assert.equal(m[17].to, '2027-12-31');
});

test('flödet: vinst blir Kvar och går jämnt upp', () => {
  const f = MR.buildFlow({
    revenue_sections: [sec('Huvudintäkter', [['3001', 1000]])],
    expense_sections: [sec('Lokalkostnader', [['5010', 300]]), sec('Inköp utlandet', [['4535', 50], ['4598', -50]])],
    financial_sections: [sec('Ränteintäkter', [['8310', 20]])],
  });
  assert.equal(f.income, 1020);
  assert.equal(f.costs, 300);
  assert.equal(f.result, 720);
  assert.ok(!f.out.some((n) => n.label === 'Inköp utlandet'), 'en grupp som nettar till noll ska inte synas');
  assert.equal(f.out.at(-1).kind, 'keep');
  const sum = (a) => a.reduce((s, n) => s + n.v, 0);
  assert.equal(MR.r2(sum(f.inc)), MR.r2(sum(f.out)));
});

test('flödet: förlust blir Underskott på intäktssidan', () => {
  const f = MR.buildFlow({ revenue_sections: [sec('Försäljning', [['3308', 66.64]])], expense_sections: [sec('Reklam och PR', [['5910', 149]]), sec('Övriga externa tjänster', [['6570', 37.5]])] });
  assert.equal(f.result, -119.86);
  const d = f.inc.find((n) => n.kind === 'loss');
  assert.equal(d.v, 119.86);
});

test('flödet: små grupper samlas i Övriga kostnader', () => {
  const ex = Array.from({ length: 10 }, (_, i) => sec('Grupp ' + i, [[String(5000 + i), 100 - i]]));
  const f = MR.buildFlow({ revenue_sections: [sec('In', [['3001', 5000]])], expense_sections: ex });
  const costs = f.out.filter((n) => n.kind === 'cost');
  assert.equal(costs.length, 7);
  const rest = costs.find((n) => n.label === 'Övriga kostnader');
  assert.equal(rest.parts.length, 4);
  assert.equal(rest.rows.length, 4, 'verifikationerna för de sammanslagna grupperna ska följa med');
});

test('momsen: 26xx minus momsfordran på 1650', () => {
  const bs = { asset_sections: [{ rows: [{ account_number: '1650', amount: 100 }] }], equity_liability_sections: [{ rows: [{ account_number: '2611', amount: 500 }, { account_number: '2641', amount: -150 }, { account_number: '2081', amount: 999 }] }] };
  assert.equal(MR.vatOf(bs), 250);
  assert.equal(MR.vatOf({ asset_sections: [], equity_liability_sections: [] }), null);
});

test('kassan: summerar alla 19xx-konton dag för dag', () => {
  const gl = { accounts: [
    { account_number: '1930', opening_balance: 1000, closing_balance: 1400, lines: [{ date: '2026-03-05', debit: 500, credit: 0 }, { date: '2026-03-20', debit: 0, credit: 100 }] },
    { account_number: '1940', opening_balance: 200, closing_balance: 250, lines: [{ date: '2026-03-05', debit: 50, credit: 0 }] },
    { account_number: '2440', opening_balance: 0, closing_balance: 0, lines: [{ date: '2026-03-01', debit: 0, credit: 999 }] },
  ] };
  const c = MR.cashOf(gl, '2026-03-01', '2026-03-31');
  assert.equal(c.open, 1200);
  assert.equal(c.close, 1650);
  assert.equal(c.change, 450);
  assert.deepEqual(plain(c.pts), [['2026-03-01', 1200], ['2026-03-05', 1750], ['2026-03-20', 1650], ['2026-03-31', 1650]]);
});

test('huvudbok i flera sidor slås ihop', () => {
  const m = MR.mergeLedger([
    { accounts: [{ account_number: '1930', opening_balance: 5, lines: [{ date: 'a' }], closing_balance: null }] },
    { accounts: [{ account_number: '1930', lines: [{ date: 'b' }], closing_balance: 9 }] },
  ]);
  assert.equal(m.accounts.length, 1);
  assert.equal(m.accounts[0].lines.length, 2);
  assert.equal(m.accounts[0].opening_balance, 5);
  assert.equal(m.accounts[0].closing_balance, 9);
});

test('belopp skrivs på svenska', () => {
  const sp = (s) => s.replace(/\s/g, ' ');
  assert.equal(sp(MR.kr(120501.4)), '120 501 kr');
  assert.equal(MR.kr(66.64), '66,64 kr');
  assert.equal(MR.kr(149), '149 kr');
  assert.equal(MR.kr(-119.86), '−119,86 kr');
});

test('insikterna: förfallen faktura kommer först, högst tre', () => {
  const f = MR.buildFlow({ revenue_sections: [sec('In', [['3001', 1000]])], expense_sections: [sec('Lokalkostnader', [['5010', 600]]), sec('Övrigt', [['6570', 100]])] });
  const t = MR.insights({ m: 11, prevM: 10, flow: f, prev: { income: 800, expenses: 600, net: 200 }, today: '2026-12-11', vat: 500, runway: null,
    unpaid: { invoices: [{ due_date: '2026-12-01', remaining_amount: 1000 }], supplier_invoices: [] } });
  assert.equal(t.length, 3);
  assert.match(t[0].t, /^En kundfaktura har passerat förfallodagen/);
  assert.match(t[0].t, /10 dagar/);
});

test('exempelföretaget: varje månad stämmer med nyckeltalen', async () => {
  const p = (await DEMO.periods()).periods[0];
  const k = (await DEMO.kpi()).months;
  for (const [i, mo] of MR.monthsOf(p).entries()) {
    const f = MR.buildFlow(await DEMO.income(p.id, mo.from, mo.to));
    assert.equal(MR.r2(f.result), MR.r2(k[i].net), `${mo.key}`);
  }
});

// ---- servern, mot ett låtsas-Accounted ----
const KEY = 'gnubok_sk_testkey12345';
const C = '99999999-2222-4333-8444-555555555555';
const P = '11111111-2222-4333-8444-555555555555';
function fakeAccounted() {
  const seen = [];
  const srv = http.createServer((req, res) => {
    seen.push({ method: req.method, url: req.url, auth: req.headers.authorization });
    const send = (c, o) => res.writeHead(c, { 'Content-Type': 'application/json' }).end(JSON.stringify(o));
    if (req.headers.authorization !== `Bearer ${KEY}`) return send(401, { error: { code: 'UNAUTHORIZED', message: 'fel nyckel' } });
    const p = new URL(req.url, 'http://x').pathname.replace('/api/v1', '');
    if (p === '/api-key') return send(200, { data: { mode: 'test', scopes: ['reports:read', 'invoices:read'], companies: [{ id: C, name: 'Testbolaget AB' }] } });
    if (p === `/companies/${C}/fiscal-periods`) return send(200, { data: { fiscal_periods: [{ id: P, name: 'År 2026', period_start: '2026-01-01', period_end: '2026-12-31', is_closed: false }] } });
    if (p === `/companies/${C}/reports/kpi`) return send(200, { data: { cashPosition: 10, vatLiability: 2, months: [{ year: 2026, month: 1, income: 100, expenses: 40 }] } });
    if (p === `/companies/${C}/reports/income-statement`) return send(200, { data: { revenue_sections: [sec('In', [['3001', 100]])], expense_sections: [], financial_sections: [] } });
    if (p === `/companies/${C}/reports/balance-sheet`) {
      // Like Accounted: unknown query parameters are refused with VALIDATION_ERROR.
      const keys = [...new URL(req.url, 'http://x').searchParams.keys()];
      if (keys.some((k) => !['period_id', 'as_of', 'to_date'].includes(k))) return send(400, { error: { code: 'VALIDATION_ERROR', message: 'Unknown query parameter' } });
      return send(200, { data: { asset_sections: [], equity_liability_sections: [{ title: 'Moms', rows: [{ account_number: '2611', amount: 250 }] }] } });
    }
    if (p === `/companies/${C}/invoices`) return send(200, { data: [] });
    if (p === `/companies/${C}/supplier-invoices`) return send(403, { error: { code: 'INSUFFICIENT_SCOPE', message: 'suppliers:read saknas' } });
    send(404, { error: { code: 'NOT_FOUND', message: p } });
  });
  return new Promise((r) => srv.listen(0, '127.0.0.1', () => r({ srv, seen, port: srv.address().port })));
}
const freePort = () => new Promise((r) => { const s = http.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => r(p)); }); });
function req(port, p, { method = 'GET', body, headers = {} } = {}) {
  return new Promise((resolve, reject) => {
    const data = body ? JSON.stringify(body) : null;
    const r = http.request({ host: '127.0.0.1', port, path: p, method, headers: { Host: `localhost:${port}`, ...(data ? { 'Content-Type': 'application/json' } : {}), ...headers } }, (res) => {
      let t = ''; res.on('data', (c) => (t += c)); res.on('end', () => { let j = null; try { j = JSON.parse(t); } catch { /* text */ } resolve({ status: res.statusCode, text: t, json: j }); });
    });
    r.on('error', reject); if (data) r.write(data); r.end();
  });
}

test('servern: läser bara, håller nyckeln för sig själv och svarar bara lokalt', async (t) => {
  const fake = await fakeAccounted();
  const port = await freePort();
  const child = spawn(process.execPath, [path.join(__dirname, 'server.js')], { env: { ...process.env, PORT: String(port), NO_OPEN: '1', ACCOUNTED_API_KEY: '', ACCOUNTED_API_URL: `http://127.0.0.1:${fake.port}/api/v1` }, stdio: ['ignore', 'pipe', 'pipe'] });
  t.after(() => { child.kill(); fake.srv.close(); });
  await new Promise((r) => child.stdout.on('data', (d) => { if (String(d).includes('körs på')) r(); }));

  assert.equal((await req(port, '/api/accounted/status')).json.connected, false);
  assert.equal((await req(port, '/api/accounted/income?period_id=x')).status, 400, 'utan nyckel ska inget hämtas');

  const bad = await req(port, '/api/accounted/key', { method: 'POST', body: { key: 'gnubok_sk_wrongwrong1' } });
  assert.equal(bad.status, 401);
  const notKey = await req(port, '/api/accounted/key', { method: 'POST', body: { key: 'hej' } });
  assert.equal(notKey.json.error.code, 'BAD_KEY');

  const ok = await req(port, '/api/accounted/key', { method: 'POST', body: { key: KEY } });
  assert.equal(ok.status, 200);
  assert.equal(ok.json.company_name, 'Testbolaget AB');
  assert.ok(!ok.text.includes(KEY), 'nyckeln får aldrig skickas tillbaka');
  assert.deepEqual(ok.json.scopes, ['reports:read', 'invoices:read']);

  const per = await req(port, '/api/accounted/periods');
  assert.equal(per.json.periods[0].id, P);
  const kpi = await req(port, `/api/accounted/kpi?period_id=${P}`);
  assert.deepEqual(kpi.json.months[0], { label: '', year: 2026, month: 1, income: 100, expenses: 40, net: 60 });
  const inc = await req(port, `/api/accounted/income?period_id=${P}&from=2026-01-01&to=2026-01-31`);
  assert.equal(inc.json.revenue_sections[0].subtotal, 100);
  const bs = await req(port, `/api/accounted/balance?period_id=${P}&as_of=2026-01-31`);
  assert.equal(bs.status, 200, 'balansräkningen ska skickas med de parametrar Accounted godtar');
  assert.equal(bs.json.equity_liability_sections[0].rows[0].amount, 250);
  const un = await req(port, '/api/accounted/unpaid');
  assert.deepEqual(un.json.missing, ['supplier_invoices'], 'en saknad behörighet ska sägas, inte visas som 0 kr');

  assert.equal((await req(port, `/api/accounted/income?period_id=${P}&from=igår&to=2026-01-31`)).status, 400);
  assert.equal((await req(port, '/api/accounted/income', { method: 'POST', body: {} })).status, 404, 'inga skrivande anrop');
  assert.equal((await req(port, '/api/accounted/status', { headers: { Host: 'evil.example' } })).status, 403);
  assert.equal((await req(port, '/api/accounted/status', { headers: { Origin: 'https://evil.example' } })).status, 403);
  assert.equal((await req(port, '/server.js')).status, 403);
  assert.equal((await req(port, '/.git/config')).status, 403);
  assert.equal((await req(port, '/')).status, 200);

  assert.ok(fake.seen.length > 0);
  assert.ok(fake.seen.every((s) => s.method === 'GET'), 'servern får bara läsa från Accounted');

  const out = await req(port, '/api/accounted/logout', { method: 'POST', body: {} });
  assert.equal(out.json.connected, false);
  assert.equal((await req(port, '/api/accounted/periods')).status, 400);
});
