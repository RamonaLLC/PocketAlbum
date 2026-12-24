import type { DatabaseSync } from 'node:sqlite';
import type { Router } from 'express';
import { randomUUID } from 'node:crypto';

export function canReviewChat(db: DatabaseSync, userId: string, channel: string) {
  const user = db.prepare('SELECT is_admin, is_mod FROM users WHERE id = ?').get(userId) as any;
  if (!user) return false;
  if (user.is_admin || user.is_mod) return true;
  if (!channel.startsWith('group:')) return false;
  const groupId = channel.slice(6);
  return !!db.prepare(`SELECT 1 FROM chat_groups g WHERE g.id = ? AND
    (g.leader_id = ? OR EXISTS(SELECT 1 FROM chat_group_members m
      WHERE m.group_id = g.id AND m.user_id = ? AND m.role = 'moderator'))`).get(groupId, userId, userId);
}

export function chatReviewers(db: DatabaseSync, channel: string): string[] {
  const ids = db.prepare('SELECT id FROM users WHERE is_admin = 1 OR is_mod = 1').all().map(r => String(r.id));
  if (channel.startsWith('group:')) {
    const groupId = channel.slice(6);
    const group = db.prepare('SELECT leader_id FROM chat_groups WHERE id = ?').get(groupId);
    if (group) ids.push(String(group.leader_id));
    ids.push(...db.prepare("SELECT user_id FROM chat_group_members WHERE group_id = ? AND role = 'moderator'")
      .all(groupId).map(r => String(r.user_id)));
  }
  return [...new Set(ids)];
}

