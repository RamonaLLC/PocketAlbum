import type { DatabaseSync } from 'node:sqlite';
import type { RequestHandler } from 'express';
import { COMMUNITY_RULES_VERSION } from '../shared/communityRules.ts';

export function initCommunityRules(db: DatabaseSync) {
  db.exec(`CREATE TABLE IF NOT EXISTS community_rules_acceptances (
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    version TEXT NOT NULL,
    accepted_at TEXT NOT NULL,
    PRIMARY KEY (user_id, version)
  )`);
}

export function acceptedCommunityRules(db: DatabaseSync, userId: string) {
  return !!db.prepare('SELECT 1 FROM community_rules_acceptances WHERE user_id=? AND version=?')
    .get(userId, COMMUNITY_RULES_VERSION);
}

export function acceptCommunityRules(db: DatabaseSync, userId: string, version: unknown) {
  if (version !== COMMUNITY_RULES_VERSION) return false;
  db.prepare('INSERT OR IGNORE INTO community_rules_acceptances VALUES (?, ?, ?)')
    .run(userId, COMMUNITY_RULES_VERSION, new Date().toISOString());
  return true;
}

export function requireCommunityRules(db: DatabaseSync): RequestHandler {
  return (_req, res, next) => {
    if (!res.locals.accountId) return res.status(401).json({error:'Sign in required.'});
    if (!acceptedCommunityRules(db, res.locals.accountId))
      return res.status(403).json({error:'Accept the current community rules to continue.', code:'COMMUNITY_RULES_REQUIRED'});
    next();
  };
}
