import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import express from 'express';

test('Conversation groups include the leader and moderator names', async t => {
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), 'pocketalbum-groups-'));
  process.chdir(dir);
  const { db, initDatabase } = await import('../server/db.ts');
  const { default: router } = await import('../server/routes.ts');
  db.exec('BEGIN');
  initDatabase();
  db.exec('COMMIT');
  const group = db.prepare(`SELECT g.id, g.leader_id, m.user_id, u.username
    FROM chat_groups g JOIN chat_group_members m ON m.group_id = g.id
    JOIN users u ON u.id = m.user_id WHERE m.user_id != g.leader_id LIMIT 1`).get();
  assert.ok(group);
  db.prepare("UPDATE chat_group_members SET role = 'moderator' WHERE group_id = ? AND user_id = ?")
    .run(group.id, group.user_id);
  const leader = db.prepare('SELECT username FROM users WHERE id = ?').get(group.leader_id);
  const app = express();
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  t.after(async () => {
    await new Promise(resolve => server.close(resolve));
    db.close();
    process.chdir(cwd);
    rmSync(dir, { recursive: true });
  });
  await once(server, 'listening');
  const response = await fetch('http://127.0.0.1:' + server.address().port + '/chat/groups?user_id=' + group.leader_id);
  assert.equal(response.status, 200);
  const groups = await response.json();
  const result = groups.find(item => item.id === group.id);
  assert.equal(result.leader_username, leader.username);
  assert.ok(result.moderator_usernames.includes(group.username));
  assert.ok(!result.moderator_usernames.includes(leader.username));
});
