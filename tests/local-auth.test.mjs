import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';

test('loopback-only auth preview issues opaque sessions without an admin credential', async t => {
  process.env.POCKETALBUM_DB_PATH = ':memory:';
  const { db, initDatabase } = await import('../server/db.ts');
  const { createAccountAuth, initAccountTables } = await import('../server/auth.ts');
  db.exec('BEGIN'); initDatabase({ demo: false }); initAccountTables(); db.exec('COMMIT');
  const origin = 'http://localhost:3000';
  const provider = {
    verifyIdToken: async (value, checkRevoked) => {
      assert.equal(checkRevoked, false);
      if (value !== 'verified') throw Error('Invalid token');
      const now = Math.floor(Date.now() / 1000);
      return { uid: 'local-test', name:'Local Tester', email_verified: true, auth_time: now, exp: now + 90,
        firebase: { sign_in_provider: 'google.com' } };
    },
    createSessionCookie: () => { throw Error('Admin API must not be called in keyless preview'); },
    verifySessionCookie: () => { throw Error('Admin API must not be called in keyless preview'); },
  };
  const config = { localOnly: true, ownerFirebaseUid: 'local-test', origin, publicConfig: { apiKey: 'test', authDomain: 'example.test', projectId: 'test', appId: 'test' } };
  const app = express();
  app.use(express.json());
  app.use('/auth', createAccountAuth(config, provider).router);
  const server = app.listen(0,'127.0.0.1');
  await once(server,'listening');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, body, cookie) => fetch(base + path, { method:'POST',
    headers:{ Origin: origin, 'Content-Type':'application/json', ...(cookie ? {cookie} : {}) },
    body:JSON.stringify(body) });
  const age=await post('/auth/age-check',{birthDate:'1990-01-01'});
  assert.equal(age.status,200);
  const ageCookie=age.headers.getSetCookie().find(c=>c.startsWith('__Host-pocketalbum_age=')).split(';')[0];
  assert.equal((await post('/auth/session', {idToken:'forged'},ageCookie)).status, 401);
  const result = await post('/auth/session', {idToken:'verified'},ageCookie);
  assert.equal(result.status, 200);
  const localId = (await result.json()).userId;
  const roles = db.prepare('SELECT is_admin, is_mod FROM users WHERE id=?').get(localId);
  assert.equal(roles.is_admin, 1);
  assert.equal(roles.is_mod, 1);
  const { provisionOwnerAdmin } = await import('../server/ownerAdmin.ts');
  assert.equal(provisionOwnerAdmin(db, 'not-the-owner', 'local-test'), false);
  assert.equal(provisionOwnerAdmin(db, 'unknown', 'unknown'), false);
  const setCookie = result.headers.getSetCookie().find(c=>c.startsWith('__Host-pocketalbum_session='));
  assert.match(setCookie, /__Host-pocketalbum_session=[A-Za-z0-9_-]{43};/);
  assert.match(setCookie, /HttpOnly/); assert.match(setCookie, /Secure/);
  assert.ok(Number(setCookie.match(/Max-Age=(\d+)/)[1]) <= 90);
  const session = setCookie.split(';')[0];
  assert.equal((await fetch(base + '/auth/me', {headers:{cookie:session}})).status, 200);
  assert.equal((await fetch(base + '/auth/me', {headers:{cookie:'__Host-pocketalbum_session=forged'}})).status, 401);
  assert.equal((await post('/auth/logout', {}, session)).status, 200);
  assert.equal((await fetch(base + '/auth/me', {headers:{cookie:session}})).status, 401);
});
