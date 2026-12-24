import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { awardBadges, earnedBadges } from '../server/badges.ts';

test('Badges accumulate once, survive removal, and remain separate per collector', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE user_badges (user_id TEXT, badge_id TEXT, earned_at TEXT, PRIMARY KEY(user_id, badge_id));
      CREATE TABLE collection_items (owner_id TEXT, condition_type TEXT, entry_kind TEXT);
      CREATE TABLE bullion_items (owner_id TEXT);
      CREATE TABLE colonial_pattern_items (owner_id TEXT);
      CREATE TABLE chat_messages (sender_id TEXT);
      CREATE TABLE collection_votes (voter_id TEXT, target_user_id TEXT);
    `);
    const insert = db.prepare('INSERT INTO collection_items VALUES (?, ?, ?)');
    insert.run('a', 'graded', 'variety');
    for (let i = 0; i < 9; i++) insert.run('a', 'raw', i === 0 ? 'error' : 'date');
    db.exec("INSERT INTO bullion_items VALUES ('a'); INSERT INTO colonial_pattern_items VALUES ('a');"
      + " INSERT INTO chat_messages VALUES ('a'); INSERT INTO collection_votes VALUES ('a', 'b');");
    awardBadges(db, 'a');
    awardBadges(db, 'b');
    const first = earnedBadges(db, 'a');
    assert.deepEqual(new Set(first.map(b => b.id)), new Set(['first-coin', 'ten-coins', 'first-graded',
      'first-variety', 'first-error', 'first-bullion', 'first-colonial', 'first-message', 'first-vote-given']));
    assert.deepEqual(earnedBadges(db, 'b').map(b => b.id), ['first-vote-received']);
    db.exec("DELETE FROM collection_items; DELETE FROM collection_votes;");
    awardBadges(db, 'a');
    awardBadges(db, 'b');
    assert.deepEqual(earnedBadges(db, 'a'), first);
    assert.equal(earnedBadges(db, 'b').length, 1);
  } finally { db.close(); }
});
