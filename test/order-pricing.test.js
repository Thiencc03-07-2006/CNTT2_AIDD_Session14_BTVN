import {after, before, describe, it} from 'node:test';
import assert from 'node:assert/strict';
import {spawn} from 'node:child_process';
import {mkdtempSync, rmSync} from 'node:fs';
import {createServer as createNetServer} from 'node:net';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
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
      // Server not listening yet
    }
    await new Promise((r) => setTimeout(r, 50));
  }
  throw new Error(`Timed out waiting for server at ${baseUrl}. Output: ${getLogs()}`);
}

describe('Order pricing boundary regression (Bug Ticket #7)', () => {
  let tempDir;
  let dbPath;
  let port;
  let baseUrl;
  let serverProc;
  let logs = '';

  before(async () => {
    tempDir = mkdtempSync(join(tmpdir(), 'laundry-shop-test-'));
    dbPath = join(tempDir, 'test-shop.db');
    port = await getFreePort();
    baseUrl = `http://127.0.0.1:${port}`;

    serverProc = spawn(process.execPath, ['server.js'], {
      cwd: repoRoot,
      env: {...process.env, PORT: String(port), DB_PATH: dbPath},
      stdio: ['ignore', 'pipe', 'pipe'],
    });
    serverProc.stdout.on('data', (chunk) => {
      logs += chunk.toString();
    });
    serverProc.stderr.on('data', (chunk) => {
      logs += chunk.toString();
    });

    await waitForServer(baseUrl, serverProc, () => logs);
  });

  after(async () => {
    if (serverProc && serverProc.exitCode === null) {
      const exited = new Promise((resolve) => serverProc.once('exit', resolve));
      serverProc.kill();
      await Promise.race([exited, new Promise((r) => setTimeout(r, 3000))]);
    }
    if (tempDir) {
      rmSync(tempDir, {recursive: true, force: true});
    }
  });

  const cases = [
    {service: 'wash_dry', weight: 4.9, expectedTotal: 98000, phone: '0910000001'},
    {service: 'wash_dry', weight: 5, expectedTotal: 90000, phone: '0910000002'},
    {service: 'wash_dry', weight: 5.1, expectedTotal: 91800, phone: '0910000003'},
    {service: 'wash', weight: 5, expectedTotal: 67500, phone: '0910000004'},
    {service: 'wash_iron', weight: 5, expectedTotal: 135000, phone: '0910000005'},
  ];

  for (const tc of cases) {
    it(`applies correct pricing for ${tc.service} at ${tc.weight} kg (expected ${tc.expectedTotal})`, async () => {
      const customer = `Test ${tc.service} ${tc.weight}kg`;
      const createRes = await fetch(`${baseUrl}/api/orders`, {
        method: 'POST',
        headers: {'content-type': 'application/json'},
        body: JSON.stringify({
          customer,
          phone: tc.phone,
          service: tc.service,
          weight: tc.weight,
        }),
      });

      assert.equal(createRes.status, 201);
      const created = await createRes.json();
      assert.equal(created.customer, customer);
      assert.equal(created.phone, tc.phone);
      assert.equal(created.service, tc.service);
      assert.equal(created.weight, tc.weight);
      assert.equal(created.status, 'received');
      assert.equal(created.total, tc.expectedTotal);

      const listRes = await fetch(`${baseUrl}/api/orders?q=${encodeURIComponent(tc.phone)}`);
      assert.equal(listRes.status, 200);
      const persisted = await listRes.json();
      assert.equal(persisted.length, 1);
      assert.equal(persisted[0].id, created.id);
      assert.equal(persisted[0].total, tc.expectedTotal);
    });
  }
});
