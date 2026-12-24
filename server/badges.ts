import type { DatabaseSync } from 'node:sqlite';
import { BADGES, type BadgeMetric, type EarnedBadge } from '../src/badges.ts';

// Awards are permanent, even if the qualifying item or vote is later removed.
export function awardBadges(db: DatabaseSync, userId: string) {
  const metrics = db.prepare(`
    WITH target(id) AS (VALUES (?))
    SELECT
      (SELECT COUNT(*) FROM collection_items WHERE owner_id = target.id) AS coins,
      (SELECT COUNT(*) FROM collection_items WHERE owner_id = target.id AND condition_type = 'graded') AS graded,
      (SELECT COUNT(*) FROM collection_items WHERE owner_id = target.id AND entry_kind = 'variety') AS varieties,
      (SELECT COUNT(*) FROM collection_items WHERE owner_id = target.id AND entry_kind = 'error') AS errors,
      (SELECT COUNT(*) FROM bullion_items WHERE owner_id = target.id) AS bullion,
      (SELECT COUNT(*) FROM colonial_pattern_items WHERE owner_id = target.id) AS colonials,
      (SELECT COUNT(*) FROM chat_messages WHERE sender_id = target.id) AS messages,
      (SELECT COUNT(*) FROM collection_votes WHERE target_user_id = target.id) AS votesReceived,
      (SELECT COUNT(*) FROM collection_votes WHERE voter_id = target.id) AS votesGiven
    FROM target
  `).get(userId) as Record<BadgeMetric, number>;
  const insert = db.prepare('INSERT OR IGNORE INTO user_badges (user_id, badge_id, earned_at) VALUES (?, ?, ?)');
  const now = new Date().toISOString();
  for (const badge of BADGES) {
    if (metrics[badge.metric] >= badge.threshold) insert.run(userId, badge.id, now);
  }
}

export function earnedBadges(db: DatabaseSync, userId: string): EarnedBadge[] {
  return db.prepare('SELECT badge_id AS id, earned_at FROM user_badges WHERE user_id = ? ORDER BY earned_at, badge_id')
    .all(userId) as EarnedBadge[];
}
