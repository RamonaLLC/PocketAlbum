import type { DatabaseSync } from 'node:sqlite';
import type { Auth } from 'firebase-admin/auth';

export function initDeletionTables(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS account_deletion_jobs (
    firebase_uid TEXT PRIMARY KEY NOT NULL, user_id TEXT, requested_at INTEGER NOT NULL,
    firebase_deleted INTEGER NOT NULL DEFAULT 0, local_deleted INTEGER NOT NULL DEFAULT 0,
    last_attempt_at INTEGER NOT NULL DEFAULT 0, last_error TEXT
  );
  CREATE TABLE IF NOT EXISTS external_post_deletions (
    firebase_uid TEXT NOT NULL REFERENCES account_deletion_jobs(firebase_uid) ON DELETE CASCADE,
    facebook_post_id TEXT NOT NULL, PRIMARY KEY(firebase_uid, facebook_post_id)
  );`);
}

function atomic<T>(db: DatabaseSync, name: string, fn: () => T): T {
  db.exec('SAVEPOINT ' + name);
  try { const result = fn(); db.exec('RELEASE ' + name); return result; }
  catch (error) { db.exec('ROLLBACK TO ' + name + '; RELEASE ' + name); throw error; }
}

export function pendingDeletion(db: DatabaseSync, uid: string): boolean {
  return !!db.prepare('SELECT 1 FROM account_deletion_jobs WHERE firebase_uid=?').get(uid);
}

function ownedPosts(db: DatabaseSync, userId: string) {
  const prof = db.prepare('SELECT username FROM users WHERE id=?').get(userId);
  if (!prof) return [];
  const name = String(prof.username);
  const direct = db.prepare(`SELECT * FROM facebook_post_queue
    WHERE user_id=? OR coin_id IN (SELECT id FROM collection_items WHERE owner_id=?)
    OR id IN (SELECT queue_id FROM facebook_post_subjects WHERE user_id=?)`).all(userId,userId,userId);
  const legacyWeekly = db.prepare("SELECT * FROM facebook_post_queue WHERE post_type='weekly_ranking'").all()
    .filter(row => String(row.content).split('\n').some(line => line.includes('@' + name + ' · ')));
  return [...new Map([...direct,...legacyWeekly].map(row => [String(row.id),row])).values()];
}

export function queueDeletion(db: DatabaseSync, uid: string) {
  atomic(db,'queue_deletion',() => {
    const mapping = db.prepare('SELECT user_id FROM auth_identities WHERE firebase_uid=?').get(uid);
    const userId = mapping ? String(mapping.user_id) : null;
    db.prepare('INSERT OR IGNORE INTO account_deletion_jobs(firebase_uid,user_id,requested_at) VALUES(?,?,?)').run(uid,userId,Date.now());
    db.prepare('DELETE FROM auth_sessions WHERE firebase_uid=?').run(uid);
    if (userId) {
      db.prepare("UPDATE users SET is_collection_private=1, facebook_sharing_pref='never' WHERE id=?").run(userId);
      for (const post of ownedPosts(db,userId))
        db.prepare("UPDATE facebook_post_queue SET status='CANCELLED' WHERE id=? AND status IN ('PENDING','RETRYING')").run(String(post.id));
    }
  });
}

function removeLocalData(db: DatabaseSync, uid: string, userId: string) {
  const mapping = db.prepare('SELECT user_id FROM auth_identities WHERE firebase_uid=?').get(uid);
  if (!mapping || mapping.user_id !== userId) throw new Error('account-mapping-mismatch');
  const posts = ownedPosts(db,userId);
  if(posts.some(p=>p.status==='PROCESSING')) throw new Error('facebook-publishing-in-progress');
  atomic(db,'erase_account_data',() => {
    for(const post of posts){
      if(post.status==='PUBLISHED'){
        if(!post.facebook_post_id) throw new Error('facebook-post-id-missing');
        db.prepare('INSERT OR IGNORE INTO external_post_deletions(firebase_uid,facebook_post_id) VALUES(?,?)').run(uid,String(post.facebook_post_id));
      }
      db.prepare('DELETE FROM facebook_post_queue WHERE id=?').run(String(post.id));
    }
    // Keep shared groups available to remaining members; transfer leadership.
    for(const group of db.prepare('SELECT id FROM chat_groups WHERE leader_id=?').all(userId)){
      const id=String(group.id);
      const successor=db.prepare(`SELECT m.user_id FROM chat_group_members m
        WHERE m.group_id=? AND m.user_id<>? AND NOT EXISTS
        (SELECT 1 FROM account_deletion_jobs j WHERE j.user_id=m.user_id)
        ORDER BY m.joined_at,m.user_id LIMIT 1`).get(id,userId);
      if(successor){
        db.prepare('UPDATE chat_groups SET leader_id=? WHERE id=?').run(String(successor.user_id),id);
        // Group moderation remains in force when leadership transfers.
        db.prepare("UPDATE community_hidden SET subject_id=? WHERE kind='group' AND content_id=?").run(String(successor.user_id),id);
        db.prepare("UPDATE chat_group_members SET role='leader' WHERE group_id=? AND user_id=?").run(id,String(successor.user_id));
      }else{
        db.prepare("DELETE FROM notifications WHERE json_valid(data_json) AND json_extract(data_json,'$.group_id')=?").run(id);
        db.prepare('DELETE FROM chat_reports WHERE message_id IN (SELECT id FROM chat_messages WHERE channel_id=?)').run('group:'+id);
        db.prepare('DELETE FROM chat_messages WHERE channel_id=?').run('group:'+id);
        db.prepare('DELETE FROM chat_groups WHERE id=?').run(id);
      }
    }
    // Remove notification copies by structured IDs before deleting sources.
    db.prepare(`DELETE FROM notifications WHERE user_id=?
      OR (json_valid(data_json) AND (
      json_extract(data_json,'$.user_id')=? OR json_extract(data_json,'$.inviter_id')=?
      OR json_extract(data_json,'$.message_id') IN (SELECT id FROM chat_messages WHERE sender_id=? OR recipient_id=?)
      OR json_extract(data_json,'$.request_id') IN (SELECT id FROM chat_group_requests WHERE user_id=?)
      OR json_extract(data_json,'$.invite_id') IN (SELECT id FROM chat_group_invitations WHERE inviter_user_id=? OR invited_user_id=?)))`)
      .run(userId,userId,userId,userId,userId,userId,userId,userId);
    db.prepare('DELETE FROM chat_reports WHERE reported_user_id=? OR reporter_user_id=? OR message_id IN (SELECT id FROM chat_messages WHERE sender_id=? OR recipient_id=?)').run(userId,userId,userId,userId);
    db.prepare('DELETE FROM chat_message_reports WHERE reporter_user_id=?').run(userId);
    db.prepare('UPDATE chat_message_reviews SET moderator_id=NULL WHERE moderator_id=?').run(userId);
    db.prepare('DELETE FROM chat_messages WHERE sender_id=? OR recipient_id=?').run(userId,userId);
    db.prepare('DELETE FROM chat_group_invitations WHERE invited_user_id=? OR inviter_user_id=?').run(userId,userId);
    db.prepare('DELETE FROM chat_group_requests WHERE user_id=?').run(userId);
    db.prepare('DELETE FROM chat_group_members WHERE user_id=?').run(userId);
    db.prepare('DELETE FROM friend_requests WHERE sender_id=? OR receiver_id=?').run(userId,userId);
    db.prepare('DELETE FROM friendships WHERE user_id=? OR friend_id=?').run(userId,userId);
    db.prepare('DELETE FROM collection_votes WHERE voter_id=? OR target_user_id=?').run(userId,userId);
    db.prepare('DELETE FROM coin_votes WHERE voter_id=? OR coin_id IN (SELECT id FROM collection_items WHERE owner_id=?)').run(userId,userId);
    db.prepare('DELETE FROM first_coins WHERE owner_id=?').run(userId);
    db.prepare('DELETE FROM coin_photos WHERE collection_item_id IN (SELECT id FROM collection_items WHERE owner_id=?)').run(userId);
    db.prepare('DELETE FROM collection_items WHERE owner_id=?').run(userId);
    db.prepare('DELETE FROM bullion_items WHERE owner_id=?').run(userId);
    db.prepare('DELETE FROM colonial_pattern_items WHERE owner_id=?').run(userId);
    db.prepare('DELETE FROM user_badges WHERE user_id=?').run(userId);
    db.prepare('DELETE FROM user_welcome_seen WHERE user_id=?').run(userId);
    db.prepare('DELETE FROM app_suggestions WHERE user_id=?').run(userId);
    if(db.prepare("SELECT 1 FROM sqlite_master WHERE type='table' AND name='news_reactions'").get())
      db.prepare('DELETE FROM news_reactions WHERE user_id=?').run(userId);
    db.prepare('DELETE FROM facebook_post_subjects WHERE user_id=?').run(userId);
    db.prepare('DELETE FROM auth_sessions WHERE firebase_uid=?').run(uid);
    db.prepare('DELETE FROM auth_identities WHERE firebase_uid=?').run(uid);
    db.prepare('DELETE FROM users WHERE id=?').run(userId);
    db.prepare('UPDATE account_deletion_jobs SET local_deleted=1,user_id=NULL WHERE firebase_uid=?').run(uid);
  });
}

// Retain pending work across restarts. Never report completed erasure before
// the Firebase identity, local profile, and controlled external posts are gone.
export function deletionProcessor(db: DatabaseSync, auth: Pick<Auth,'deleteUser'>, removePost?: (postId: string)=>Promise<boolean>){
  let running=false;
  return async()=>{
    if(running)return;
    running=true;
    try{
      const jobs=db.prepare('SELECT * FROM account_deletion_jobs WHERE last_attempt_at<? ORDER BY requested_at LIMIT 10').all(Date.now()-30000);
      for(const job of jobs){
        const uid=String(job.firebase_uid);
        db.prepare('UPDATE account_deletion_jobs SET last_attempt_at=?,last_error=NULL WHERE firebase_uid=?').run(Date.now(),uid);
        try{
          if(!job.firebase_deleted){
            try{await auth.deleteUser(uid)}catch(e:any){if(e?.code!=='auth/user-not-found')throw e}
            db.prepare('UPDATE account_deletion_jobs SET firebase_deleted=1 WHERE firebase_uid=?').run(uid);
          }
          if(!job.local_deleted){
            if(job.user_id)removeLocalData(db,uid,String(job.user_id));
            else db.prepare('UPDATE account_deletion_jobs SET local_deleted=1 WHERE firebase_uid=?').run(uid);
          }
          if(removePost){
            for(const p of db.prepare('SELECT facebook_post_id FROM external_post_deletions WHERE firebase_uid=?').all(uid)){
              if(await removePost(String(p.facebook_post_id)))
                db.prepare('DELETE FROM external_post_deletions WHERE firebase_uid=? AND facebook_post_id=?').run(uid,String(p.facebook_post_id));
            }
          }
          if(!db.prepare('SELECT 1 FROM external_post_deletions WHERE firebase_uid=? LIMIT 1').get(uid))
            db.prepare('DELETE FROM account_deletion_jobs WHERE firebase_uid=?').run(uid);
          else db.prepare("UPDATE account_deletion_jobs SET last_error='external-post-removal-pending' WHERE firebase_uid=?").run(uid);
        }catch{
          db.prepare("UPDATE account_deletion_jobs SET last_error='retry-required' WHERE firebase_uid=?").run(uid);
        }
      }
    }finally{running=false}
  };
}
