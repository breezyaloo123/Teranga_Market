'use strict';
const test = require('node:test');
const assert = require('node:assert');
const http = require('node:http');
const { createClient } = require('../src/utils/resilience');

test("le circuit breaker s'ouvre après des pannes répétées", async () => {
  let hits = 0;
  const srv = http.createServer((_q, r) => { hits += 1; r.statusCode = 500; r.end('{}'); });
  await new Promise((ok) => srv.listen(0, ok));
  const c = createClient({ name: 'fake', baseUrl: `http://127.0.0.1:${srv.address().port}`, retries: 0, failureThreshold: 2, resetMs: 60000 });
  await assert.rejects(() => c.request('GET', '/'), { code: 'upstream_unavailable' });
  await assert.rejects(() => c.request('GET', '/'), { code: 'upstream_unavailable' });
  await assert.rejects(() => c.request('GET', '/'), { code: 'circuit_open' }); // n'atteint plus le serveur
  assert.strictEqual(hits, 2);
  srv.close();
});

test("un 4xx est un résultat métier : il ne compte pas comme une panne", async () => {
  const srv = http.createServer((_q, r) => { r.statusCode = 409; r.end('{"error":"x"}'); });
  await new Promise((ok) => srv.listen(0, ok));
  const c = createClient({ name: 'fake', baseUrl: `http://127.0.0.1:${srv.address().port}`, retries: 0, failureThreshold: 1 });
  for (let i = 0; i < 3; i += 1) assert.strictEqual((await c.request('GET', '/')).status, 409);
  assert.strictEqual(c.breaker.state, 'closed');
  srv.close();
});
