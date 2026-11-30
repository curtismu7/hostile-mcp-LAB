// POST /api/gateway-check is gated by the run mode: in Mock it answers 409 mock_mode before any door is built and
// before any network access, even with a gateway configured; in Real (switched through /api/mode) it still works.
import assert from 'node:assert/strict';
import http from 'node:http';
import test from 'node:test';
import { startHttpServer } from '../src/app.js';
import { createHealth } from '../src/health.js';
import { allPassed, runChecks } from '../src/doctor.js';
import { mockOnly } from '../src/mockonly.js';
import { createSessions } from '../src/session.js';
import { guardNetwork } from './netguard.js';

const KEY = 'k-test-not-a-secret';
async function withApp(gwUrl, fn) {
  const saved = {};
  const set = { HMG_GW_URL: gwUrl, HMG_GW_APPS: 'hostile-mcp', HMG_GW_KEY_TEST_AGENT: KEY, STANDALONE_ENV: '/nonexistent/none' };
  for (const [k, v] of Object.entries(set)) { saved[k] = process.env[k]; process.env[k] = v; }
  const env = { ...process.env };
  const health = createHealth({ demoId: 'hostile-mcp', demoName: 'Hostile MCP', version: '0.1.0', runChecks: () => runChecks({ env }), allPassed, mockOnly, env });
  const server = await startHttpServer(0, '127.0.0.1', { env, health, sessions: createSessions() });
  const base = `http://127.0.0.1:${server.port}`;
  const post = async (p, body) => { const r = await fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }); return { status: r.status, json: await r.json() }; };
  const info = async () => (await fetch(`${base}/api/info`)).json();
  try { await fn({ post, info }); } finally {
    health.stop(); await server.close();
    for (const [k, v] of Object.entries(saved)) { if (v === undefined) delete process.env[k]; else process.env[k] = v; }
  }
}

test('Mock with a gateway configured: /api/gateway-check answers 409 mock_mode and the real network guard records zero attempts', () => withApp('https://gw.example.invalid', async ({ post, info }) => {
  assert.equal((await info()).realAvailable, true);
  assert.equal((await info()).source, 'mock');
  const guard = guardNetwork();
  try {
    for (const body of [{}, { app: 'hostile-mcp', caller: 'test_agent' }]) {
      const r = await post('/api/gateway-check', body);
      assert.equal(r.status, 409);
      assert.equal(r.json.error, 'mock_mode');
      assert.ok(!JSON.stringify(r.json).includes(KEY));
    }
    assert.deepEqual(guard.attempts, []);
  } finally { guard.restore(); }
}));

test('Real (switched on through /api/mode) still makes the gateway check against a loopback stub; switching back to Mock gates it again', async () => {
  const seen = [];
  const stub = http.createServer((req, res) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      const m = body ? JSON.parse(body) : {};
      seen.push(m.method);
      res.setHeader('content-type', 'application/json');
      if (m.method === 'initialize') return res.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { protocolVersion: '2025-06-18', serverInfo: { name: 'stub', version: '1' }, capabilities: {} } }));
      if (m.method === 'tools/list') return res.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, result: { tools: [{ name: 'stub_tool', description: 'x' }] } }));
      if (m.method === 'tools/call') return res.end(JSON.stringify({ jsonrpc: '2.0', id: m.id, error: { code: -32000, message: 'refused by policy' } }));
      res.statusCode = 202; res.end();
    });
  });
  await new Promise((r) => stub.listen(0, '127.0.0.1', r));
  try {
    await withApp(`http://127.0.0.1:${stub.address().port}`, async ({ post, info }) => {
      assert.equal((await post('/api/gateway-check', {})).status, 409);
      assert.deepEqual(seen, [], 'nothing reached the stub in Mock');
      assert.equal((await post('/api/mode', { source: 'real' })).json.source, 'real');
      assert.equal((await info()).source, 'real');
      const r = await post('/api/gateway-check', {});
      assert.equal(r.status, 200);
      assert.equal(r.json.listing.ok, true);
      assert.equal(r.json.listing.tools[0].name, 'stub_tool');
      assert.equal(r.json.refusal.ok, false);
      assert.ok(seen.includes('tools/list') && seen.includes('tools/call'));
      assert.equal((await post('/api/mode', { source: 'mock' })).json.source, 'mock');
      const n = seen.length;
      assert.equal((await post('/api/gateway-check', {})).status, 409);
      assert.equal(seen.length, n, 'back in Mock the stub is not called');
    });
  } finally { await new Promise((r) => stub.close(r)); }
});
