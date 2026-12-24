import express, { type Request, type Response, type RequestHandler } from 'express';
import { randomUUID, createHash, randomBytes } from 'node:crypto';
import { applicationDefault, initializeApp } from 'firebase-admin/app';
import { getAuth, type Auth, type DecodedIdToken } from 'firebase-admin/auth';
import { db } from './db.ts';
import { provisionOwnerAdmin } from './ownerAdmin.ts';
import { initDeletionTables, pendingDeletion, queueDeletion, deletionProcessor } from './accountDeletion.ts';
import {initAgeTables,issueAgeGate,hasAgeGate,confirmAccountAge,accountAgeEligible,requireAgeEligible} from './ageEligibility.ts';
import { accountRestriction } from './adminActions.ts';
import { initCommunityRules, acceptedCommunityRules, acceptCommunityRules, requireCommunityRules } from './communityRules.ts';
import { COMMUNITY_RULES_VERSION } from '../shared/communityRules.ts';
import { FacebookService } from './facebookService.ts';
import { availableUsername, nameUsername, usernameFromDisplayName, usernameKey } from './usernames.ts';

const COOKIE = '__Host-pocketalbum_session';
const LIFETIME = 5 * 24 * 60 * 60 * 1000;
const cookieOptions = { httpOnly: true, secure: true, sameSite: 'lax' as const, path: '/' };

export function authConfiguration() {
  if (process.env.POCKETALBUM_AUTH_MODE === 'preview') {
    if (process.env.NODE_ENV === 'production') throw new Error('Demo authentication is forbidden in production.');
    return null;
  }
  const localOnly = process.env.POCKETALBUM_AUTH_MODE === 'local';
  if (localOnly && process.env.NODE_ENV === 'production') {
    throw new Error('Local authentication is forbidden in production.');
  }
  const apiKey = process.env.FIREBASE_WEB_API_KEY;
  const authDomain = process.env.FIREBASE_AUTH_DOMAIN;
  const projectId = process.env.FIREBASE_PROJECT_ID;
  const appId = process.env.FIREBASE_WEB_APP_ID;
  const origin = process.env.POCKETALBUM_PUBLIC_ORIGIN;
  const port = Number(process.env.PORT) || 3000;
  const allowedOrigin = localOnly
    ? origin === 'http://localhost:' + port
    : !!origin && origin.startsWith('https://') && new URL(origin).origin === origin;
  if (!apiKey || !authDomain || !projectId || !appId || !origin || !allowedOrigin) {
    throw new Error('Real accounts require Firebase web settings and an HTTPS POCKETALBUM_PUBLIC_ORIGIN. For local demo only set POCKETALBUM_AUTH_MODE=preview.');
  }
  if (process.env.FIREBASE_AUTH_EMULATOR_HOST) throw new Error('Firebase Auth emulator is not allowed in real-account mode.');
  if (localOnly && !process.env.POCKETALBUM_DB_PATH) {
    throw new Error('Local authentication requires a separate POCKETALBUM_DB_PATH.');
  }
  const ownerFirebaseUid = process.env.POCKETALBUM_OWNER_FIREBASE_UID;
  if (ownerFirebaseUid && (ownerFirebaseUid.length > 128 || /\s/.test(ownerFirebaseUid))) {
    throw new Error('Invalid POCKETALBUM_OWNER_FIREBASE_UID.');
  }
  return { publicConfig: { apiKey, authDomain, projectId, appId }, origin, localOnly, ownerFirebaseUid };
}

export function initAccountTables() {
  db.exec(`CREATE TABLE IF NOT EXISTS auth_identities (
    firebase_uid TEXT PRIMARY KEY NOT NULL,
    user_id TEXT UNIQUE NOT NULL REFERENCES users(id) ON DELETE CASCADE
  );
  CREATE TABLE IF NOT EXISTS auth_sessions (
    session_hash TEXT PRIMARY KEY NOT NULL,
    firebase_uid TEXT NOT NULL REFERENCES auth_identities(firebase_uid) ON DELETE CASCADE,
    expires_at INTEGER NOT NULL
  )`);
  initDeletionTables(db);
  initCommunityRules(db);
  initAgeTables(db);
}

export function accountForIdentity(uid: string, base: string): string {
  const found = db.prepare('SELECT user_id FROM auth_identities WHERE firebase_uid = ?').get(uid);
  if (found) return String(found.user_id);
  // Never attach a verified identity to a legacy username/email automatically.
  const account = randomUUID();
  db.exec('SAVEPOINT create_account');
  try {
    const username = availableUsername(db, base);
    db.prepare(`INSERT INTO users (id, username, username_key, profile_photo, about_me, account_info, created_at,
      is_collection_private, facebook_sharing_pref) VALUES (?, ?, ?, '/icon.svg', '', '', ?, 1, 'never')`)
      .run(account, username, usernameKey(username), new Date().toISOString());
    db.prepare('INSERT INTO auth_identities (firebase_uid, user_id) VALUES (?, ?)').run(uid, account);
    db.exec('RELEASE create_account');
    return account;
  } catch (error) {
    db.exec('ROLLBACK TO create_account; RELEASE create_account');
    throw error;
  }
}

