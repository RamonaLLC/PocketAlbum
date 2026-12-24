import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import express from 'express';

test('Five distinct reporters hide only the reported message until a moderator decides', async t => {
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), 'pocketalbum-review-'));
  process.chdir(dir);
  const { db, initDatabase } = await import('../server/db.ts');
  const { default: router } = await import('../server/routes.ts');
  db.exec('BEGIN');
  initDatabase();
  db.exec('COMMIT');
  const now = new Date().toISOString();
  const addUser = db.prepare('INSERT INTO users (id, username, username_key, created_at) VALUES (?, ?, ?, ?)');
  for (const name of ['sender', 'r0', 'r1', 'r2', 'r3', 'r4']) addUser.run(name, name, name, now);
  const addMessage = db.prepare('INSERT INTO chat_messages (id, sender_id, channel_id, content, image_url, created_at) VALUES (?, ?, ?, ?, ?, ?)');
  addMessage.run('photo-message', 'sender', 'universal', 'A caption', 'https://example.com/photo.png', now);
  addMessage.run('other-message', 'sender', 'universal', 'Another message', null, now);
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
  const post = (path, body) => fetch(base + path, {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body),
  });
  const report = (reporter, message = 'photo-message') => post('/chat/report', {
    reporter_id: reporter, reported_id: 'sender', message_id: message, reason: 'Test report',
  });
  const visible = async () => (await (await fetch(base + '/chat/messages?channel_id=universal&user_id=r0')).json()).map(m => m.id);
  assert.equal((await report('r0')).status, 200);
  assert.equal((await report('r0')).status, 409);
  assert.equal((await report('r0', 'other-message')).status, 200);
  for (const name of ['r1', 'r2', 'r3']) assert.equal((await report(name)).status, 200);
  assert.ok((await visible()).includes('photo-message'));
  const fifth = await (await report('r4')).json();
  assert.equal(fifth.distinct_reports, 5);
  assert.equal(fifth.message_hidden, true);
  assert.ok(!(await visible()).includes('photo-message'));
  assert.ok((await visible()).includes('other-message'));
  assert.equal(db.prepare("SELECT chat_banned FROM users WHERE id = 'sender'").get().chat_banned, 0);
  const denied = await post('/admin/chat-message-reports/photo-message/resolve', { moderator_id: 'r0', decision: 'remove' });
  assert.equal(denied.status, 403);
  const queue = await (await fetch(base + '/admin/chat-message-reports?moderator_id=user_devin')).json();
  assert.equal(queue.find(m => m.id === 'photo-message').report_count, 5);
  assert.equal((await post('/admin/chat-message-reports/photo-message/resolve', { moderator_id: 'user_devin', decision: 'approve' })).status, 200);
  assert.ok((await visible()).includes('photo-message'));
  assert.equal((await post('/admin/chat-message-reports/other-message/resolve', { moderator_id: 'user_devin', decision: 'remove' })).status, 200);
  assert.ok(!(await visible()).includes('other-message'));

  const captionResponse = await post('/chat/messages', {
    sender_id: 'r0', channel_id: 'universal', content: 'Photo caption', image_url: 'https://example.com/coin.png',
  });
  assert.equal(captionResponse.status, 201);
  const caption = await captionResponse.json();
  assert.equal(caption.content, 'Photo caption');
  assert.equal(caption.image_url, 'https://example.com/coin.png');

  const group = db.prepare('SELECT id FROM chat_groups LIMIT 1').get();
  const member = db.prepare('INSERT INTO chat_group_members (id, group_id, user_id, role, joined_at) VALUES (?, ?, ?, ?, ?)');
  member.run('test-mod', group.id, 'r0', 'moderator', now);
  member.run('test-member', group.id, 'r1', 'member', now);
  member.run('test-sender', group.id, 'sender', 'member', now);
  addMessage.run('group-message', 'sender', 'group:' + group.id, 'Group photo', 'https://example.com/group.png', now);
  assert.equal((await report('r2', 'group-message')).status, 403);
  assert.equal((await report('r1', 'group-message')).status, 200);
  const modQueue = await (await fetch(base + '/admin/chat-message-reports?moderator_id=r0')).json();
  assert.ok(modQueue.some(m => m.id === 'group-message'));
  assert.equal((await post('/admin/chat-message-reports/group-message/resolve', { moderator_id: 'r0', decision: 'approve' })).status, 200);

  const issue = db.prepare('SELECT id FROM album_issues LIMIT 1').get();
  const coin = db.prepare('INSERT INTO collection_items (id, owner_id, issue_id, condition_type, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)');
  for (let i = 0; i < 3; i++) coin.run('raw-' + i, 'r2', issue.id, 'raw', now, now);
  for (let i = 0; i < 2; i++) coin.run('graded-' + i, 'r3', issue.id, 'graded', now, now);
  for (const [sort, metric] of [['coins', 'coins_count'], ['graded', 'graded_count'], ['votes', 'total_votes'],
    ['weekly_votes', 'weekly_votes'], ['score', 'score']]) {
    const board = await (await fetch(base + '/leaderboards?sort=' + sort)).json();
    assert.ok(board.users.every((u, i) => i === 0 || board.users[i - 1][metric] >= u[metric]), sort);
  }
});
