import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {createServer as createNetServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {fileURLToPath, pathToFileURL} from 'node:url';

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

async function stopChild(child) {
  if (child && child.exitCode === null) {
    const exited = new Promise((resolve) => child.once('exit', resolve));
    child.kill();
    await Promise.race([exited, new Promise((r) => setTimeout(r, 3000))]);
  }
}

async function tryStartServer(dbPath, extraNodeArgs = [], extraEnv = {}) {
  const port = await getFreePort();
  const baseUrl = `http://127.0.0.1:${port}`;
  let stdout = '';
  let stderr = '';
  const child = spawn(process.execPath, [...extraNodeArgs, 'server.js'], {
    cwd: repoRoot,
    env: {...process.env, PORT: String(port), DB_PATH: dbPath, ...extraEnv},
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  child.stdout.on('data', (c) => {
    stdout += c.toString();
  });
  child.stderr.on('data', (c) => {
    stderr += c.toString();
  });

  const exitPromise = new Promise((resolve) => {
    child.once('exit', (code, signal) => resolve({exited: true, code, signal}));
  });

  const deadline = Date.now() + 5000;
  while (Date.now() < deadline) {
    if (child.exitCode !== null) {
      await exitPromise;
      return {started: false, code: child.exitCode, stdout, stderr, baseUrl, child};
    }
    try {
      const res = await fetch(`${baseUrl}/api/report?date=2026-12-30`);
      if (res.ok) {
        return {started: true, code: null, stdout, stderr, baseUrl, child};
      }
    } catch {
      // Waiting for socket or early exit
    }
    await new Promise((r) => setTimeout(r, 40));
  }
  await stopChild(child);
  throw new Error(`Timed out waiting for server startup. stdout=${stdout} stderr=${stderr}`);
}

function createFixtureDb(dir, name, createTableSql, seedRow = true) {
  const dbPath = join(dir, name);
  const db = new DatabaseSync(dbPath);
  db.exec(createTableSql);
  if (seedRow) {
    db.prepare(
      'INSERT INTO orders (customer,phone,service,weight,total,status,received_date,pickup_date,delivered_date,express) VALUES (?,?,?,?,?,?,?,?,?,?)'
    ).run('Fixture Customer', '0940000001', 'wash', 3, 45000, 'received', '2026-12-30', '2027-01-01', null, 0);
  }
  db.close();
  return dbPath;
}

describe('REV-01 — Existing express column schema compatibility validation', () => {
  let tempDir;

  before(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'laundry-rev01-'));
  });

  after(() => {
    if (tempDir) rmSync(tempDir, {recursive: true, force: true});
  });

  it('SCHEMA-01: accepts valid existing schema and preserves data without re-migrating', async () => {
    const dbPath = createFixtureDb(
      tempDir,
      'schema-01.db',
      `CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
        status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT,
        express INTEGER NOT NULL DEFAULT 0 CHECK (express IN (0, 1))
      )`
    );
    const res = await tryStartServer(dbPath);
    try {
      assert.equal(res.started, true, `Expected startup to succeed, stderr: ${res.stderr}`);
      const listRes = await fetch(`${res.baseUrl}/api/orders`);
      const list = await listRes.json();
      assert.equal(list.length, 1);
      assert.strictEqual(list[0].express, false);
    } finally {
      await stopChild(res.child);
    }
  });

  it('SCHEMA-02: rejects existing express column missing DEFAULT 0 even when table already has rows', async () => {
    const dbPath = createFixtureDb(
      tempDir,
      'schema-02.db',
      `CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
        status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT,
        express INTEGER NOT NULL CHECK (express IN (0, 1))
      )`
    );
    const res = await tryStartServer(dbPath);
    try {
      assert.equal(res.started, false, 'Expected startup to reject express column missing DEFAULT 0');
      assert.notEqual(res.code, 0);
      assert.match(res.stderr, /Incompatible orders\.express schema/i);

      const db = new DatabaseSync(dbPath, {readOnly: true});
      assert.equal(db.prepare('SELECT COUNT(*) AS c FROM orders').get().c, 1);
      db.close();
    } finally {
      await stopChild(res.child);
    }
  });

  it('SCHEMA-03: rejects existing express column with DEFAULT 1 instead of DEFAULT 0', async () => {
    const dbPath = createFixtureDb(
      tempDir,
      'schema-03.db',
      `CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
        status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT,
        express INTEGER NOT NULL DEFAULT 1 CHECK (express IN (0, 1))
      )`
    );
    const res = await tryStartServer(dbPath);
    try {
      assert.equal(res.started, false, 'Expected startup to reject express column with DEFAULT 1');
      assert.notEqual(res.code, 0);
      assert.match(res.stderr, /Incompatible orders\.express schema/i);

      const db = new DatabaseSync(dbPath, {readOnly: true});
      assert.equal(db.prepare('SELECT COUNT(*) AS c FROM orders').get().c, 1);
      db.close();
    } finally {
      await stopChild(res.child);
    }
  });

  it('SCHEMA-04: rejects existing express column missing CHECK (express IN (0, 1))', async () => {
    const dbPath = createFixtureDb(
      tempDir,
      'schema-04.db',
      `CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
        status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT,
        express INTEGER NOT NULL DEFAULT 0
      )`
    );
    const res = await tryStartServer(dbPath);
    try {
      assert.equal(res.started, false, 'Expected startup to reject express column missing CHECK constraint');
      assert.notEqual(res.code, 0);
      assert.match(res.stderr, /Incompatible orders\.express schema/i);
    } finally {
      await stopChild(res.child);
    }
  });

  it('SCHEMA-05: rejects existing express column with non-INTEGER type (TEXT)', async () => {
    const dbPath = createFixtureDb(
      tempDir,
      'schema-05.db',
      `CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
        status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT,
        express TEXT NOT NULL DEFAULT '0' CHECK (express IN ('0', '1'))
      )`,
      false
    );
    const res = await tryStartServer(dbPath);
    try {
      assert.equal(res.started, false);
      assert.notEqual(res.code, 0);
      assert.match(res.stderr, /Incompatible orders\.express schema/i);
    } finally {
      await stopChild(res.child);
    }
  });

  it('SCHEMA-06: rejects nullable existing express column', async () => {
    const dbPath = createFixtureDb(
      tempDir,
      'schema-06.db',
      `CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
        status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT,
        express INTEGER DEFAULT 0 CHECK (express IN (0, 1))
      )`
    );
    const res = await tryStartServer(dbPath);
    try {
      assert.equal(res.started, false);
      assert.notEqual(res.code, 0);
      assert.match(res.stderr, /Incompatible orders\.express schema/i);
    } finally {
      await stopChild(res.child);
    }
  });

  it('SCHEMA-07: accepts equivalent supported SQL formatting (case, whitespace, CHECK spacing)', async () => {
    const dbPath = createFixtureDb(
      tempDir,
      'schema-07.db',
      `CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
        status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT,
        express integer not null default (0) check ( express in ( 0 , 1 ) )
      )`
    );
    const res = await tryStartServer(dbPath);
    try {
      assert.equal(res.started, true, `Expected equivalent SQL formatting to pass, stderr: ${res.stderr}`);
      const listRes = await fetch(`${res.baseUrl}/api/orders`);
      const list = await listRes.json();
      assert.equal(list.length, 1);
      assert.strictEqual(list[0].express, false);
    } finally {
      await stopChild(res.child);
    }
  });
});

