'use strict';
process.env.JWT_SECRET = 'test-secret';
process.env.SERVICE_API_KEY = 'test-key';
const test = require('node:test');
const assert = require('node:assert');
const express = require('express');
const jwt = require('jsonwebtoken');
const { observability } = require('../src/middleware/observability');
const { authenticate, requireRole } = require('../src/middleware/authenticate');
const { errorHandler } = require('../src/middleware/errorHandler');

const tok = (roles, typ = 'access') => jwt.sign({ roles, typ }, 'test-secret', { subject: 'u1', expiresIn: 60 });

test('401 / 403 / 200 selon jeton et rôle', async () => {
  const app = express();
  app.use(observability().middleware);
  app.get('/admin-only', authenticate, requireRole('admin'), (_q, r) => r.json({ ok: true }));
  app.use(errorHandler);
  const srv = await new Promise((ok) => { const s = app.listen(0, () => ok(s)); });
  const url = `http://127.0.0.1:${srv.address().port}/admin-only`;
  const call = (h) => fetch(url, { headers: h }).then((r) => r.status);

  assert.strictEqual(await call({}), 401);                                                       // sans jeton
  assert.strictEqual(await call({ authorization: `Bearer ${tok(['admin'], 'refresh')}` }), 401); // refresh refusé
  assert.strictEqual(await call({ authorization: `Bearer ${tok(['analyst'])}` }), 403);          // mauvais rôle
  assert.strictEqual(await call({ authorization: `Bearer ${tok(['admin'])}` }), 200);            // bon rôle
  assert.strictEqual(await call({ 'x-api-key': 'test-key' }), 403);                              // service_account != admin
  srv.close();
});
