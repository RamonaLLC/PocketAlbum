import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import express from 'express';

test('Activity awards badges through the API and removal preserves them', async t => {
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), 'pocketalbum-badges-'));
  process.chdir(dir);
  const { db, initDatabase } = await import('../server/db.ts');
  const { default: router } = await import('../server/routes.ts');
  db.exec('BEGIN');
  initDatabase();
  db.exec('COMMIT');
  db.prepare('INSERT INTO users (id, username, username_key, created_at, facebook_sharing_pref) VALUES (?, ?, ?, ?, ?)')
    .run('badge-test', 'Badge Test', 'badge test', new Date().toISOString(), 'never');
  const issue = db.prepare('SELECT id FROM album_issues LIMIT 1').get();
  const app = express();
  app.use(express.json());
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
    process.chdir(cwd);
    rmSync(dir, { recursive: true });
  });
  await once(server, 'listening');
  const base = 'http://127.0.0.1:' + server.address().port;
  async function post(path, body) {
    const response = await fetch(base + path, {
      method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
    });
    const result = await response.json();
    assert.ok(response.ok, path + ': ' + JSON.stringify(result));
    return result;
  }
  const coin = await post('/collection/item', {
    owner_id: 'badge-test', issue_id: issue.id, condition_type: 'graded',
    entry_kind: 'variety', variety_name: 'Test variety', tpg: 'PCGS', grade: 'MS-63',
  });
  await post('/collection/item', {
    owner_id: 'badge-test', issue_id: issue.id, condition_type: 'raw', entry_kind: 'error', error_name: 'Test error',
  });
  await post('/bullion', { owner_id: 'badge-test', material: 'Silver', label: 'Test bar', weight_oz: '1' });
  await post('/colonials', { owner_id: 'badge-test', category: 'Colonials', subcategory: 'Test', name: 'Test piece' });
  await post('/chat/messages', { sender_id: 'badge-test', channel_id: 'universal', content: 'Badge test message' });
  await post('/votes', { voter_id: 'badge-test', target_user_id: 'user_devin' });
  const profile = async () => (await (await fetch(base + '/users/badge-test')).json()).badges.map(b => b.id);
  const badges = await profile();
  for (const id of ['first-coin', 'first-graded', 'first-variety', 'first-error', 'first-bullion',
    'first-colonial', 'first-message', 'first-vote-given']) assert.ok(badges.includes(id), id);
  const removed = await fetch(base + '/collection/item/' + coin.id, { method: 'DELETE' });
  assert.equal(removed.status, 200);
  assert.deepEqual(await profile(), badges);
});
