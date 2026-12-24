import type { DatabaseSync } from 'node:sqlite';
import type { Router, RequestHandler } from 'express';
import {accountRestriction,groupRestriction,recordAdminAction} from './adminActions.ts';
import { randomUUID } from 'node:crypto';

const tables = {profile:'users',coin:'collection_items',bullion:'bullion_items',colonial:'colonial_pattern_items',group:'chat_groups'} as const;
type Kind = keyof typeof tables;
const isKind = (value: unknown): value is Kind => typeof value === 'string' && Object.hasOwn(tables,value);

export function initCommunitySafety(db: DatabaseSync) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS community_blocks (
      blocker_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      blocked_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      created_at TEXT NOT NULL,
      PRIMARY KEY(blocker_id, blocked_id), CHECK(blocker_id <> blocked_id)
    );
    CREATE INDEX IF NOT EXISTS community_blocks_blocked ON community_blocks(blocked_id,blocker_id);
    CREATE TABLE IF NOT EXISTS community_reports (
      id TEXT PRIMARY KEY, reporter_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      subject_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      kind TEXT NOT NULL, content_id TEXT NOT NULL, reason TEXT NOT NULL,
      state TEXT NOT NULL DEFAULT 'pending', created_at TEXT NOT NULL,
      reviewed_at TEXT, reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL
    );
    CREATE UNIQUE INDEX IF NOT EXISTS community_reports_pending
      ON community_reports(reporter_id,kind,content_id) WHERE state='pending';
    CREATE TABLE IF NOT EXISTS community_hidden (
      kind TEXT NOT NULL, content_id TEXT NOT NULL,
      subject_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
      reviewer_id TEXT REFERENCES users(id) ON DELETE SET NULL, hidden_at TEXT NOT NULL,
      PRIMARY KEY(kind,content_id)
    );
  `);
}

export function hiddenContent(db:DatabaseSync,kind:Kind,id:unknown) {
  return typeof id==='string' && !!db.prepare('SELECT 1 FROM community_hidden WHERE kind=? AND content_id=?').get(kind,id);
}
export function visibleUser(db:DatabaseSync,actor:string|undefined,target:unknown) {
  if (!actor || typeof target!=='string' || actor===target) return true; // legacy demo or self
  if (accountRestriction(db,target) || hiddenContent(db,'profile',target)) return false;
  return !db.prepare('SELECT 1 FROM community_blocks WHERE (blocker_id=? AND blocked_id=?) OR (blocker_id=? AND blocked_id=?)').get(actor,target,target,actor);
}
export function canInteract(db:DatabaseSync,actor:string|undefined,target:unknown) {
  return !actor || (!hiddenContent(db,'profile',actor) && visibleUser(db,actor,target));
}
export function visibleItem(db:DatabaseSync,actor:string|undefined,kind:Kind,id:unknown,owner:unknown) {
  return !actor || owner===actor || (visibleUser(db,actor,owner) && !hiddenContent(db,kind,id));
}
export function visibleGroup(db:DatabaseSync,actor:string|undefined,id:unknown) {
  if(!actor) return true;
  if(typeof id!=='string') return false;
  const group=db.prepare('SELECT leader_id FROM chat_groups WHERE id=?').get(id);
  return !!group && visibleUser(db,actor,group.leader_id) && !hiddenContent(db,'group',id) && groupRestriction(db,id)?.kind!=='archive';
}

function subject(db:DatabaseSync,kind:Kind,id:string) {
  const row=db.prepare('SELECT * FROM '+tables[kind]+' WHERE id=?').get(id);
  if(!row) return undefined;
  return {row, owner:String(kind==='profile'?row.id:kind==='group'?row.leader_id:row.owner_id)};
}
function canReport(db:DatabaseSync,actor:string,kind:Kind,id:string,owner:string) {
  if (kind==='group') {
    const group=db.prepare('SELECT is_public FROM chat_groups WHERE id=?').get(id);
    return visibleGroup(db,actor,id) && (!!group?.is_public || !!db.prepare('SELECT 1 FROM chat_group_members WHERE group_id=? AND user_id=?').get(id,actor));
  }
  if(!visibleItem(db,actor,kind,id,owner)) return false;
  return kind==='profile' || !!db.prepare('SELECT 1 FROM users WHERE id=? AND is_collection_private=0').get(owner);
}

function moderator(db: DatabaseSync, actor: string | undefined) {
  return !!actor && !!db.prepare('SELECT 1 FROM users WHERE id=? AND (is_admin=1 OR is_mod=1)').get(actor);
}

export function registerCommunitySafety(router:Router,db:DatabaseSync) {
  const requireActor:RequestHandler=(_req,res,next)=>res.locals.accountId?next():res.status(401).json({error:'Real account required.'});
  router.get('/community/blocks',requireActor,(_req,res)=>{
    res.json(db.prepare('SELECT b.blocked_id AS id,u.username,b.created_at FROM community_blocks b JOIN users u ON u.id=b.blocked_id WHERE b.blocker_id=? ORDER BY b.created_at DESC').all(res.locals.accountId));
  });
  router.post('/community/blocks/:id',requireActor,(req,res)=>{
    const actor=String(res.locals.accountId),target=req.params.id;
    if (actor===target || !db.prepare('SELECT 1 FROM users WHERE id=?').get(target)) return res.status(400).json({error:'Invalid collector.'});
    db.prepare('INSERT OR IGNORE INTO community_blocks VALUES(?,?,?)').run(actor,target,new Date().toISOString());
    return res.json({success:true});
  });
  router.delete('/community/blocks/:id',requireActor,(req,res)=>{
    db.prepare('DELETE FROM community_blocks WHERE blocker_id=? AND blocked_id=?').run(res.locals.accountId,req.params.id);
    return res.json({success:true});
  });
  router.post('/community/reports',requireActor,(req,res)=>{
    const actor=String(res.locals.accountId), {kind,content_id,reason}=req.body;
    if(!isKind(kind)||typeof content_id!=='string'||typeof reason!=='string'||!reason.trim()||reason.length>500)
      return res.status(400).json({error:'Choose content and enter a reason (500 characters or less).'});
    const data=subject(db,kind,content_id);
    if(!data || data.owner===actor || !canReport(db,actor,kind,content_id,data.owner)) return res.status(404).json({error:'Content unavailable.'});
    const result=db.prepare(`INSERT OR IGNORE INTO community_reports (id, reporter_id, subject_id, kind,content_id,reason,created_at)
      VALUES(?,?,?,?,?,?,?)`).run(randomUUID(),actor,data.owner,kind,content_id,reason.trim(),new Date().toISOString());
    if(!result.changes) return res.status(409).json({error:'You already reported this content.'});
    if(reason.trim().toLowerCase().startsWith('child safety')){
      const notify=db.prepare(`INSERT INTO notifications(id,user_id,type,title,message,data_json,is_read,created_at) VALUES(?,?,'community_safety','Priority safety report','A child safety concern requires prompt review in the Admin Hub.',?,0,?)`);
      for(const account of db.prepare('SELECT id FROM users WHERE is_admin=1 OR is_mod=1').all()){
        notify.run(randomUUID(),String(account.id),JSON.stringify({kind}),new Date().toISOString());
      }
    }
    return res.status(201).json({success:true});
  });
  router.get('/admin/community-reports',requireActor,(_req,res)=>{
    if(!moderator(db,res.locals.accountId)) return res.status(403).json({error:'Moderator access required.'});
    const reports=db.prepare(`SELECT r.id,r.kind,r.content_id,r.subject_id,r.reason,r.created_at,u.username AS subject_username
      FROM community_reports r JOIN users u ON u.id=r.subject_id WHERE r.state='pending' ORDER BY (LOWER(r.reason) LIKE 'child safety%') DESC,r.created_at ASC`).all();
    return res.json(reports.map(r=>{
      const data=isKind(r.kind)?subject(db,r.kind,String(r.content_id)):undefined;
      const row=data?.row;
      // Select only relevant moderation evidence, never account/session fields.
      const evidence=row?Object.fromEntries(['username','profile_photo','about_me','account_info','notes','main_photo','label','name','description','icon_url','rules','grade','photos_json'].filter(key=>row[key]!=null).map(key=>[key,row[key]])):{};
      const photos=r.kind==='coin'&&row?db.prepare('SELECT photo_url FROM coin_photos WHERE collection_item_id=? LIMIT 20').all(String(r.content_id)).map(p=>p.photo_url):[];
      return {...r,available:!!row,evidence,photos};
    }));
  });
  router.post('/admin/community-reports/:id/resolve',requireActor,(req,res)=>{
    const actor=String(res.locals.accountId);
    if(!moderator(db,actor)) return res.status(403).json({error:'Moderator access required.'});
    if(!['dismiss','hide'].includes(req.body?.decision)) return res.status(400).json({error:'Choose a valid decision.'});
    const report=db.prepare("SELECT * FROM community_reports WHERE id=? AND state='pending'").get(req.params.id);
    if(!report) return res.status(409).json({error:'Report already reviewed.'});
    const reason=typeof req.body?.reason==='string'?req.body.reason.trim().slice(0,500):'';
    if(!reason) return res.status(400).json({error:'Enter a moderation reason.'});
    if(req.body.decision==='hide' && report.kind==='profile' && db.prepare('SELECT 1 FROM users WHERE id=? AND is_admin=1').get(String(report.subject_id))) return res.status(403).json({error:'Administrator accounts are protected.'});
    const now=new Date().toISOString();
    db.exec('SAVEPOINT resolve_community_report');
    try{
      if(req.body.decision==='hide'&&isKind(report.kind)){
        const data=subject(db,report.kind,String(report.content_id));
        if(data) db.prepare(`INSERT OR REPLACE INTO community_hidden(kind,content_id,subject_id,reviewer_id,hidden_at) VALUES(?,?,?,?,?)`)
          .run(report.kind,report.content_id,data.owner,actor,now);
      }
      db.prepare("UPDATE community_reports SET state=?,reviewed_at=?,reviewer_id=? WHERE kind=? AND content_id=? AND state='pending'")
        .run(req.body.decision==='hide'?'hidden':'dismissed',now,actor,report.kind,report.content_id);
      recordAdminAction(db,actor,String(report.subject_id),String(report.kind),String(report.content_id),String(req.body.decision),reason);
      db.exec('RELEASE resolve_community_report');
      return res.json({success:true});
    } catch(err){ db.exec('ROLLBACK TO resolve_community_report; RELEASE resolve_community_report'); throw err; }
  });
  router.get('/admin/community-hidden',requireActor,(_req,res)=>{
    if(!moderator(db,res.locals.accountId)) return res.status(403).json({error:'Moderator access required.'});
    return res.json(db.prepare('SELECT h.kind,h.content_id,h.hidden_at,u.username AS subject_username FROM community_hidden h JOIN users u ON u.id=h.subject_id ORDER BY h.hidden_at DESC').all());
  });
  router.delete('/admin/community-hidden/:kind/:id',requireActor,(req,res)=>{
    if(!moderator(db,res.locals.accountId)) return res.status(403).json({error:'Moderator access required.'});
    if(!isKind(req.params.kind)) return res.status(400).json({error:'Unknown content type.'});
    const why=typeof req.body?.reason==='string'?req.body.reason.trim().slice(0,500):'';
    if(!why)return res.status(400).json({error:'Enter a moderation reason.'});
    const row=db.prepare('SELECT subject_id FROM community_hidden WHERE kind=? AND content_id=?').get(req.params.kind,req.params.id);
    if(!row)return res.status(404).json({error:'Content no longer hidden.'});
    db.exec('SAVEPOINT restore_community_content');
    try{
      db.prepare('DELETE FROM community_hidden WHERE kind=? AND content_id=?').run(req.params.kind,req.params.id);
      recordAdminAction(db,String(res.locals.accountId),String(row.subject_id),req.params.kind,req.params.id,'restore',why);
      db.exec('RELEASE restore_community_content');
    }catch(err){db.exec('ROLLBACK TO restore_community_content; RELEASE restore_community_content');throw err;}
    return res.json({success:true});
  });
}
