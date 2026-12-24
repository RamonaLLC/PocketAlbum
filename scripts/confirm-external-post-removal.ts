import { existsSync } from 'node:fs';
const path = process.env.POCKETALBUM_DB_PATH;
const postId = process.env.CONFIRMED_REMOVED_FACEBOOK_POST_ID;
if (!path || path === ':memory:' || !existsSync(path) || !postId || !/^\d+_\d+$/.test(postId)) {
  throw new Error('Provide an existing database and the exact already-removed Facebook post ID.');
}
// Run only after manually deleting/confirming the exact post on your Page.
const { db } = await import('../server/db.ts');
try {
  const count = db.prepare('DELETE FROM external_post_deletions WHERE facebook_post_id=?').run(postId).changes;
  if (!count) throw new Error('No pending removal for that exact ID.');
  console.log('Recorded verified external removal; the worker will finalize matching requests.');
} finally { db.close(); }
