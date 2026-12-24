import {db} from './db.ts';

const publicAccount = `NOT EXISTS(SELECT 1 FROM community_hidden h WHERE h.kind='profile' AND h.content_id=u.id)
  AND NOT EXISTS(SELECT 1 FROM admin_account_restrictions a WHERE a.user_id=u.id AND (a.kind='ban' OR a.until_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')))`;
const publicCoin = `NOT EXISTS(SELECT 1 FROM community_hidden h WHERE h.kind='coin' AND h.content_id=c.id)`;

export const DAY = 86400000;
export function dailyCutoff(now: Date) {
  const cutoff = new Date(now);
  cutoff.setUTCHours(15, 0, 0, 0);
  if (cutoff > now) cutoff.setUTCDate(cutoff.getUTCDate() - 1);
  return cutoff;
}

export function weekStart(now: Date) {
  const start = new Date(now);
  start.setUTCHours(0, 0, 0, 0);
  start.setUTCDate(start.getUTCDate() - start.getUTCDay());
  return start;
}

export function voteState(coinId: string, voterId: string, now: Date, change = false) {
  const coin = db.prepare(`
    SELECT c.owner_id FROM collection_items c JOIN users u ON c.owner_id = u.id
    WHERE c.id = ? AND u.is_collection_private = 0
  `).get(coinId);
  if (!coin || !db.prepare('SELECT 1 FROM users WHERE id = ?').get(voterId)) return null;
  const period = dailyCutoff(now).toISOString();
  const canVote = coin.owner_id !== voterId;
  const key = [coinId, voterId, period];
  const voted = Boolean(db.prepare('SELECT 1 FROM coin_votes WHERE coin_id=? AND voter_id=? AND period=?').get(...key));
  if (change && canVote) {
    if (voted) db.prepare('DELETE FROM coin_votes WHERE coin_id=? AND voter_id=? AND period=?').run(...key);
    else db.prepare('INSERT INTO coin_votes (coin_id, voter_id, period, created_at) VALUES (?, ?, ?, ?)').run(...key, now.toISOString());
  }
  const count = db.prepare('SELECT COUNT(*) AS n FROM coin_votes WHERE coin_id=? AND period=?').get(coinId, period);
  return { canVote, voted: change && canVote ? !voted : voted, count: Number(count?.n ?? 0) };
}

export interface PageEvent {
  event_id: string;
  post_type: 'top_coin' | 'weekly_ranking' | 'first_coin' | 'admin_post';
  content: string;
  user_id?: string;
  coin_id?: string;
  subject_user_ids?: string[];
}

function votes(count: number) {
  return count + (count === 1 ? ' vote' : ' votes');
}

// The period on a vote is fixed when it is cast. Delayed ticks cannot count
// votes cast after the 15:00 UTC boundary toward the previous day's winner.
export function dailyWinner(end: Date): PageEvent | null {
  const row = db.prepare(`
    SELECT c.id, u.username, u.id AS user_id, i.year, i.mint, s.name, COUNT(*) AS n
    FROM coin_votes v JOIN collection_items c ON c.id=v.coin_id
    JOIN users u ON c.owner_id=u.id JOIN coin_issues i ON c.issue_id=i.id
    JOIN coin_series s ON i.series_id=s.id
    WHERE v.period=? AND u.is_collection_private=0 AND u.facebook_sharing_pref='auto' AND ${publicAccount} AND ${publicCoin}
    GROUP BY c.id ORDER BY n DESC, MAX(v.created_at) ASC, c.id LIMIT 1
  `).get(new Date(end.getTime() - DAY).toISOString());
  if (!row) return null;
  const date = end.toISOString().slice(0,10);
  const coin = [row.year, row.mint, row.name].filter(Boolean).join(' ');
  return {
    event_id: 'daily-' + date, post_type: 'top_coin', coin_id: String(row.id), user_id: String(row.user_id),
    content: 'PocketAlbum coin of the day · ' + date + '\n\n' + coin + ' from @' + row.username +
      ' earned ' + votes(Number(row.n)) + ' in the 24 hours ending at 15:00 UTC.',
  };
}

export function weeklyRanking(end: Date): PageEvent | null {
  const start = new Date(end.getTime() - DAY * 7).toISOString();
  // Match the Leaders screen's weekly votes, all-time votes and score tie-breaks.
  const rows = db.prepare(`
    SELECT u.id, u.username, COUNT(*) AS n,
      (SELECT COUNT(*) FROM collection_votes WHERE target_user_id=u.id AND created_at < ?) AS all_votes,
      (SELECT SUM(10 + CASE WHEN condition_type='graded' THEN 15 ELSE 0 END) FROM collection_items WHERE owner_id=u.id) AS points,
      (SELECT COUNT(*) FROM bullion_items WHERE owner_id=u.id) * 8 +
      (SELECT COUNT(*) FROM colonial_pattern_items WHERE owner_id=u.id) * 12 AS other_points
    FROM collection_votes v JOIN users u ON u.id=v.target_user_id
    WHERE v.created_at>=? AND v.created_at<? AND u.is_collection_private=0 AND u.facebook_sharing_pref='auto' AND ${publicAccount}
    GROUP BY u.id ORDER BY n DESC, all_votes DESC, (COALESCE(points, 0) + other_points) DESC, u.id LIMIT 3
  `).all(end.toISOString(), start, end.toISOString());
  if (!rows.length) return null;
  const lines = rows.map((row, i) => (i + 1) + '. @' + row.username + ' · ' + votes(Number(row.n)));
  return {
    event_id: 'weekly-' + start.slice(0,10), post_type: 'weekly_ranking', subject_user_ids: rows.map(row => String(row.id)),
    content: 'PocketAlbum weekly leaderboard · Week of ' + start.slice(0,10) + '\n\n' + lines.join('\n'),
  };
}

export function firstCoin(ownerId: string, coinId: string, since: string, approved: boolean): PageEvent | null {
  const user = db.prepare(`
    SELECT u.username FROM users u JOIN first_coins f ON u.id=f.owner_id
    JOIN collection_items c ON c.id=f.coin_id AND c.owner_id=u.id
    WHERE u.id=? AND f.coin_id=? AND c.created_at>=? AND u.is_collection_private=0
      AND u.facebook_sharing_pref=? AND ${publicAccount} AND ${publicCoin}
  `).get(ownerId, coinId, since, approved ? 'ask' : 'auto');
  if (!user) return null;
  return {
    event_id: 'welcome-' + ownerId, post_type: 'first_coin', coin_id: coinId, user_id: ownerId,
    content: 'Welcome to PocketAlbum, @' + user.username + '! They just added their first coin to their album.',
  };
}
