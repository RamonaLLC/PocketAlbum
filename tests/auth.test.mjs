import { test } from 'node:test';
import assert from 'node:assert/strict';
import express from 'express';
import { once } from 'node:events';

test('Firebase account sessions, actor authorization, and real-account isolation', async t => {
  process.env.POCKETALBUM_DB_PATH = ':memory:';
  const { db, initDatabase } = await import('../server/db.ts');
  const { createAccountAuth, initAccountTables, authConfiguration } = await import('../server/auth.ts');
  const { authorizeAccount } = await import('../server/accountAccess.ts');
  const { default: api } = await import('../server/routes.ts');
  db.exec('BEGIN');
  initDatabase({ demo: false });
  initAccountTables();
  db.exec('COMMIT');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n, 0);
  const origin = 'https://pocketalbum.example';
  const claims = (uid, provider = 'password', verified = true, age = 0) => ({
    uid, email_verified: verified, firebase: { sign_in_provider: provider }, auth_time: Math.floor(Date.now() / 1000) - age,
  });
  const valid = new Map([
    ['alice-token', claims('alice')],
    ['bob-token', claims('bob', 'google.com')],
    ['unverified', claims('unverified', 'password', false)],
    ['stale', claims('stale', 'password', true, 600)],
    ['anonymous', claims('anonymous', 'anonymous')],
  ]);
  const revoked = new Set();
  const sessions = new Map();
  const checkToken = async token => {
    const c = valid.get(token);
    if (!c || revoked.has(c.uid)) throw Error('Invalid token');
    return c;
  };
  // Only the provider is mocked. Real session endpoints, API guard, SQLite,
  // cookies, and route logic are exercised through HTTP.
  const provider = {
    verifyIdToken: checkToken,
    createSessionCookie: async token => {
      const cookie = 'session-' + token;
      sessions.set(cookie, await checkToken(token));
      return cookie;
    },
    verifySessionCookie: async cookie => {
      const c = sessions.get(cookie);
      if (!c || revoked.has(c.uid)) throw Error('Invalid session');
      return c;
    },
    revokeRefreshTokens: async uid => { revoked.add(uid); },
  };
  const auth = createAccountAuth({ origin, publicConfig: { apiKey: 'test', authDomain: 'example.test', projectId: 'test', appId: 'test' } }, provider);
  const app = express();
  app.use(express.json());
  app.use('/api/auth', auth.router);
  app.use('/api', ...auth.guard, authorizeAccount(db), api);
  const server = app.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(async () => { await new Promise(resolve => server.close(resolve)); db.close(); });
  const base = 'http://127.0.0.1:' + server.address().port + '/api';
  const request = (path, { cookie, method = 'GET', body, requestOrigin = origin } = {}) =>
    fetch(base + path, { method, headers: { ...(cookie ? { cookie } : {}), Origin: requestOrigin, 'Content-Type': 'application/json' }, body: body === undefined ? undefined : JSON.stringify(body) });
  async function login(token) {
    const response = await request('/auth/session', { method: 'POST', body: { idToken: token } });
    assert.equal(response.status, 200);
    const value = response.headers.get('set-cookie');
    assert.match(value, /__Host-pocketalbum_session=/);
    assert.match(value, /HttpOnly/);
    assert.match(value, /Secure/);
    assert.match(value, /SameSite=Lax/);
    return { id: (await response.json()).userId, cookie: value.split(';')[0] };
  }
  assert.equal((await request('/users')).status, 401);
  assert.equal((await request('/auth/session', { method: 'POST', body: { idToken: 'alice-token' }, requestOrigin: 'https://evil.test' })).status, 403);
  for (const token of ['forged', 'unverified', 'stale', 'anonymous']) {
    assert.equal((await request('/auth/session', { method: 'POST', body: { idToken: token } })).status, 401);
  }
  const alice = await login('alice-token');
  const bob = await login('bob-token');
  assert.notEqual(alice.id, bob.id);
  assert.equal((await login('alice-token')).id, alice.id);
  assert.equal((await request('/auth/me', { cookie: alice.cookie })).status, 200);
  const { COMMUNITY_RULES_VERSION } = await import('../shared/communityRules.ts');
  assert.equal((await (await request('/auth/me', {cookie:alice.cookie})).json()).communityRulesAccepted,false);
  assert.equal((await request('/users', {cookie:alice.cookie})).status,403);
  assert.equal((await request('/collection/item', {method:'POST', cookie:alice.cookie, body:{}})).status,403);
  assert.equal((await request('/auth/community-rules', {method:'POST', body:{accepted:true,version:COMMUNITY_RULES_VERSION}})).status,401);
  assert.equal((await request('/auth/community-rules', {method:'POST', cookie:alice.cookie, body:{accepted:false,version:COMMUNITY_RULES_VERSION}})).status,400);
  assert.equal((await request('/auth/community-rules', {method:'POST', cookie:alice.cookie, body:{accepted:true,version:'old'}})).status,400);
  assert.equal((await request('/auth/community-rules', {method:'POST', cookie:alice.cookie, body:{accepted:true,version:COMMUNITY_RULES_VERSION},requestOrigin:'https://evil.test'})).status,403);
  for (const account of [alice,bob]) {
    assert.equal((await request('/auth/community-rules', {method:'POST', cookie:account.cookie, body:{accepted:true,version:COMMUNITY_RULES_VERSION}})).status,200);
    assert.equal((await (await request('/auth/me', {cookie:account.cookie})).json()).communityRulesAccepted,true);
  }
  assert.equal(db.prepare('SELECT COUNT(*) n FROM community_rules_acceptances').get().n,2);
  assert.equal((await request('/auth/community-rules', {method:'POST', cookie:alice.cookie, body:{accepted:true,version:COMMUNITY_RULES_VERSION}})).status,200);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM community_rules_acceptances').get().n,2);
  const profile = await (await request('/users/' + alice.id, { cookie: alice.cookie })).json();
  assert.equal(profile.is_collection_private, 1);
  assert.equal(profile.is_admin, 0);
  assert.equal(profile.email, undefined);
  assert.equal((await request('/auth/register', { method: 'POST', cookie: alice.cookie, body: { username: 'fake' } })).status, 403);
  assert.equal((await request('/users/' + bob.id, { method: 'PUT', cookie: alice.cookie, body: { username: 'stolen' } })).status, 403);
  assert.equal((await request('/users/' + alice.id, { method: 'PUT', cookie: alice.cookie, body: { username: 'Collector Alice' }, requestOrigin: 'https://evil.test' })).status, 403);
  assert.equal((await request('/friends?user_id=' + bob.id, { cookie: alice.cookie })).status, 403);
  assert.equal((await request('/collection?owner_id=' + bob.id, { cookie: alice.cookie })).status, 403);
  assert.equal((await request('/notifications?user_id=' + bob.id, { cookie: alice.cookie })).status, 403);
  assert.equal((await request('/admin/chat-reports', { cookie: alice.cookie })).status, 403);
  assert.equal((await request('/facebook/queue', { cookie: alice.cookie })).status, 403);
  assert.equal((await request('/news/sources', { cookie: alice.cookie })).status, 403);
  assert.equal((await request('/chat/messages?channel_id=group:private', { cookie: alice.cookie })).status, 403);
  const issue = db.prepare('SELECT id FROM album_issues LIMIT 1').get().id;
  const created = await request('/collection/item', { method: 'POST', cookie: alice.cookie, body: { owner_id: alice.id, issue_id: issue, condition_type: 'raw' } });
  assert.equal(created.status, 201, await created.clone().text());
  const coin = await created.json();
  assert.equal((await request('/collection/item/' + coin.id, { cookie: bob.cookie })).status, 403);
  assert.equal((await request('/collection/item/' + coin.id, { method: 'DELETE', cookie: bob.cookie })).status, 403);
  assert.equal((await request('/collection/item/' + coin.id, { cookie: alice.cookie })).status, 200);
  assert.equal((await request('/collection/item', { method: 'POST', cookie: bob.cookie, body: { owner_id: alice.id, issue_id: issue } })).status, 403);
  assert.equal((await request('/users/' + alice.id, { method: 'PUT', cookie: alice.cookie, body: { username: 'Devin Jenkins', is_admin: 1, is_collection_private: false } })).status, 200);
  assert.equal((await request('/collection/item/' + coin.id, { cookie: bob.cookie })).status, 200);
  db.exec('BEGIN'); initDatabase({ demo: false }); db.exec('COMMIT');
  assert.equal(db.prepare('SELECT is_admin FROM users WHERE id=?').get(alice.id).is_admin, 0);
  assert.equal((await request('/auth/logout', { method: 'POST', cookie: alice.cookie })).status, 200);
  assert.equal((await request('/users', { cookie: alice.cookie })).status, 401);
  assert.equal((await request('/users', { cookie: '__Host-pocketalbum_session=forged' })).status, 401);
  t.mock.method(process, 'emitWarning', () => {});
  process.env.POCKETALBUM_AUTH_MODE = 'preview'; process.env.NODE_ENV = 'production';
  assert.throws(() => authConfiguration(), /forbidden/);
  Object.assign(process.env, {
    FIREBASE_WEB_API_KEY: 'test', FIREBASE_AUTH_DOMAIN: 'example.test', FIREBASE_PROJECT_ID: 'test',
    FIREBASE_WEB_APP_ID: 'test', POCKETALBUM_PUBLIC_ORIGIN: 'http://localhost:3000', PORT: '3000',
    POCKETALBUM_AUTH_MODE: 'local'
  });
  assert.throws(() => authConfiguration(), /forbidden/);
  process.env.NODE_ENV = 'development';
  assert.equal(authConfiguration().localOnly, true);
  process.env.POCKETALBUM_PUBLIC_ORIGIN = 'http://example.test:3000';
  assert.throws(() => authConfiguration(), /Real accounts require/);
  process.env.POCKETALBUM_PUBLIC_ORIGIN = 'http://localhost:3001';
  assert.throws(() => authConfiguration(), /Real accounts require/);
  delete process.env.POCKETALBUM_AUTH_MODE;
  process.env.POCKETALBUM_PUBLIC_ORIGIN = 'http://localhost:3000';
  assert.throws(() => authConfiguration(), /Real accounts require/);
  process.env.POCKETALBUM_PUBLIC_ORIGIN = 'https://staging.example.test';
  assert.equal(authConfiguration().localOnly, false);
  delete process.env.NODE_ENV;

});
