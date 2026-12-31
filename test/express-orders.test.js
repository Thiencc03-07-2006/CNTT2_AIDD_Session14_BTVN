import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {createServer as createNetServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath} from 'node:url';

const repoRoot = fileURLToPath(new URL('..', import.meta.url));

function getFreePort() {
  return new Promise((resolve, reject) => {
    const srv = createNetServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const address = srv.address();
      const port = typeof address === 'object' && address ? address.port : 0;
      srv.close((err) => (err ? reject(err) : resolve(port)));
    });
  });
}

async function waitForServer(baseUrl, child, getLogs) {
  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      throw new Error(`Server exited early with code ${child.exitCode}. Output: ${getLogs()}`);
    }
    try {
      const res = await fetch(`${baseUrl}/api/report`);
      if (res.ok) return;
    } catch {
      // Server not ready yet
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for server at ${baseUrl}. Output: ${getLogs()}`);
}

async function startTestServer(dbPath) {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let logs = '';
  const child = spawn(process.execPath, ['server.js'], {
    cwd: repoRoot,
    env: {...process.env, PORT: String(port), DB_PATH: dbPath},
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (c) => {
    logs += c.toString();
  });
  child.stderr.on('data', (c) => {
    logs += c.toString();
  });
  await waitForServer(baseUrl, child, () => logs);
  return {baseUrl, child, getLogs: () => logs};
}

async function stopTestServer(child) {
  if (child && child.exitCode === null) {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill();
    await Promise.race([exited, new Promise((r) => setTimeout(r, 3000))]);
  }
}

function addCalendarDays(ymd, delta) {
  const [y, m, d] = ymd.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  return (
    dt.getFullYear() +
    '-' +
    String(dt.getMonth() + 1).padStart(2, '0') +
    '-' +
    String(dt.getDate()).padStart(2, '0')
  );
}

describe('Express orders & API contract (Change Request)', () => {
  let tempDir;
  let dbPath;
  let server;

  before(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'laundry-cr-api-'));
    dbPath = join(tempDir, 'fresh.db');
    server = await startTestServer(dbPath);
  });

  after(async () => {
    await stopTestServer(server?.child);
    if (tempDir) rmSync(tempDir, {recursive: true, force: true});
  });

  const pricingCases = [
    {label: 'wash_dry 3kg omitted express', service: 'wash_dry', weight: 3, express: undefined, expectedTotal: 60000, expectedExpress: false, phone: '0920000001'},
    {label: 'wash_dry 3kg express=false', service: 'wash_dry', weight: 3, express: false, expectedTotal: 60000, expectedExpress: false, phone: '0920000002'},
    {label: 'wash_dry 3kg express=true', service: 'wash_dry', weight: 3, express: true, expectedTotal: 78000, expectedExpress: true, phone: '0920000003'},
    {label: 'wash_dry 4.9kg express=true', service: 'wash_dry', weight: 4.9, express: true, expectedTotal: 127400, expectedExpress: true, phone: '0920000004'},
    {label: 'wash_dry 5kg express=false', service: 'wash_dry', weight: 5, express: false, expectedTotal: 90000, expectedExpress: false, phone: '0920000005'},
    {label: 'wash_dry 5kg express=true', service: 'wash_dry', weight: 5, express: true, expectedTotal: 117000, expectedExpress: true, phone: '0920000006'},
    {label: 'wash_dry 5.1kg express=true', service: 'wash_dry', weight: 5.1, express: true, expectedTotal: 119340, expectedExpress: true, phone: '0920000007'},
    {label: 'wash 5kg express=true', service: 'wash', weight: 5, express: true, expectedTotal: 87750, expectedExpress: true, phone: '0920000008'},
    {label: 'wash_iron 5kg express=true', service: 'wash_iron', weight: 5, express: true, expectedTotal: 175500, expectedExpress: true, phone: '0920000009'},
    {label: 'rounding wash 5.55kg express=true', service: 'wash', weight: 5.55, express: true, expectedTotal: 97403, expectedExpress: true, phone: '0920000010'},
    {label: 'rounding wash 0.333kg express=true', service: 'wash', weight: 0.333, express: true, expectedTotal: 6494, expectedExpress: true, phone: '0920000011'},
  ];

  for (const tc of pricingCases) {
    it(`calculates price, express flag, and pickupDate for ${tc.label}`, async () => {
      const payload = {
        customer: `CR ${tc.label}`,
        phone: tc.phone,
        service: tc.service,
        weight: tc.weight,
      };
      if (tc.express !== undefined) payload.express = tc.express;

      const res = await fetch(`${server.baseUrl}/api/orders`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify(payload),
      });
      assert.equal(res.status, 201);
      const created = await res.json();
      assert.equal(created.total, tc.expectedTotal);
      assert.strictEqual(created.express, tc.expectedExpress);
      assert.equal(created.status, 'received');

      const expectedPickup = tc.expectedExpress
        ? created.receivedDate
        : addCalendarDays(created.receivedDate, 2);
      assert.equal(created.pickupDate, expectedPickup);

      const getRes = await fetch(`${server.baseUrl}/api/orders?q=${encodeURIComponent(tc.phone)}`);
      assert.equal(getRes.status, 200);
      const list = await getRes.json();
      assert.equal(list.length, 1);
      assert.equal(list[0].id, created.id);
      assert.equal(list[0].total, tc.expectedTotal);
      assert.strictEqual(list[0].express, tc.expectedExpress);
      assert.equal(list[0].pickupDate, expectedPickup);
    });
  }

  const invalidExpressValues = [
    {label: 'null', value: null, phone: '0921000001'},
    {label: 'number 0', value: 0, phone: '0921000002'},
    {label: 'number 1', value: 1, phone: '0921000003'},
    {label: 'string "false"', value: 'false', phone: '0921000004'},
    {label: 'string "true"', value: 'true', phone: '0921000005'},
    {label: 'array []', value: [], phone: '0921000006'},
    {label: 'object {}', value: {}, phone: '0921000007'},
  ];

  for (const iv of invalidExpressValues) {
    it(`rejects invalid express value (${iv.label}) with HTTP 400 and does not persist`, async () => {
      const res = await fetch(`${server.baseUrl}/api/orders`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          customer: `Invalid ${iv.label}`,
          phone: iv.phone,
          service: 'wash_dry',
          weight: 3,
          express: iv.value,
        }),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.ok(typeof body.error === 'string' && body.error.length > 0);

      const listRes = await fetch(`${server.baseUrl}/api/orders?q=${encodeURIComponent(iv.phone)}`);
      assert.equal(listRes.status, 200);
      const list = await listRes.json();
      assert.equal(list.length, 0);
    });
  }

  it('preserves existing field validations and existing workflows (search, filter, transitions, report)', async () => {
    const badPhone = await fetch(`${server.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({customer: 'Bad Phone', phone: '12345', service: 'wash', weight: 2, express: true}),
    });
    assert.equal(badPhone.status, 400);

    const createRes = await fetch(`${server.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({customer: 'Flow Express', phone: '0922000001', service: 'wash_dry', weight: 3, express: true}),
    });
    assert.equal(createRes.status, 201);
    const order = await createRes.json();
    assert.equal(order.total, 78000);
    assert.strictEqual(order.express, true);

    const badTrans = await fetch(`${server.baseUrl}/api/orders/${order.id}/status`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({status: 'ready'}),
    });
    assert.equal(badTrans.status, 409);

    for (const nextStatus of ['washing', 'ready', 'delivered']) {
      const tr = await fetch(`${server.baseUrl}/api/orders/${order.id}/status`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({status: nextStatus}),
      });
      assert.equal(tr.status, 200);
      const updated = await tr.json();
      assert.equal(updated.status, nextStatus);
      assert.strictEqual(updated.express, true);
    }

    const filteredRes = await fetch(`${server.baseUrl}/api/orders?q=0922000001&status=delivered`);
    assert.equal(filteredRes.status, 200);
    const filtered = await filteredRes.json();
    assert.equal(filtered.length, 1);
    assert.equal(filtered[0].id, order.id);

    const reportRes = await fetch(`${server.baseUrl}/api/report`);
    assert.equal(reportRes.status, 200);
    const report = await reportRes.json();
    assert.ok(report.count >= 2);
    assert.ok(report.revenue >= 45000 + 78000);
  });

  it('enforces CHECK (express IN (0, 1)) on fresh database', () => {
    const db = new DatabaseSync(dbPath);
    try {
      const cols = db.prepare('PRAGMA table_info(orders)').all();
      const expCol = cols.find((c) => c.name === 'express');
      assert.ok(expCol, 'express column must exist');
      assert.equal(expCol.type, 'INTEGER');
      assert.equal(expCol.notnull, 1);
      assert.equal(expCol.dflt_value, '0');

      assert.throws(() => {
        db.prepare(
          'INSERT INTO orders (customer,phone,service,weight,total,status,received_date,pickup_date,delivered_date,express) VALUES (?,?,?,?,?,?,?,?,?,?)'
        ).run('Bad Constraint', '0929999999', 'wash', 1, 15000, 'received', '2026-12-31', '2027-01-02', null, 2);
      }, /CHECK constraint failed/i);
    } finally {
      db.close();
    }
  });
});

describe('Legacy SQLite database migration (Change Request)', () => {
  let tempDir;
  let legacyDbPath;

  before(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'laundry-cr-mig-'));
    legacyDbPath = join(tempDir, 'legacy.db');
    const db = new DatabaseSync(legacyDbPath);
    db.exec(`CREATE TABLE orders (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
      status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT
    )`);
    const ins = db.prepare(
      'INSERT INTO orders (customer,phone,service,weight,total,status,received_date,pickup_date,delivered_date) VALUES (?,?,?,?,?,?,?,?,?)'
    );
    ins.run('Legacy Unfixed 5kg', '0930000001', 'wash_dry', 5, 100000, 'received', '2026-12-20', '2026-12-22', null);
    ins.run('Legacy Delivered', '0930000002', 'wash', 3, 45000, 'delivered', '2026-12-18', '2026-12-20', '2026-12-20');
    db.close();
  });

  after(() => {
    if (tempDir) rmSync(tempDir, {recursive: true, force: true});
  });

  it('migrates legacy 10-column DB idempotently without changing historical prices, dates, or row count', async () => {
    const first = await startTestServer(legacyDbPath);
    try {
      const res = await fetch(`${first.baseUrl}/api/orders`);
      assert.equal(res.status, 200);
      const list = await res.json();
      assert.equal(list.length, 2);
      const legacy1 = list.find((o) => o.id === 1);
      const legacy2 = list.find((o) => o.id === 2);
      assert.equal(legacy1.total, 100000);
      assert.equal(legacy1.pickupDate, '2026-12-22');
      assert.strictEqual(legacy1.express, false);
      assert.equal(legacy2.total, 45000);
      assert.equal(legacy2.pickupDate, '2026-12-20');
      assert.strictEqual(legacy2.express, false);
    } finally {
      await stopTestServer(first.child);
    }

    const second = await startTestServer(legacyDbPath);
    try {
      const res2 = await fetch(`${second.baseUrl}/api/orders`);
      assert.equal(res2.status, 200);
      const list2 = await res2.json();
      assert.equal(list2.length, 2);
      assert.strictEqual(list2[0].express, false);
      assert.strictEqual(list2[1].express, false);
    } finally {
      await stopTestServer(second.child);
    }

    const db = new DatabaseSync(legacyDbPath);
    try {
      const cols = db.prepare('PRAGMA table_info(orders)').all();
      assert.equal(cols.length, 11);
      const expressCols = cols.filter((c) => c.name === 'express');
      assert.equal(expressCols.length, 1);
      assert.equal(expressCols[0].type, 'INTEGER');
      assert.equal(expressCols[0].notnull, 1);
      assert.equal(expressCols[0].dflt_value, '0');

      const integrity = db.prepare('PRAGMA integrity_check').get().integrity_check;
      assert.equal(integrity, 'ok');

      const rows = db.prepare('SELECT * FROM orders ORDER BY id ASC').all();
      assert.equal(rows.length, 2);
      assert.equal(rows[0].express, 0);
      assert.equal(rows[1].express, 0);

      assert.throws(() => {
        db.prepare(
          'INSERT INTO orders (customer,phone,service,weight,total,status,received_date,pickup_date,delivered_date,express) VALUES (?,?,?,?,?,?,?,?,?,?)'
        ).run('Bad Express', '0939999999', 'wash', 1, 15000, 'received', '2026-12-31', '2027-01-02', null, 5);
      }, /CHECK constraint failed/i);
    } finally {
      db.close();
    }
  });
});