describe('REV-02 — Deterministic clock & calendar boundary tests', () => {
  let tempDir;
  let preloadUrl;

  before(() => {
    tempDir = mkdtempSync(join(tmpdir(), 'laundry-rev02-'));
    const preloadPath = join(tempDir, 'fake-clock-preload.mjs');
    writeFileSync(
      preloadPath,
      `
const RealDate = globalThis.Date;
const baseParts = JSON.parse(process.env.FAKE_CLOCK_BASE || '[2026,11,31,23,59,59,999]');
const stepMs = Number(process.env.FAKE_CLOCK_STEP_MS || '0');
let calls = 0;
class FakeDate extends RealDate {
  constructor(...args) {
    if (args.length === 0) {
      const baseMs = new RealDate(...baseParts).getTime();
      super(baseMs + calls * stepMs);
      calls += 1;
    } else {
      super(...args);
    }
  }
  static now() {
    return new FakeDate().getTime();
  }
}
globalThis.Date = FakeDate;
`
    );
    preloadUrl = pathToFileURL(preloadPath).href;
  });

  after(() => {
    if (tempDir) rmSync(tempDir, {recursive: true, force: true});
  });

  async function runWithFakeClock(dbName, baseParts, stepMs, fn) {
    const dbPath = createFixtureDb(
      tempDir,
      dbName,
      `CREATE TABLE orders (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        customer TEXT, phone TEXT, service TEXT, weight REAL, total INTEGER,
        status TEXT, received_date TEXT, pickup_date TEXT, delivered_date TEXT,
        express INTEGER NOT NULL DEFAULT 0 CHECK (express IN (0, 1))
      )`
    );
    const res = await tryStartServer(dbPath, ['--import', preloadUrl], {
      FAKE_CLOCK_BASE: JSON.stringify(baseParts),
      FAKE_CLOCK_STEP_MS: String(stepMs),
    });
    try {
      assert.equal(res.started, true, `Failed to start with fake clock: ${res.stderr}`);
      await fn(res.baseUrl);
    } finally {
      await stopChild(res.child);
    }
  }

  it('uses a single timestamp per POST /api/orders request across midnight rollover (23:59:59.999 -> +2ms)', async () => {
    await runWithFakeClock('midnight-normal.db', [2026, 11, 31, 23, 59, 59, 999], 2, async (baseUrl) => {
      const r1 = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({customer: 'Midnight Normal', phone: '0941000001', service: 'wash', weight: 2, express: false}),
      });
      assert.equal(r1.status, 201);
      const normal = await r1.json();
      assert.equal(normal.receivedDate, '2026-12-31');
      assert.equal(normal.pickupDate, '2027-01-02');
    });

    await runWithFakeClock('midnight-express.db', [2026, 11, 31, 23, 59, 59, 999], 2, async (baseUrl) => {
      const r2 = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({customer: 'Midnight Express', phone: '0941000009', service: 'wash', weight: 2, express: true}),
      });
      assert.equal(r2.status, 201);
      const exp = await r2.json();
      assert.equal(exp.receivedDate, '2026-12-31');
      assert.equal(exp.pickupDate, '2026-12-31');
    });
  });

  it('handles month boundary (Jan 30 / Jan 31) for normal and express orders', async () => {
    await runWithFakeClock('month-jan30.db', [2026, 0, 30, 10, 0, 0, 0], 0, async (baseUrl) => {
      const r = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({customer: 'Jan30 Normal', phone: '0941000002', service: 'wash', weight: 2, express: false}),
      });
      const order = await r.json();
      assert.equal(order.receivedDate, '2026-01-30');
      assert.equal(order.pickupDate, '2026-02-01');
    });

    await runWithFakeClock('month-jan31.db', [2026, 0, 31, 10, 0, 0, 0], 0, async (baseUrl) => {
      const r = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({customer: 'Jan31 Express', phone: '0941000003', service: 'wash', weight: 2, express: true}),
      });
      const order = await r.json();
      assert.equal(order.receivedDate, '2026-01-31');
      assert.equal(order.pickupDate, '2026-01-31');
    });
  });

  it('handles year boundary (Dec 30 -> Jan 1) and leap-year boundary (2024-02-28 vs 2025-02-28)', async () => {
    await runWithFakeClock('year-dec30.db', [2026, 11, 30, 12, 0, 0, 0], 0, async (baseUrl) => {
      const r = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({customer: 'Dec30 Normal', phone: '0941000004', service: 'wash', weight: 2, express: false}),
      });
      const order = await r.json();
      assert.equal(order.receivedDate, '2026-12-30');
      assert.equal(order.pickupDate, '2027-01-01');
    });

    await runWithFakeClock('leap-2024.db', [2024, 1, 28, 12, 0, 0, 0], 0, async (baseUrl) => {
      const r = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({customer: 'Leap 2024', phone: '0941000005', service: 'wash', weight: 2, express: false}),
      });
      const order = await r.json();
      assert.equal(order.receivedDate, '2024-02-28');
      assert.equal(order.pickupDate, '2024-03-01');
    });

    await runWithFakeClock('nonleap-2025.db', [2025, 1, 28, 12, 0, 0, 0], 0, async (baseUrl) => {
      const r = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({customer: 'NonLeap 2025', phone: '0941000006', service: 'wash', weight: 2, express: false}),
      });
      const order = await r.json();
      assert.equal(order.receivedDate, '2025-02-28');
      assert.equal(order.pickupDate, '2025-03-02');
    });
  });
});

