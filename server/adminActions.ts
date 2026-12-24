import { randomUUID } from 'node:crypto';
import type { DatabaseSync } from 'node:sqlite';
import type { Router, RequestHandler } from 'express';
import { validUsername, usernameKey, usernameTaken, usernameConflict } from './usernames.ts';

export function initAdminActions(db:DatabaseSync){
  db.exec(`
    CREATE TABLE IF NOT EXISTS admin_account_restrictions(
      user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK(kind IN ('ban','suspend')),
      until_at TEXT, reason TEXT NOT NULL,
      operator_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_group_restrictions(
      group_id TEXT PRIMARY KEY REFERENCES chat_groups(id) ON DELETE CASCADE,
      kind TEXT NOT NULL CHECK(kind IN ('lock','archive')),
      until_at TEXT, reason TEXT NOT NULL,
      operator_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      updated_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS admin_name_restrictions(
      user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      normalized_name TEXT NOT NULL,
      PRIMARY KEY(user_id,normalized_name)
    );
    CREATE TABLE IF NOT EXISTS admin_action_audit(
      id TEXT PRIMARY KEY, operator_id TEXT REFERENCES users(id) ON DELETE SET NULL,
      subject_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_kind TEXT NOT NULL, subject_ref TEXT NOT NULL, action TEXT NOT NULL,
      reason TEXT NOT NULL, created_at TEXT NOT NULL
    );
  `);
}
export function accountRestriction(db:DatabaseSync,id:string){
  return db.prepare("SELECT kind,until_at,reason FROM admin_account_restrictions WHERE user_id=? AND (kind='ban' OR until_at>?)").get(id,new Date().toISOString());
}
export function groupRestriction(db:DatabaseSync,id:string){
  return db.prepare("SELECT kind,until_at,reason FROM admin_group_restrictions WHERE group_id=? AND (kind='archive' OR until_at>?)").get(id,new Date().toISOString());
}
export function prohibitedName(db:DatabaseSync,id:string,name:string){
  return db.prepare('SELECT normalized_name FROM admin_name_restrictions WHERE user_id=?').all(id).some(row=>usernameKey(String(row.normalized_name))===usernameKey(name));
}
export function recordAdminAction(db:DatabaseSync,operator:string,subject:string,kind:string,ref:string,action:string,reason:string){
  db.prepare('INSERT INTO admin_action_audit VALUES(?,?,?,?,?,?,?,?)').run(randomUUID(),operator,subject,kind,ref,action,reason,new Date().toISOString());
}
function reasonText(value:unknown){
  return typeof value==='string'&&value.trim().length>0&&value.trim().length<=500?value.trim():null;
}
function validUntil(value:unknown){
  if(typeof value!=='string') return null;
  const stamp=Date.parse(value);
  return Number.isFinite(stamp)&&stamp>Date.now()&&stamp<=Date.now()+366*86400000?new Date(stamp).toISOString():null;
}
function transaction<T>(db:DatabaseSync,fn:()=>T){
  db.exec('SAVEPOINT admin_action');
  try{const result=fn();db.exec('RELEASE admin_action');return result;}
  catch(err){db.exec('ROLLBACK TO admin_action; RELEASE admin_action');throw err;}
}
export function registerAdminActions(router:Router,db:DatabaseSync){
  const admin:RequestHandler=(_req,res,next)=>{
    const actor=res.locals.accountId;
    if(!actor||!db.prepare('SELECT 1 FROM users WHERE id=? AND is_admin=1').get(actor))return res.status(403).json({error:'Administrator access required.'});
    next();
  };
  router.get('/admin/hub/accounts',admin,(req,res)=>{
    const q=String(req.query.q||'').trim().slice(0,100);
    const rows=db.prepare(`SELECT u.id,u.username,u.created_at,u.is_admin,u.is_mod,u.chat_banned,u.chat_ban_expires_at
      FROM users u WHERE u.username LIKE ? OR u.id=? ORDER BY u.created_at DESC LIMIT 100`).all('%'+q+'%',q);
    res.json(rows.map(row=>({...row,restriction:accountRestriction(db,String(row.id))||null})));
  });
  router.post('/admin/hub/accounts/:id',admin,(req,res)=>{
    const operator=String(res.locals.accountId),target=req.params.id,{action,reason,username,until}=req.body;
    const why=reasonText(reason);
    if(!why||!['ban','suspend','restore','rename'].includes(action)) return res.status(400).json({error:'Choose an action and enter a reason.'});
    const user=db.prepare('SELECT id,username,is_admin FROM users WHERE id=?').get(target);
    if(!user) return res.status(404).json({error:'Collector not found.'});
    if(user.is_admin||operator===target) return res.status(403).json({error:'Administrator accounts are protected.'});
    const expiration=action==='suspend'?validUntil(until):null;
    if(action==='suspend'&&!expiration) return res.status(400).json({error:'Choose a future end time, within one year.'});
    const clean=typeof username==='string'?username.trim():'';
    if(action==='rename'&&!validUsername(clean)) return res.status(400).json({error:'Choose a valid username (3–40 characters).'});
    if(action==='rename'&&(usernameKey(clean)===usernameKey(String(user.username))||prohibitedName(db,target,clean)||usernameTaken(db,clean,target))) return res.status(409).json({error:'Username is unavailable.'});
    try { transaction(db,()=>{
      if(action==='restore') db.prepare('DELETE FROM admin_account_restrictions WHERE user_id=?').run(target);
      else if(action==='rename'){
        db.prepare('INSERT OR IGNORE INTO admin_name_restrictions VALUES(?,?)').run(target,usernameKey(String(user.username)));
        db.prepare('UPDATE users SET username=?,username_key=? WHERE id=?').run(clean,usernameKey(clean),target);
      }else{
        db.prepare('INSERT OR REPLACE INTO admin_account_restrictions VALUES(?,?,?,?,?,?)').run(target,action,expiration,why,operator,new Date().toISOString());
        // Existing app sessions cannot continue after a restriction is applied.
        db.prepare('DELETE FROM auth_sessions WHERE firebase_uid IN (SELECT firebase_uid FROM auth_identities WHERE user_id=?)').run(target);
      }
      recordAdminAction(db,operator,target,'account',target,action,why);
    }); } catch (error) {
      if (usernameConflict(error)) return res.status(409).json({error:'Username is unavailable.'});
      throw error;
    }
    res.json({success:true});
  });
  router.get('/admin/hub/groups',admin,(req,res)=>{
    const q=String(req.query.q||'').trim().slice(0,100);
    const rows=db.prepare(`SELECT g.id,g.name,g.leader_id,u.username AS leader_username,
      (SELECT COUNT(*) FROM chat_group_members WHERE group_id=g.id) AS members_count
      FROM chat_groups g JOIN users u ON u.id=g.leader_id WHERE g.name LIKE ? OR g.id=? ORDER BY g.created_at DESC LIMIT 100`).all('%'+q+'%',q);
    res.json(rows.map(row=>({...row,restriction:groupRestriction(db,String(row.id))||null})));
  });
  router.post('/admin/hub/groups/:id',admin,(req,res)=>{
    const operator=String(res.locals.accountId),id=req.params.id,{action,reason,until}=req.body;
    const why=reasonText(reason);
    if(!why||!['lock','archive','restore'].includes(action))return res.status(400).json({error:'Choose an action and enter a reason.'});
    const group=db.prepare('SELECT leader_id FROM chat_groups WHERE id=?').get(id);
    if(!group)return res.status(404).json({error:'Group not found.'});
    const expiration=action==='lock'?validUntil(until):null;
    if(action==='lock'&&!expiration)return res.status(400).json({error:'Choose a future end time, within one year.'});
    transaction(db,()=>{
      if(action==='restore') db.prepare('DELETE FROM admin_group_restrictions WHERE group_id=?').run(id);
      else db.prepare('INSERT OR REPLACE INTO admin_group_restrictions VALUES(?,?,?,?,?,?)').run(id,action,expiration,why,operator,new Date().toISOString());
      recordAdminAction(db,operator,String(group.leader_id),'group',id,action,why);
    });
    res.json({success:true});
  });
  router.get('/admin/hub/messages',admin,(req,res)=>{
    const q=String(req.query.q||'').trim().slice(0,100),channel=String(req.query.channel||'').trim().slice(0,100);
    res.json(db.prepare(`SELECT m.id,m.sender_id,u.username,m.channel_id,m.content,m.image_url,m.created_at,
      COALESCE(r.state,'visible') AS state FROM chat_messages m JOIN users u ON u.id=m.sender_id
      LEFT JOIN chat_message_reviews r ON r.message_id=m.id
      WHERE (m.content LIKE ? OR u.username LIKE ? OR m.id=?) AND (?='' OR m.channel_id=?)
      ORDER BY m.created_at DESC LIMIT 100`).all('%'+q+'%','%'+q+'%',q,channel,channel));
  });
  router.post('/admin/hub/messages/:id',admin,(req,res)=>{
    const operator=String(res.locals.accountId),id=req.params.id,{action,reason}=req.body;
    const why=reasonText(reason);
    if(!why||!['remove','restore'].includes(action))return res.status(400).json({error:'Choose an action and enter a reason.'});
    const message=db.prepare('SELECT sender_id FROM chat_messages WHERE id=?').get(id);
    if(!message)return res.status(404).json({error:'Message not found.'});
    const now=new Date().toISOString();
    transaction(db,()=>{
      db.prepare(`INSERT INTO chat_message_reviews(message_id,state,updated_at,moderator_id) VALUES(?,?,?,?) ON CONFLICT(message_id) DO UPDATE SET state=excluded.state,updated_at=excluded.updated_at,moderator_id=excluded.moderator_id`).run(id,action==='remove'?'removed':'approved',now,operator);
      db.prepare('UPDATE chat_message_reports SET resolved_at=? WHERE message_id=? AND resolved_at IS NULL').run(now,id);
      recordAdminAction(db,operator,String(message.sender_id),'message',id,action,why);
    });
    res.json({success:true});
  });
  router.get('/admin/hub/news',admin,(req,res)=>{
    const q=String(req.query.q||'').trim().slice(0,100);
    res.json(db.prepare(`SELECT id,title AS name,source_name,original_url,summary AS content,status AS state,created_at
      FROM news_articles WHERE status IN ('PENDING_REVIEW','REJECTED') AND (title LIKE ? OR source_name LIKE ?)
      ORDER BY created_at DESC LIMIT 100`).all('%'+q+'%','%'+q+'%'));
  });
  router.post('/admin/hub/news/:id',admin,(req,res)=>{
    const {action,reason}=req.body,id=req.params.id;
    if(!reasonText(reason)||!['publish','reject'].includes(action))return res.status(400).json({error:'Choose a decision and review reason.'});
    const article=db.prepare("SELECT id FROM news_articles WHERE id=? AND status IN ('PENDING_REVIEW','REJECTED')").get(id);
    if(!article)return res.status(404).json({error:'Article not awaiting review.'});
    // The admin confirms publication rights to the headline and link; do not
    // automatically republish a third party's image or excerpt.
    const operator=String(res.locals.accountId);
    transaction(db,()=>{
      db.prepare(`UPDATE news_articles SET status=?,image_url=NULL,summary='Read the original story at the publisher.',updated_at=? WHERE id=?`)
        .run(action==='publish'?'PUBLISHED':'REJECTED',new Date().toISOString(),id);
      recordAdminAction(db,operator,operator,'news',id,action,reasonText(reason)!);
    });
    res.json({success:true});
  });
  router.get('/admin/hub/suggestions',admin,(req,res)=>{
    const q=String(req.query.q||'').trim().slice(0,100);
    res.json(db.prepare(`SELECT id,username,suggestion AS content,status AS state,created_at FROM app_suggestions WHERE username LIKE ? OR suggestion LIKE ? ORDER BY created_at DESC LIMIT 100`).all('%'+q+'%','%'+q+'%'));
  });
  router.post('/admin/hub/suggestions/:id',admin,(req,res)=>{
    const operator=String(res.locals.accountId),id=req.params.id,{action,reason}=req.body;
    const why=reasonText(reason);
    if(!why||!['reviewed','resolved','submitted'].includes(action))return res.status(400).json({error:'Choose a status and enter a reason.'});
    const suggestion=db.prepare('SELECT user_id FROM app_suggestions WHERE id=?').get(id);
    if(!suggestion)return res.status(404).json({error:'Suggestion not found.'});
    transaction(db,()=>{
      db.prepare('UPDATE app_suggestions SET status=? WHERE id=?').run(action,id);
      recordAdminAction(db,operator,String(suggestion.user_id),'suggestion',id,action,why);
    });
    res.json({success:true});
  });
  router.get('/admin/hub/audit',admin,(_req,res)=>{
    res.json(db.prepare(`SELECT a.id,a.subject_kind,a.subject_ref,a.action,a.reason,a.created_at,
      op.username AS operator_username,u.username AS subject_username FROM admin_action_audit a
      LEFT JOIN users op ON op.id=a.operator_id JOIN users u ON u.id=a.subject_id
      ORDER BY a.created_at DESC LIMIT 100`).all());
  });
}