export function registerChatReviewRoutes(router: Router, db: DatabaseSync) {
  router.post('/chat/report', (req, res) => {
    try {
      const { reporter_id, reported_id, message_id, reason } = req.body;
      if (typeof reporter_id !== 'string' || typeof reported_id !== 'string' || typeof message_id !== 'string') {
        return res.status(400).json({ error: 'A reporter, sender and message are required.' });
      }
      if (reporter_id === reported_id) return res.status(400).json({ error: 'You cannot report your own message.' });
      const message = db.prepare('SELECT * FROM chat_messages WHERE id = ?').get(message_id) as any;
      if (!message || message.sender_id !== reported_id) return res.status(404).json({ error: 'Message not found.' });
      if (!db.prepare('SELECT 1 FROM users WHERE id = ?').get(reporter_id)) {
        return res.status(404).json({ error: 'Reporter not found.' });
      }
      if (message.channel_id.startsWith('group:') && !db.prepare(
        'SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?'
      ).get(message.channel_id.slice(6), reporter_id)) {
        return res.status(403).json({ error: 'You must be a group member to report this message.' });
      }
      if (!['universal', 'lounge'].includes(message.channel_id) && !message.channel_id.startsWith('group:')
        && message.recipient_id !== reporter_id) {
        return res.status(403).json({ error: 'You cannot report this conversation.' });
      }
      const review = db.prepare('SELECT state FROM chat_message_reviews WHERE message_id = ?').get(message_id) as any;
      if (review?.state === 'removed' || review?.state === 'hidden') {
        return res.status(409).json({ error: 'This message is already under moderation.' });
      }
      if (db.prepare('SELECT 1 FROM chat_message_reports WHERE message_id = ? AND reporter_user_id = ?')
        .get(message_id, reporter_id)) {
        return res.status(409).json({ error: 'You have already reported this message.' });
      }
      const now = new Date().toISOString();
      const cleanReason = typeof reason === 'string' && reason.trim() ? reason.trim().slice(0, 500) : 'Community report';
      db.exec('SAVEPOINT chat_report');
      try {
        db.prepare('INSERT INTO chat_message_reports (id, message_id, reporter_user_id, reason, created_at) VALUES (?, ?, ?, ?, ?)')
          .run(randomUUID(), message_id, reporter_id, cleanReason, now);
        const count = (db.prepare('SELECT COUNT(DISTINCT reporter_user_id) AS count FROM chat_message_reports WHERE message_id = ? AND resolved_at IS NULL')
          .get(message_id) as { count: number }).count;
        const state = count >= 5 ? 'hidden' : 'pending';
        db.prepare(`INSERT INTO chat_message_reviews (message_id, state, updated_at) VALUES (?, ?, ?)
          ON CONFLICT(message_id) DO UPDATE SET state = excluded.state, updated_at = excluded.updated_at, moderator_id = NULL`)
          .run(message_id, state, now);
        const notify = db.prepare(`INSERT INTO notifications (id, user_id, type, title, message, data_json, is_read, created_at)
          VALUES (?, ?, 'chat_report', 'Chat message reported', ?, ?, 0, ?)`);
        for (const reviewer of chatReviewers(db, message.channel_id)) {
          if (reviewer === reporter_id) continue;
          notify.run(randomUUID(), reviewer, cleanReason.toLowerCase().startsWith('child safety') ? 'Priority child safety concern. Review promptly in Chat Moderation.' : state === 'hidden'
            ? 'A message was hidden after five independent reports. Review it in Chat Moderation.'
            : 'A chat message was reported. Review it in Chat Moderation.',
          JSON.stringify({ message_id, channel_id: message.channel_id }), now);
        }
        db.exec('RELEASE chat_report');
        return res.json({ success: true, distinct_reports: count, message_hidden: state === 'hidden' });
      } catch (err) {
        db.exec('ROLLBACK TO chat_report; RELEASE chat_report');
        throw err;
      }
    } catch (err: any) {
      return res.status(500).json({ error: err.message });
    }
  });

  router.get('/admin/chat-message-reports', (req, res) => {
    try {
      const reviewer = String(req.query.moderator_id || '');
      const account = db.prepare('SELECT is_admin, is_mod FROM users WHERE id = ?').get(reviewer) as any;
      const groupReviewer = db.prepare(`SELECT 1 FROM chat_groups g LEFT JOIN chat_group_members m ON m.group_id = g.id
        WHERE g.leader_id = ? OR (m.user_id = ? AND m.role = 'moderator') LIMIT 1`).get(reviewer, reviewer);
      if (!account || (!account.is_admin && !account.is_mod && !groupReviewer)) {
        return res.status(403).json({ error: 'Moderator access required.' });
      }
      const rows = db.prepare(`SELECT m.id, m.channel_id, m.content, m.image_url, m.created_at,
        u.username AS sender_username, v.state, COUNT(DISTINCT r.reporter_user_id) AS report_count
        FROM chat_message_reviews v JOIN chat_messages m ON m.id = v.message_id
        JOIN users u ON u.id = m.sender_id JOIN chat_message_reports r ON r.message_id = m.id
        WHERE v.state IN ('pending', 'hidden') AND r.resolved_at IS NULL
        GROUP BY m.id ORDER BY MAX(LOWER(r.reason) LIKE 'child safety%') DESC,(v.state = 'hidden') DESC, MAX(r.created_at) DESC`).all() as any[];
      const reasons = db.prepare(`SELECT r.reason, r.created_at, u.username AS reporter_username
        FROM chat_message_reports r JOIN users u ON u.id = r.reporter_user_id
        WHERE r.message_id = ? AND r.resolved_at IS NULL ORDER BY r.created_at DESC`);
      return res.json(rows.filter(row => canReviewChat(db, reviewer, row.channel_id))
        .map(row => ({ ...row, reports: reasons.all(row.id) })));
    } catch (err: any) { return res.status(500).json({ error: err.message }); }
  });

  router.post('/admin/chat-message-reports/:id/resolve', (req, res) => {
    try {
      const { moderator_id, decision } = req.body;
      if (decision !== 'approve' && decision !== 'remove') return res.status(400).json({ error: 'Invalid decision.' });
      const message = db.prepare('SELECT channel_id FROM chat_messages WHERE id = ?').get(req.params.id) as any;
      if (!message) return res.status(404).json({ error: 'Message not found.' });
      if (!canReviewChat(db, String(moderator_id || ''), message.channel_id)) {
        return res.status(403).json({ error: 'Moderator access required.' });
      }
      const now = new Date().toISOString();
      db.exec('SAVEPOINT chat_resolution');
      try {
        const updated = db.prepare(`UPDATE chat_message_reviews SET state = ?, updated_at = ?, moderator_id = ?
          WHERE message_id = ? AND state IN ('pending', 'hidden')`)
          .run(decision === 'remove' ? 'removed' : 'approved', now, moderator_id, req.params.id);
        if (!updated.changes) {
          db.exec('RELEASE chat_resolution');
          return res.status(409).json({ error: 'This report has already been reviewed.' });
        }
        db.prepare('UPDATE chat_message_reports SET resolved_at = ? WHERE message_id = ? AND resolved_at IS NULL')
          .run(now, req.params.id);
        db.exec('RELEASE chat_resolution');
      } catch (err) {
        db.exec('ROLLBACK TO chat_resolution; RELEASE chat_resolution');
        throw err;
      }
      return res.json({ success: true });
    } catch (err: any) { return res.status(500).json({ error: err.message }); }
  });
}
