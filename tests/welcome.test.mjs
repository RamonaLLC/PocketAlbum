import { test } from 'node:test';
import assert from 'node:assert/strict';

test('Welcome is claimed once per existing account', async t => {
  const previous = process.env.POCKETALBUM_DB_PATH;
  process.env.POCKETALBUM_DB_PATH = ':memory:';
  const { db } = await import('../server/db.ts');
  const { claimWelcome } = await import('../server/welcome.ts');
  t.after(() => {
    db.close();
    if (previous === undefined) delete process.env.POCKETALBUM_DB_PATH;
    else process.env.POCKETALBUM_DB_PATH = previous;
  });
  db.exec(`CREATE TABLE users (id TEXT PRIMARY KEY);
    CREATE TABLE user_welcome_seen (user_id TEXT PRIMARY KEY, seen_at TEXT NOT NULL);
    INSERT INTO users VALUES ('one'), ('two');`);
  assert.equal(claimWelcome('missing'), null);
  assert.equal(claimWelcome('one'), true);
  assert.equal(claimWelcome('one'), false);
  assert.equal(claimWelcome('two'), true);
  assert.equal(claimWelcome('two'), false);
});
