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
  const {NewsService}=await import('../server/newsService.ts');
  db.exec('BEGIN');
  initDatabase({ demo: false });
  initAccountTables();
  db.exec('COMMIT');
  NewsService.initTables({demo:false});
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n, 0);
  const origin = 'https://pocketalbum.example';
  const claims = (uid, provider = 'password', verified = true, age = 0) => ({
    uid, name: 'Alice Collector', email_verified: verified, firebase: { sign_in_provider: provider }, auth_time: Math.floor(Date.now() / 1000) - age,
  });
  const valid = new Map([
    ['alice-token', claims('alice')],
    ['bob-token', claims('bob', 'google.com')],
    ['owner-token',{...claims('test-owner','google.com'),name:'Owner Example'}],
    ['no-name-token',{...claims('no-name','google.com'),name:undefined}],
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
  const auth = createAccountAuth({ origin, ownerFirebaseUid:'test-owner', publicConfig: { apiKey: 'test', authDomain: 'example.test', projectId: 'test', appId: 'test' } }, provider);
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
  function findCookie(response,name){
    const value=response.headers.getSetCookie().find(c=>c.startsWith(name+'='));
    assert.ok(value,name+' missing');
    return value;
  }
  async function adultGate(){
    const response=await request('/auth/age-check',{method:'POST',body:{birthDate:'1990-01-01'}});
    assert.equal(response.status,200);
    return findCookie(response,'__Host-pocketalbum_age').split(';')[0];
  }
  async function login(token) {
    const response = await request('/auth/session', { method: 'POST', cookie:await adultGate(), body: { idToken: token } });
    assert.equal(response.status, 200);
    const value = findCookie(response,'__Host-pocketalbum_session');
    assert.match(value, /__Host-pocketalbum_session=/);
    assert.match(value, /HttpOnly/);
    assert.match(value, /Secure/);
    assert.match(value, /SameSite=Lax/);
    return { id: (await response.json()).userId, cookie: value.split(';')[0] };
  }
  assert.equal((await request('/users')).status, 401);
  assert.equal((await request('/auth/session', { method: 'POST', body: { idToken: 'alice-token' }, requestOrigin: 'https://evil.test' })).status, 403);
  assert.equal((await request('/auth/session',{method:'POST',body:{idToken:'alice-token'}})).status,403);
  const under=await request('/auth/age-check',{method:'POST',body:{birthDate:new Date(Date.now()-365*24*60*60*1000).toISOString().slice(0,10)}});
  assert.equal(under.status,403);
  const underCookie=findCookie(under,'__Host-pocketalbum_age').split(';')[0];
  assert.equal((await request('/auth/age-check',{method:'POST',cookie:underCookie,body:{birthDate:'1990-01-01'}})).status,403);
  assert.equal((await request('/auth/session',{method:'POST',cookie:underCookie,body:{idToken:'alice-token'}})).status,403);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n,0);
  for (const token of ['forged', 'unverified', 'stale', 'anonymous']) {
    assert.equal((await request('/auth/session', { method: 'POST', cookie:await adultGate(), body: { idToken: token } })).status, 401);
  }
  const missingName=await request('/auth/session',{method:'POST',cookie:await adultGate(),body:{idToken:'no-name-token'}});
  assert.equal(missingName.status,422);
  assert.equal((await missingName.json()).code,'NAME_REQUIRED');
  assert.equal(db.prepare('SELECT COUNT(*) n FROM users').get().n,0);
  const alice = await login('alice-token');
  const bob = await login('bob-token');
  assert.equal(db.prepare('SELECT username FROM users WHERE id=?').get(alice.id).username,'Alice_Collector');
  assert.equal(db.prepare('SELECT username FROM users WHERE id=?').get(bob.id).username,'Alice_Collector1');
  const third=await request('/auth/session',{method:'POST',cookie:await adultGate(),body:{idToken:'no-name-token',firstName:'ALICE',lastName:'COLLECTOR'}});
  assert.equal(third.status,200);
  const thirdId=(await third.json()).userId;
  assert.equal(db.prepare('SELECT username FROM users WHERE id=?').get(thirdId).username,'ALICE_COLLECTOR2');
  // Remove only the disposable third test fixture before existing count assertions.
  db.prepare('DELETE FROM auth_sessions WHERE firebase_uid=?').run('no-name');
  db.prepare('DELETE FROM age_eligibility_checks WHERE user_id=?').run(thirdId);
  db.prepare('DELETE FROM auth_identities WHERE user_id=?').run(thirdId);
  db.prepare('DELETE FROM users WHERE id=?').run(thirdId);
  assert.notEqual(alice.id, bob.id);
  assert.equal((await login('alice-token')).id, alice.id);
  assert.equal((await request('/auth/me', { cookie: alice.cookie })).status, 200);
  assert.equal((await (await request('/auth/me',{cookie:alice.cookie})).json()).ageEligible,true);
  assert.equal(db.prepare('SELECT COUNT(*) n FROM age_eligibility_checks').get().n,2);
  assert.ok(!db.prepare("PRAGMA table_info('age_eligibility_checks')").all().some(col=>String(col.name).includes('birth')));
  // Already signed-in accounts without a prior eligibility record cannot use app routes.
  db.prepare('DELETE FROM age_eligibility_checks WHERE user_id=?').run(alice.id);
  assert.equal((await request('/users',{cookie:alice.cookie})).status,403);
  assert.equal((await request('/auth/age-confirm',{method:'POST',cookie:alice.cookie})).status,403);
  assert.equal((await request('/auth/age-confirm',{method:'POST',cookie:alice.cookie+'; '+await adultGate()})).status,200);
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
  assert.equal(profile.username,'Alice_Collector');
  assert.equal((await request('/users/'+alice.id,{method:'PUT',cookie:alice.cookie,body:{username:' alice_collector1 '}})).status,409);
  assert.equal((await request('/users/'+alice.id,{method:'PUT',cookie:alice.cookie,body:{username:'ALICE_COLLECTOR'}})).status,200);
  assert.equal((await login('alice-token')).id,alice.id);
  assert.equal(db.prepare('SELECT username FROM users WHERE id=?').get(alice.id).username,'ALICE_COLLECTOR');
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
  // Exercise the real community and admin endpoints, not a client-only filter.
  const owner=await login('owner-token');
  assert.equal((await request('/auth/community-rules',{method:'POST',cookie:owner.cookie,body:{accepted:true,version:COMMUNITY_RULES_VERSION}})).status,200);
  const adminReq=(path,body,method='POST')=>request(path,{method,cookie:owner.cookie,body});
  const get=(path,account)=>request(path,{cookie:account.cookie}).then(r=>r.json());
  const post=(path,account,body)=>request(path,{method:'POST',cookie:account.cookie,body});
  assert.equal((await request('/admin/hub/accounts',{cookie:alice.cookie})).status,403);
  assert.equal((await request('/admin/hub/accounts',{cookie:owner.cookie})).status,200);
  assert.equal((await post('/admin/hub/accounts/'+bob.id,alice,{action:'ban',reason:'forged'})).status,403);
  assert.equal((await adminReq('/admin/hub/accounts/'+owner.id,{action:'ban',reason:'owner protected'})).status,403);
  assert.equal((await post('/community/reports',bob,{kind:'coin',content_id:'wrong',reason:'invalid'})).status,404);
  assert.equal((await post('/community/reports',alice,{kind:'coin',content_id:coin.id,reason:'own content'})).status,404);
  const reportBody={kind:'coin',content_id:coin.id,reason:'Objectionable photo'};
  assert.equal((await post('/community/reports',bob,reportBody)).status,201);
  assert.equal((await post('/community/reports',bob,reportBody)).status,409);
  assert.equal((await request('/admin/community-reports',{cookie:bob.cookie})).status,403);
  const reports=await get('/admin/community-reports',owner);
  assert.equal(reports.length,1);
  assert.equal(reports[0].subject_id,alice.id);
  assert.equal((await adminReq('/admin/community-reports/'+reports[0].id+'/resolve',{decision:'hide',reason:'Reviewed report'})).status,200);
  assert.equal((await request('/collection/item/'+coin.id,{cookie:bob.cookie})).status,403);
  assert.equal((await get('/collection?owner_id='+alice.id,bob)).length,0);
  assert.equal((await request('/collection/item/'+coin.id,{cookie:alice.cookie})).status,200);
  assert.equal((await adminReq('/admin/community-hidden/coin/'+coin.id,{reason:'Restored after review'},'DELETE')).status,200);
  assert.equal((await request('/collection/item/'+coin.id,{cookie:bob.cookie})).status,200);
  const now=new Date().toISOString();
  db.prepare("INSERT INTO chat_messages(id,sender_id,channel_id,content,created_at) VALUES('safety-msg-a',?,'universal','Hello',?)").run(alice.id,now);
  db.prepare("INSERT INTO chat_messages(id,sender_id,channel_id,content,created_at) VALUES('safety-msg-b',?,'universal','Hello from Bob',?)").run(bob.id,now);
  db.prepare("INSERT INTO chat_groups(id,name,leader_id,created_at,updated_at,is_public) VALUES('safety-group','Safety Group',?,?,?,1)").run(alice.id,now,now);
  db.prepare("INSERT INTO chat_group_members(id,group_id,user_id,role,joined_at) VALUES('ma','safety-group',?,'leader',?)").run(alice.id,now);
  db.prepare("INSERT INTO chat_group_members(id,group_id,user_id,role,joined_at) VALUES('mb','safety-group',?,'member',?)").run(bob.id,now);
  db.prepare("INSERT INTO bullion_items(id,owner_id,material,label,created_at,updated_at) VALUES('safety-bullion',?,'Silver','Test bullion',?,?)").run(alice.id,now,now);
  db.prepare("INSERT INTO colonial_pattern_items(id,owner_id,category,subcategory,name,created_at,updated_at) VALUES('safety-colonial',?,'Colonials','Other','Test colonial',?,?)").run(alice.id,now,now);
  for(const [kind,id,path] of [['bullion','safety-bullion','/bullion'],['colonial','safety-colonial','/colonials'],['group','safety-group','/chat/groups']]){
    assert.equal((await post('/community/reports',bob,{kind,content_id:id,reason:'Test report'})).status,201);
    const review=(await get('/admin/community-reports',owner)).find(row=>row.content_id===id);
    assert.equal((await adminReq('/admin/community-reports/'+review.id+'/resolve',{decision:'hide',reason:'Test hide'})).status,200);
    assert.ok(!(await get(path+(kind==='group'?'':'?owner_id='+alice.id),bob)).some(row=>row.id===id));
    assert.equal((await adminReq('/admin/community-hidden/'+kind+'/'+id,{reason:'Test restore'},'DELETE')).status,200);
    assert.ok((await get(path+(kind==='group'?'':'?owner_id='+alice.id),bob)).some(row=>row.id===id));
  }
  assert.equal((await post('/community/reports',bob,{kind:'profile',content_id:owner.id,reason:'Child safety concern: test only'})).status,201);
  assert.ok(db.prepare("SELECT 1 FROM notifications WHERE user_id=? AND type='community_safety'").get(owner.id));
  const ownerReport=(await get('/admin/community-reports',owner)).find(row=>row.content_id===owner.id);
  assert.equal((await adminReq('/admin/community-reports/'+ownerReport.id+'/resolve',{decision:'hide',reason:'Protected owner'})).status,403);
  assert.equal((await adminReq('/admin/community-reports/'+ownerReport.id+'/resolve',{decision:'dismiss',reason:'Test dismissal'})).status,200);
  assert.equal((await post('/community/blocks/'+alice.id,bob,{})).status,200);
  assert.equal((await get('/community/blocks',bob))[0].id,alice.id);
  assert.equal((await request('/users/'+alice.id,{cookie:bob.cookie})).status,403);
  assert.equal((await request('/users/'+bob.id,{cookie:alice.cookie})).status,403);
  assert.equal((await request('/collection/item/'+coin.id,{cookie:bob.cookie})).status,403);
  assert.ok(!(await get('/users',alice)).some(row=>row.id===bob.id));
  assert.ok(!(await get('/leaderboards',bob)).users.some(row=>row.id===alice.id));
  assert.ok(!(await get('/chat/messages',bob)).some(row=>row.id==='safety-msg-a'));
  assert.ok(!(await get('/chat/messages',alice)).some(row=>row.id==='safety-msg-b'));
  assert.ok(!(await get('/chat/groups',bob)).some(row=>row.id==='safety-group'));
  assert.equal((await request('/chat/messages?channel_id=group:safety-group',{cookie:bob.cookie})).status,403);
  assert.equal((await post('/friend-requests',alice,{receiver_id:bob.id})).status,403);
  assert.equal((await post('/votes',alice,{target_user_id:bob.id})).status,403);
  assert.equal((await request('/community/blocks/'+alice.id,{method:'DELETE',cookie:owner.cookie})).status,200);
  assert.equal((await get('/community/blocks',bob)).length,1); // a different account cannot undo a block
  assert.equal((await request('/community/blocks/'+alice.id,{method:'DELETE',cookie:bob.cookie})).status,200);
  assert.equal((await request('/users/'+alice.id,{cookie:bob.cookie})).status,200);
  // Group moderation must apply at the server, including direct API requests.
  assert.equal((await adminReq('/admin/hub/groups/safety-group',{action:'lock',reason:'Test lock',until:new Date(Date.now()+3600000).toISOString()})).status,200);
  assert.equal((await get('/chat/groups/safety-group',bob)).locked_until.length>5,true);
  assert.equal((await post('/chat/messages',bob,{channel_id:'group:safety-group',content:'Blocked by lock'})).status,403);
  assert.equal((await adminReq('/admin/hub/groups/safety-group',{action:'archive',reason:'Test removal'})).status,200);
  assert.ok(!(await get('/chat/groups',bob)).some(row=>row.id==='safety-group'));
  assert.equal((await request('/chat/groups/safety-group',{cookie:bob.cookie})).status,403);
  assert.equal((await adminReq('/admin/hub/groups/safety-group',{action:'restore',reason:'Test restore'})).status,200);
  assert.ok((await get('/chat/groups',bob)).some(row=>row.id==='safety-group'));
  assert.equal((await adminReq('/admin/hub/messages/safety-msg-a',{action:'remove',reason:'Test removal'})).status,200);
  assert.ok(!(await get('/chat/messages',bob)).some(row=>row.id==='safety-msg-a'));
  assert.equal((await adminReq('/admin/hub/messages/safety-msg-a',{action:'restore',reason:'Test restore'})).status,200);
  assert.ok((await get('/chat/messages',bob)).some(row=>row.id==='safety-msg-a'));
  assert.equal((await adminReq('/admin/hub/accounts/'+alice.id,{action:'rename',username:'ALICE_COLLECTOR1',reason:'Duplicate test'})).status,409);
  assert.equal((await adminReq('/admin/hub/accounts/'+alice.id,{action:'rename',username:'Renamed collector',reason:'Test name moderation'})).status,200);
  assert.equal((await get('/users/'+alice.id,alice)).username,'Renamed collector');
  assert.equal((await request('/users/'+alice.id,{method:'PUT',cookie:alice.cookie,body:{username:'Devin Jenkins'}})).status,400);
  assert.equal((await adminReq('/admin/hub/accounts/'+bob.id,{action:'suspend',reason:'Test suspension',until:new Date(Date.now()+3600000).toISOString()})).status,200);
  assert.equal((await request('/users',{cookie:bob.cookie})).status,401);
  assert.equal((await request('/auth/session',{method:'POST',cookie:await adultGate(),body:{idToken:'bob-token'}})).status,403);
  assert.equal((await adminReq('/admin/hub/accounts/'+bob.id,{action:'restore',reason:'Test restore'})).status,200);
  assert.equal((await login('bob-token')).id,bob.id);
  assert.equal((await adminReq('/admin/hub/accounts/'+bob.id,{action:'ban',reason:'Test ban'})).status,200);
  assert.equal((await request('/auth/session',{method:'POST',cookie:await adultGate(),body:{idToken:'bob-token'}})).status,403);
  assert.equal((await adminReq('/admin/hub/accounts/'+bob.id,{action:'restore',reason:'Test unblock'})).status,200);
  assert.equal((await login('bob-token')).id,bob.id);
  assert.equal((await post('/suggestions',bob,{suggestion:'Test app suggestion'})).status,201);
  const suggestion=(await get('/admin/hub/suggestions',owner)).find(row=>row.content==='Test app suggestion');
  assert.ok(suggestion);
  assert.equal((await request('/admin/hub/suggestions',{cookie:bob.cookie})).status,403);
  assert.equal((await adminReq('/admin/hub/suggestions/'+suggestion.id,{action:'resolved',reason:'Test review'})).status,200);
  assert.equal((await get('/admin/hub/suggestions',owner)).find(row=>row.id===suggestion.id).state,'resolved');
  db.prepare(`INSERT INTO news_articles(id,source_id,source_name,original_url,title,publication_date,imported_date,image_url,summary,category,status,created_at,updated_at) VALUES('test-news','src_coinnews','Test Publisher','https://example.com/review','Test headline',?,?,'https://example.com/photo','Reserved pending summary','U.S. Coins','PENDING_REVIEW',?,?)`).run(now,now,now,now);
  assert.equal((await request('/news/articles/test-news',{cookie:bob.cookie})).status,404);
  assert.equal((await request('/admin/hub/news',{cookie:bob.cookie})).status,403);
  assert.equal((await get('/admin/hub/news',owner))[0].id,'test-news');
  assert.equal((await adminReq('/admin/hub/news/test-news',{action:'publish',reason:'Verified source rights'})).status,200);
  const approved=await get('/news/articles/test-news',bob);
  assert.equal(approved.status,'PUBLISHED');
  assert.equal(approved.image_url,null);
  assert.equal(approved.summary,'Read the original story at the publisher.');
  assert.ok((await get('/admin/hub/audit',owner)).length>=10);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM chat_messages WHERE id LIKE 'safety-msg-%'").get().n,2);
  assert.ok(db.prepare("SELECT 1 FROM chat_groups WHERE id='safety-group'").get());
  assert.deepEqual(db.prepare('PRAGMA foreign_key_check').all(),[]);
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
