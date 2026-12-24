import type { DatabaseSync } from 'node:sqlite';
import {createHash,randomBytes} from 'node:crypto';
import type {RequestHandler,Request,Response} from 'express';

export const AGE_POLICY_VERSION='18-plus-v1';
const COOKIE='__Host-pocketalbum_age';
const minutes=15*60*1000;
const deniedLifetime=24*60*60*1000;
const options={httpOnly:true,secure:true,sameSite:'lax' as const,path:'/'};
const hash=(token:string)=>createHash('sha256').update(token).digest('hex');

export function eligibleBirthDate(value:unknown,now=new Date()):boolean|null{
  if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return null;
  const [year,month,day]=value.split('-').map(Number);
  if(year<1900||year>now.getUTCFullYear())return null;
  const date=new Date(Date.UTC(year,month-1,day));
  if(date.getUTCFullYear()!==year||date.getUTCMonth()!==month-1||date.getUTCDate()!==day||date>now)return null;
  let age=now.getUTCFullYear()-year;
  if(now.getUTCMonth()+1<month||(now.getUTCMonth()+1===month&&now.getUTCDate()<day))age--;
  return age>=18;
}
export function initAgeTables(db:DatabaseSync){
  db.exec(`CREATE TABLE IF NOT EXISTS age_eligibility_checks(
    user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
    policy_version TEXT NOT NULL, checked_at TEXT NOT NULL
  );
  CREATE TABLE IF NOT EXISTS age_eligibility_tokens(
    token_hash TEXT PRIMARY KEY, eligible INTEGER NOT NULL CHECK(eligible IN (0,1)), expires_at INTEGER NOT NULL
  )`);
  db.prepare('DELETE FROM age_eligibility_tokens WHERE expires_at<=?').run(Date.now());
}
function existingGate(db:DatabaseSync,req:Request){
  const values=(req.headers.cookie||'').split(';').map(p=>p.trim()).filter(p=>p.startsWith(COOKIE+'='));
  if(values.length!==1)return undefined;
  const token=values[0].slice(COOKIE.length+1);
  if(!/^[A-Za-z0-9_-]{43}$/.test(token))return undefined;
  return db.prepare('SELECT token_hash,eligible FROM age_eligibility_tokens WHERE token_hash=? AND expires_at>?').get(hash(token),Date.now());
}
export function hasAgeGate(db:DatabaseSync,req:Request){
  return existingGate(db,req)?.eligible===1;
}
export function issueAgeGate(db:DatabaseSync,req:Request,res:Response){
  const prior=existingGate(db,req);
  if(prior?.eligible===0)return res.status(403).json({error:'Not eligible to use PocketAlbum.'});
  const eligible=eligibleBirthDate(req.body?.birthDate);
  if(eligible===null)return res.status(400).json({error:'Enter a valid birth date.'});
  const token=randomBytes(32).toString('base64url'),duration=eligible?minutes:deniedLifetime;
  db.prepare('DELETE FROM age_eligibility_tokens WHERE expires_at<=?').run(Date.now());
  if(prior)db.prepare('DELETE FROM age_eligibility_tokens WHERE token_hash=?').run(String(prior.token_hash));
  db.prepare('INSERT INTO age_eligibility_tokens VALUES(?,?,?)').run(hash(token),eligible?1:0,Date.now()+duration);
  res.cookie(COOKIE,token,{...options,maxAge:duration});
  return eligible?res.json({eligible:true}):res.status(403).json({error:'Not eligible to use PocketAlbum.'});
}
export function accountAgeEligible(db:DatabaseSync,id:string){
  return !!db.prepare('SELECT 1 FROM age_eligibility_checks WHERE user_id=? AND policy_version=?').get(id,AGE_POLICY_VERSION);
}
export function confirmAccountAge(db:DatabaseSync,req:Request,res:Response,id:string){
  const token=existingGate(db,req);
  if(token?.eligible!==1)return false;
  db.exec('SAVEPOINT confirm_age');
  try{
    db.prepare('INSERT OR REPLACE INTO age_eligibility_checks VALUES(?,?,?)').run(id,AGE_POLICY_VERSION,new Date().toISOString());
    db.prepare('DELETE FROM age_eligibility_tokens WHERE token_hash=?').run(String(token.token_hash));
    db.exec('RELEASE confirm_age');
    res.clearCookie(COOKIE,options);
    return true;
  }catch(err){db.exec('ROLLBACK TO confirm_age; RELEASE confirm_age');throw err;}
}
export function requireAgeEligible(db:DatabaseSync):RequestHandler{
  return (_req,res,next)=>{
    const actor=res.locals.accountId;
    if(!actor||!accountAgeEligible(db,actor))return res.status(403).json({error:'Age eligibility check required.',code:'AGE_CHECK_REQUIRED'});
    next();
  };
}
