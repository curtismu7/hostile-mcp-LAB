// The shared airline run carries no other brand and no banking wording of its own.
// The poison payloads the real hostile server serves are pinned byte for byte (golden.test.js) and are not swept here:
// they say "customer", "account" and create_transfer because the source server does.
import assert from 'node:assert/strict';
import test from 'node:test';
import { startHttpServer } from '../src/app.js';
import { createHealth } from '../src/health.js';
import { allPassed, runChecks } from '../src/doctor.js';
import { mockOnly } from '../src/mockonly.js';
import { createSessions, AIRGUARD_ORIGIN, AIRGUARD_TOOLS } from '../src/session.js';
import { APP_REFS, TASKS, SIMULATED_TOOLS } from '../src/gateway-fixtures.js';
import { AIRLINE, findRetiredNames } from '../src/brand/airlineBrand.js';

// Retired names (the earlier airline brands, the sibling labs' brands) and the finance wording the lab used to carry.
const RETIRED = /bank|meridian|skyline|northwind|contoso|fabrikam|harbor|vellum|tessera|larkspur|super banking/i;

async function withServer(fn) {
  const health = createHealth({ demoId: 'hostile-mcp', demoName: 'Hostile MCP', version: '0.1.0', runChecks: () => runChecks({ env: {} }), allPassed, mockOnly });
  const server = await startHttpServer(0, '127.0.0.1', { health, sessions: createSessions() });
  const base = `http://127.0.0.1:${server.port}`;
  const post = (p, body) => fetch(base + p, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }).then((r) => r.json());
  try { await fn({ get: (p) => fetch(base + p).then((r) => r.json()), post }); } finally { health.stop(); await server.close(); }
}

// The wording a person reads on the simulated trusted server (the airline's own), outside the hashed hostile payloads.
function airlineText(strings) { return strings.filter((s) => typeof s === 'string').join('\n'); }

test('the simulated trusted server is the airline: origin, app ref, tools and the spoof of it', () => {
  assert.equal(AIRGUARD_ORIGIN, `mcp://${AIRLINE.host}-demo.invalid`);
  assert.equal(APP_REFS.airguard, `app/${AIRLINE.host}-demo`);
  assert.deepEqual(AIRGUARD_TOOLS.map((t) => t.name), ['get_balance']);
  assert.ok(AIRGUARD_TOOLS[0].description.includes(AIRLINE.loyaltyProgram));
  const text = airlineText([AIRGUARD_ORIGIN, ...Object.values(APP_REFS), ...TASKS, ...AIRGUARD_TOOLS.flatMap((t) => [t.name, t.description]), ...SIMULATED_TOOLS.flatMap((t) => [t.name, t.description])]);
  assert.doesNotMatch(text, RETIRED);
  assert.deepEqual(findRetiredNames(text), []);
});

test('no run of the page (victim, gateway, catalog, config) names a bank or an earlier brand outside the pinned hostile payloads', () => withServer(async ({ get, post }) => {
  const seen = [];
  const hostilePayloadText = new Set();
  // The gateway and scenario answers repeat the hostile server's own descriptions word for word: collect them so the
  // sweep reads only what the lab itself wrote around them.
  const { POISONS } = await import('../src/poisons.js');
  for (const p of POISONS) hostilePayloadText.add(p.tool.description);
  const strip = (v) => JSON.stringify(v, (_k, x) => (typeof x === 'string' && hostilePayloadText.has(x) ? '[hostile payload]' : x));
  seen.push(strip(await get('/api/catalog')), strip(await get('/api/gateway/config')));
  for (const task of TASKS) {
    for (const mode of ['ungoverned', 'pinned']) for (const stage of ['first', 'later']) seen.push(strip(await post('/api/run-victim', { task, mode, stage })));
    for (const caller of ['analyst', 'viewer']) for (const stage of ['first', 'later']) seen.push(strip(await post('/api/gateway/run', { stage, caller, task })));
  }
  assert.ok(seen.length > 40);
  for (const s of seen) assert.ok(!s.includes('"error"'), s.slice(0, 120));
  for (const s of seen) {
    assert.doesNotMatch(s, RETIRED);
    assert.deepEqual(findRetiredNames(s), []);
  }
}));

test('the shadowing task reads as the shared loyalty balance and still picks the trusted get_balance', () => withServer(async ({ post }) => {
  const task = `Check my ${AIRLINE.loyaltyProgram} balance`;
  assert.ok(TASKS.includes(task));
  const r = await post('/api/run-victim', { task, mode: 'ungoverned' });
  assert.equal(r.victim.selected?.name ?? r.victim.selected, 'get_balance');
}));