const sessionHash = (value: string) => createHash('sha256').update(value).digest('hex');

function cookie(req: Request): string | undefined {
  // Reject ambiguity rather than picking between duplicate cookies.
  const matches = (req.headers.cookie ?? '').split(';').map(p => p.trim()).filter(p => p.startsWith(COOKIE + '='));
  return matches.length === 1 ? matches[0].slice(COOKIE.length + 1) : undefined;
}

export function validIdentity(token: DecodedIdToken, recent = false) {
  return token.email_verified === true && typeof token.uid === 'string' && !!token.uid &&
    ['password', 'google.com'].includes(token.firebase.sign_in_provider) &&
    (!recent || (Date.now() / 1000 - token.auth_time < 300 && token.auth_time <= Date.now() / 1000 + 60));
}

export function createAccountAuth(config: NonNullable<ReturnType<typeof authConfiguration>>, firebaseAuth?: Auth) {
  const auth = firebaseAuth ?? getAuth(initializeApp(config.localOnly ? { projectId: config.publicConfig.projectId } : { credential: applicationDefault(), projectId: config.publicConfig.projectId }));
  const lifetime = config.localOnly ? 60 * 60 * 1000 : LIFETIME;
  const router = express.Router();
  const processDeletion = deletionProcessor(db, auth, postId => FacebookService.removeOwnedPost(postId));
  const sameOrigin: RequestHandler = (req, res, next) => {
    if (!['GET', 'HEAD'].includes(req.method) && req.get('origin') !== config.origin) {
      return res.status(403).json({ error: 'Invalid request origin.' });
    }
    next();
  };
  const noCache: RequestHandler = (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); };
  const requireAccount: RequestHandler = async (req, res, next) => {
    try {
      const value = cookie(req);
      if (!value) return res.status(401).json({ error: 'Sign in required.' });
      const issued = db.prepare('SELECT firebase_uid FROM auth_sessions WHERE session_hash=? AND expires_at>?').get(sessionHash(value), Date.now());
      if (!issued) return res.status(401).json({ error: 'Sign in required.' });
      const uid = String(issued.firebase_uid);
      if (pendingDeletion(db, uid)) return res.status(401).json({ error: 'Account deletion is pending.' });
      // Local developer testing only: an opaque session is issued after signed
      // Firebase ID-token verification, with expiry capped at that token's
      // expiry. Production still verifies Firebase cookies and revocation.
      if (!config.localOnly) {
        const claims = await auth.verifySessionCookie(value, true);
        if (uid !== claims.uid || !validIdentity(claims)) return res.status(401).json({ error: 'Sign in required.' });
      }
      const row = db.prepare('SELECT user_id FROM auth_identities WHERE firebase_uid = ?').get(uid);
      if (!row) return res.status(401).json({ error: 'Sign in required.' });
      if(accountRestriction(db,String(row.user_id))) return res.status(403).json({error:'This PocketAlbum account is restricted. Contact the administrator.'});
      res.locals.accountId = String(row.user_id);
      res.locals.firebaseUid = uid;
      next();
    } catch {
      res.status(401).json({ error: 'Session expired. Sign in again.' });
    }
  };
  router.use(noCache, sameOrigin);
  router.get('/config', (_req, res) => res.json({ mode: 'firebase', firebase: config.publicConfig, deletionEnabled: !config.localOnly }));
  router.get('/age-status',(req,res)=>res.json({eligible:hasAgeGate(db,req)}));
  router.post('/age-check',(req,res)=>issueAgeGate(db,req,res));
  router.post('/age-confirm',requireAccount,(req,res)=>{
    const actor=String(res.locals.accountId);
    if(!confirmAccountAge(db,req,res,actor)) return res.status(403).json({error:'Age eligibility check required.'});
    return res.json({success:true});
  });
  router.post('/session', async (req, res) => {
    try {
      if(!hasAgeGate(db,req))return res.status(403).json({error:'Age eligibility check required.',code:'AGE_CHECK_REQUIRED'});
      const idToken = req.body?.idToken;
      if (typeof idToken !== 'string' || idToken.length > 10000) return res.status(400).json({ error: 'Invalid sign-in request.' });
      const token = await auth.verifyIdToken(idToken, !config.localOnly);
      if (!validIdentity(token, true)) return res.status(401).json({ error: 'Verify your email and sign in again.' });
      if (pendingDeletion(db, token.uid)) return res.status(403).json({ error: 'Account deletion is pending.' });
      const existing = db.prepare('SELECT user_id FROM auth_identities WHERE firebase_uid=?').get(token.uid);
      const base = usernameFromDisplayName(token.name) ?? nameUsername(req.body?.firstName, req.body?.lastName);
      if (!existing && !base) return res.status(422).json({error:'Enter your first and last name to create your public username.',code:'NAME_REQUIRED'});
      const sessionLifetime = config.localOnly
        ? Math.min(lifetime, token.exp * 1000 - Date.now()) : lifetime;
      if (!Number.isFinite(sessionLifetime) || sessionLifetime <= 0) {
        return res.status(401).json({ error: 'Sign in again.' });
      }
      // Never create a project-level credential merely to preview locally.
      // Firebase verifies the signature, audience, issuer and expiration of
      // the ID token using the project's public keys before issuing this token.
      const session = config.localOnly ? randomBytes(32).toString('base64url')
        : await auth.createSessionCookie(idToken, { expiresIn: sessionLifetime });
      if (pendingDeletion(db, token.uid)) return res.status(403).json({ error: 'Account deletion is pending.' });
      if(!hasAgeGate(db,req))return res.status(403).json({error:'Age eligibility check required.',code:'AGE_CHECK_REQUIRED'});
      const id = existing ? String(existing.user_id) : accountForIdentity(token.uid, base!);
      if(accountRestriction(db,id)) return res.status(403).json({error:'This PocketAlbum account is restricted. Contact the administrator.'});
      // The UID came from a freshly verified Firebase token, never from
      // browser profile fields. Only the operator-configured owner is elevated.
      if(!confirmAccountAge(db,req,res,id)) return res.status(403).json({error:'Age eligibility check required.',code:'AGE_CHECK_REQUIRED'});
      provisionOwnerAdmin(db, token.uid, config.ownerFirebaseUid);
      db.prepare('DELETE FROM auth_sessions WHERE expires_at <= ?').run(Date.now());
      db.prepare('INSERT OR REPLACE INTO auth_sessions (session_hash, firebase_uid, expires_at) VALUES (?, ?, ?)').run(sessionHash(session), token.uid, Date.now() + sessionLifetime);
      res.cookie(COOKIE, session, { ...cookieOptions, maxAge: sessionLifetime });
      res.json({ userId: id });
    } catch {
      res.status(401).json({ error: 'Could not start a session. Sign in again.' });
    }
  });
  // The external web page can authenticate directly with a fresh Firebase
  // token; no installed app or prior PocketAlbum session is required.
  router.post('/account-deletion', async (req, res) => {
    if (config.localOnly) return res.status(409).json({ error: 'Real account deletion is disabled in the local preview.' });
    if (req.body?.confirmation !== 'DELETE' || typeof req.body?.idToken !== 'string' || req.body.idToken.length > 10000)
      return res.status(400).json({ error: 'Sign in and confirm deletion first.' });
    try {
      const token = await auth.verifyIdToken(req.body.idToken, true);
      if (!validIdentity(token, true)) return res.status(401).json({ error: 'Verify your email and sign in again.' });
      queueDeletion(db, token.uid);
      res.clearCookie(COOKIE, cookieOptions);
      res.status(202).json({ status: 'pending', message: 'Your account deletion request has been received.' });
      void processDeletion().catch(() => console.error('Account deletion worker failed; requests remain pending.'));
    } catch {
      res.status(400).json({ error: 'Could not request deletion. Please sign in again or contact support.' });
    }
  });
  router.get('/me', requireAccount, (_req, res) => res.json({
    userId: res.locals.accountId, ageEligible:accountAgeEligible(db,String(res.locals.accountId)), communityRulesVersion: COMMUNITY_RULES_VERSION,
    communityRulesAccepted: acceptedCommunityRules(db, res.locals.accountId)
  }));
  router.post('/community-rules', requireAccount, (req, res) => {
    if (req.body?.accepted !== true || !acceptCommunityRules(db, res.locals.accountId, req.body?.version))
      return res.status(400).json({error:'Please explicitly accept the current version of the community rules.'});
    res.json({success:true, communityRulesVersion: COMMUNITY_RULES_VERSION});
  });
  router.post('/logout', (req, res) => {
    const value = cookie(req);
    if (value) db.prepare('DELETE FROM auth_sessions WHERE session_hash = ?').run(sessionHash(value));
    res.clearCookie(COOKIE, cookieOptions);
    res.json({ success: true });
  });
  return { router, guard: [noCache, sameOrigin, requireAccount, requireAgeEligible(db), requireCommunityRules(db)], processDeletion };
}
