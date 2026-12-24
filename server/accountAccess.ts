import type { RequestHandler } from 'express';
import type { DatabaseSync } from 'node:sqlite';
import {groupRestriction} from './adminActions.ts';
import {visibleUser,visibleItem,visibleGroup,canInteract,hiddenContent} from './communitySafety.ts';

// The existing API accepts actor IDs for the local demo. In real-account mode,
// never treat those IDs as credentials. Explicitly authorize ownership and roles.
export function authorizeAccount(db: DatabaseSync): RequestHandler {
  return (req, res, next) => {
    const actor = res.locals.accountId as string | undefined;
    if (!actor) return res.status(401).json({ error: 'Sign in required.' });
    const deny = () => res.status(403).json({ error: 'Access denied.' });
    const method = req.method.toUpperCase();
    const read = method === 'GET' || method === 'HEAD';
    const route = req.path.toLowerCase();
    let parts: string[];
    try { parts = req.path.split('/').filter(Boolean).map(decodeURIComponent); }
    catch { return res.status(400).json({ error: 'Invalid path.' }); }
    const query = req.query;
    const body = req.body ?? {};
    if (!read && (typeof body !== 'object' || Array.isArray(body))) {
      return res.status(400).json({ error: 'Invalid request.' });
    }
    // These names are actor identifiers throughout routes.ts/chatReviews.ts.
    const actorKeys = ['user_id', 'current_user_id', 'viewer_id', 'voter_id', 'moderator_id',
      'reporter_id', 'sender_id', 'inviter_id', 'leader_id', 'admin_id'];
    for (const key of actorKeys) {
      if (query[key] !== undefined && query[key] !== actor) return deny();
      if (body[key] !== undefined && body[key] !== actor) return deny();
    }
    if (!read && body.owner_id !== undefined && body.owner_id !== actor) return deny();
    // Fill actor fields when handlers might otherwise use an anonymous fallback.
    for (const key of ['user_id', 'current_user_id', 'viewer_id', 'voter_id', 'moderator_id']) query[key] = actor;
    if (!read) {
      for (const key of actorKeys) body[key] = actor;
      body.owner_id = actor;
      req.body = body;
    }
    const role = db.prepare('SELECT is_admin, is_mod, username FROM users WHERE id = ?').get(actor) as
      { is_admin: number; is_mod: number; username: string } | undefined;
    if (!role) return deny();
    if (!read && route === '/suggestions') body.username = role.username;

    if (parts[0] === 'auth') return deny(); // legacy demo registration
    if (parts[0] === 'users' && read && parts[1] && !visibleUser(db,actor,parts[1])) return deny();
    if (parts[0] === 'users' && !read && parts[1] !== actor) return deny();
    if (parts[0] === 'facebook' && route !== '/facebook/confirm-coin-post' && !role.is_admin) return deny();
    if (parts[0] === 'admin' && parts[1] !== 'chat-message-reports' && !role.is_admin && !role.is_mod) return deny();
    if (parts[0] === 'news' && (parts[1] === 'sources' || (!read && parts[3] !== 'react')) && !role.is_admin) return deny();

    const canViewCollection = (id: unknown) => {
      if (typeof id !== 'string') return false;
      if (id === actor) return true;
      return visibleUser(db,actor,id) && !!db.prepare('SELECT 1 FROM users WHERE id = ? AND is_collection_private = 0').get(id);
    };
    const itemOwner = (table: 'collection_items' | 'bullion_items' | 'colonial_pattern_items', id: string) =>
      db.prepare('SELECT owner_id FROM ' + table + ' WHERE id = ?').get(id)?.owner_id;
    const checkItem = (owner: unknown) => owner !== undefined && (read ? canViewCollection(owner) : owner === actor);

    if (parts[0] === 'collection' || parts[0] === 'bullion' || parts[0] === 'colonials') {
      const table = parts[0] === 'collection' ? 'collection_items' : parts[0] === 'bullion' ? 'bullion_items' : 'colonial_pattern_items';
      const id = parts[0] === 'collection' ? (parts[1] === 'item' ? parts[2] : undefined) : parts[1];
      const kind = parts[0] === 'collection' ? 'coin' : parts[0] === 'bullion' ? 'bullion' : 'colonial';
      if (id && (!checkItem(itemOwner(table, id)) || (read && !visibleItem(db,actor,kind,id,itemOwner(table,id))))) return deny();
      if (!id && read && !canViewCollection(query.owner_id)) return deny();
    }
    if (parts[0] === 'coin-votes') {
      const owner = itemOwner('collection_items', parts[1] || '');
      if (!canViewCollection(owner) || !visibleItem(db,actor,'coin',parts[1],owner) || (!read && !canInteract(db,actor,owner))) return deny();
    }
    if (!read && route === '/votes' && !canInteract(db,actor,body.target_user_id)) return deny();
    if (!read && method==='POST' && route === '/friends' && !canInteract(db,actor,body.friend_id)) return deny();
    if (!read && route === '/friend-requests' && !canInteract(db,actor,body.receiver_id)) return deny();
    if (!read && method==='POST' && parts[0]==='friend-requests' && parts[2]==='respond') {
      const sender=db.prepare('SELECT sender_id FROM friend_requests WHERE id=? AND receiver_id=?').get(parts[1],actor)?.sender_id;
      if(!canInteract(db,actor,sender)) return deny();
    }
    if (!read && hiddenContent(db,'profile',actor) && (parts[0]==='chat' || parts[0]==='votes' || parts[0]==='friends' || parts[0]==='friend-requests' || parts[0]==='news') && parts[3]!=='leave') return deny();
    if (route === '/facebook/confirm-coin-post' && itemOwner('collection_items', String(body.coin_id)) !== actor) return deny();

    if (parts[0] === 'chat') {
      if (parts[1] === 'messages') {
        const channel = read ? query.channel_id ?? 'universal' : body.channel_id ?? 'universal';
        // The UI supports universal and group chat. Do not expose arbitrary direct-message channels.
        if (typeof channel !== 'string' || (!['universal', 'lounge'].includes(channel) && !channel.startsWith('group:'))) return deny();
        if (!read && channel.startsWith('group:') && groupRestriction(db,channel.slice(6))) return res.status(403).json({error:'This group is temporarily locked or removed.'});
        if (channel.startsWith('group:') && !visibleGroup(db,actor,channel.slice(6))) return deny();
        if (channel.startsWith('group:') && !db.prepare('SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?').get(channel.slice(6), actor)) return deny();
        if (!read && body.recipient_id) return deny();
      }
      if (!read && parts[1]==='groups' && parts[2] && parts[3]!=='leave' && groupRestriction(db,parts[2])) return res.status(403).json({error:'This group is temporarily locked or removed.'});
      if (parts[1]==='groups' && parts[2] && parts[2]!=='discover' && parts[3]!=='leave' && !visibleGroup(db,actor,parts[2])) return deny();
      if (!read && parts[1]==='groups' && parts[3]==='requests' && parts[5]==='respond') {
        const target=db.prepare('SELECT user_id FROM chat_group_requests WHERE id=? AND group_id=?').get(parts[4],parts[2])?.user_id;
        if(!canInteract(db,actor,target)) return deny();
      }
      if (!read && parts[1]==='invitations' && parts[3]==='respond') {
        const invite=db.prepare('SELECT inviter_user_id,group_id FROM chat_group_invitations WHERE id=? AND invited_user_id=?').get(parts[2],actor);
        if(!invite || !canInteract(db,actor,invite.inviter_user_id) || !visibleGroup(db,actor,invite.group_id) || groupRestriction(db,String(invite.group_id))) return deny();
      }
      if (read && parts[1] === 'groups' && parts[2] && parts[2] !== 'discover') {
        const group = db.prepare('SELECT is_public FROM chat_groups WHERE id = ?').get(parts[2]);
        const member = db.prepare('SELECT 1 FROM chat_group_members WHERE group_id = ? AND user_id = ?').get(parts[2], actor);
        if (!member && (!group?.is_public || parts[3] === 'members')) return deny();
      }
    }
    next();
  };
}