describe('REV-03 — Express order cancellation coverage', () => {
  let tempDir;
  let server;

  before(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'laundry-rev03-'));
    const dbPath = join(tempDir, 'cancel.db');
    server = await tryStartServer(dbPath);
    assert.equal(server.started, true);
  });

  after(async () => {
    await stopChild(server?.child);
    if (tempDir) rmSync(tempDir, {recursive: true, force: true});
  });

  it('cancels an express order without changing total/pickupDate, excludes it from revenue, and rejects post-cancel transitions', async () => {
    const beforeReport = await (await fetch(`${server.baseUrl}/api/report`)).json();

    const createRes = await fetch(`${server.baseUrl}/api/orders`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({customer: 'Cancel Express', phone: '0942000001', service: 'wash_dry', weight: 3, express: true}),
    });
    assert.equal(createRes.status, 201);
    const created = await createRes.json();
    assert.equal(created.total, 78000);
    assert.strictEqual(created.express, true);
    assert.equal(created.pickupDate, created.receivedDate);

    const cancelRes = await fetch(`${server.baseUrl}/api/orders/${created.id}/status`, {
      method: 'POST',
      headers: {'content-type': 'application/json'},
      body: JSON.stringify({status: 'cancelled'}),
    });
    assert.equal(cancelRes.status, 200);
    const cancelled = await cancelRes.json();
    assert.equal(cancelled.status, 'cancelled');
    assert.strictEqual(cancelled.express, true);
    assert.equal(cancelled.total, 78000);
    assert.equal(cancelled.pickupDate, created.receivedDate);
    assert.equal(cancelled.deliveredDate, null);

    const afterReport = await (await fetch(`${server.baseUrl}/api/report`)).json();
    assert.equal(afterReport.count, beforeReport.count);
    assert.equal(afterReport.revenue, beforeReport.revenue);

    for (const invalidNext of ['washing', 'ready', 'delivered']) {
      const tr = await fetch(`${server.baseUrl}/api/orders/${created.id}/status`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({status: invalidNext}),
      });
      assert.equal(tr.status, 409);
    }
  });
});
