import {ReportContent} from '../CommunitySafety';
import React, { useState, useEffect } from 'react';
import { X, Search, Users, Shield, Check, Clock, Loader2, Sparkles, Globe, Lock, UserPlus, MessageCircle } from 'lucide-react';
import { discoverGroups, sendGroupJoinRequest, joinGroupDirect } from '../../utils/api.ts';
import { ChatGroup, User } from '../../types.ts';

interface JoinGroupModalProps {
  currentUser: User;
  onClose: () => void;
  onJoinedOrSelected?: (group: ChatGroup) => void;
}

export const JoinGroupModal: React.FC<JoinGroupModalProps> = ({
  currentUser,
  onClose,
  onJoinedOrSelected,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [groups, setGroups] = useState<ChatGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [requestingMap, setRequestingMap] = useState<Record<string, boolean>>({});
  const [feedbackMap, setFeedbackMap] = useState<Record<string, string>>({});

  const loadGroups = async (query = '') => {
    setLoading(true);
    try {
      const data = await discoverGroups(currentUser.id, query);
      setGroups(data);
    } catch (err) {
      console.error('Failed to load groups:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadGroups();
  }, []);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    loadGroups(searchQuery);
  };

  const handleJoinDirect = async (group: ChatGroup) => {
    if (requestingMap[group.id]) return;
    setRequestingMap(prev => ({ ...prev, [group.id]: true }));

    try {
      await joinGroupDirect(group.id, currentUser.id);
      setFeedbackMap(prev => ({ ...prev, [group.id]: 'Joined successfully!' }));
      setGroups(prev =>
        prev.map(g => (g.id === group.id ? { ...g, is_member: true, members_count: (g.members_count || 1) + 1 } : g))
      );
      if (onJoinedOrSelected) {
        onJoinedOrSelected({ ...group, is_member: true });
      }
    } catch (err: any) {
      setFeedbackMap(prev => ({ ...prev, [group.id]: err.message || 'Failed to join group' }));
    } finally {
      setRequestingMap(prev => ({ ...prev, [group.id]: false }));
    }
  };

  const handleJoinRequest = async (groupId: string) => {
    if (requestingMap[groupId]) return;
    setRequestingMap(prev => ({ ...prev, [groupId]: true }));

    try {
      const res = await sendGroupJoinRequest(groupId, currentUser.id);
      setFeedbackMap(prev => ({ ...prev, [groupId]: res.message || 'Request sent' }));
      setGroups(prev =>
        prev.map(g => (g.id === groupId ? { ...g, has_pending_request: true } : g))
      );
    } catch (err: any) {
      setFeedbackMap(prev => ({ ...prev, [groupId]: err.message || 'Failed to send request' }));
    } finally {
      setRequestingMap(prev => ({ ...prev, [groupId]: false }));
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/55 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-lg bg-paper border border-rule/70 rounded-3xl shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-rule/40 bg-paper">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-pine/10 text-pine flex items-center justify-center border border-pine/40">
              <Users className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-serif font-bold text-ink">Join a Guild</h3>
              <p className="text-xs text-secondary">Discover and join numismatic community circles</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-secondary hover:text-ink hover:bg-wash transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Search Bar */}
        <div className="p-4 border-b border-rule/30 bg-sheet">
          <form onSubmit={handleSearchSubmit} className="relative">
            <Search className="w-4 h-4 text-secondary absolute left-3.5 top-3" />
            <input
              type="text"
              value={searchQuery}
              onChange={e => {
                setSearchQuery(e.target.value);
                if (!e.target.value) loadGroups('');
              }}
              placeholder="Search groups by name (e.g. Morgan, Colonial, Gold)..."
              className="w-full pl-10 pr-4 py-2 bg-sheet border border-rule/50 rounded-xl text-xs text-ink placeholder-secondary/50 focus:outline-none focus:border-pine"
            />
          </form>
        </div>

        {/* Group List */}
        <div className="p-4 max-h-[60vh] overflow-y-auto space-y-3">
          {loading ? (
            <div className="py-16 text-center text-xs text-secondary flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-pine" />
              Searching communities...
            </div>
          ) : groups.length === 0 ? (
            <div className="py-16 text-center text-xs text-secondary">
              <Sparkles className="w-8 h-8 mx-auto text-secondary mb-2" />
              No groups found matching "{searchQuery}".
            </div>
          ) : (
            groups.map(group => {
              const isMember = group.is_member;
              const hasPending = group.has_pending_request;
              const isRequesting = requestingMap[group.id];
              const feedback = feedbackMap[group.id];
              const isGroupPublic = group.is_public !== 0;

              return (
                <div
                  key={group.id}
                  className="p-4 rounded-2xl bg-sheet border border-rule/40 hover:border-rule transition-all flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="flex items-start gap-3 min-w-0">
                    <div className="w-11 h-11 rounded-2xl bg-linen border border-rule/60 flex items-center justify-center text-2xl shrink-0 overflow-hidden">
                      {group.icon_url && (group.icon_url.startsWith('http') || group.icon_url.startsWith('data:')) ? (
                        <img src={group.icon_url} alt={group.name} className="w-full h-full object-contain" />
                      ) : (
                        <span>{group.icon_url || '🪙'}</span>
                      )}
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-sm font-serif font-bold text-ink truncate">
                          {group.name}
                        </span>
                        {group.leader_id!==currentUser.id&&(isGroupPublic||group.is_member)&&<ReportContent kind="group" id={group.id} label="Report group" />}
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-linen text-ink">
                          <Users className="w-2.5 h-2.5" />
                          {group.members_count || 1} {group.members_count === 1 ? 'member' : 'members'}
                        </span>
                        {isGroupPublic ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/10 text-emerald-800 border border-emerald-500/20">
                            <Globe className="w-2.5 h-2.5" />
                            Public
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-paper text-secondary border border-rule/40">
                            <Lock className="w-2.5 h-2.5" />
                            Private
                          </span>
                        )}
                      </div>

                      {group.description && (
                        <p className="text-xs text-secondary mt-1 line-clamp-2 leading-relaxed">
                          {group.description}
                        </p>
                      )}

                      <div className="text-[10px] text-secondary mt-1.5 flex items-center gap-1 flex-wrap">
                        <Shield className="w-3 h-3 text-pine" />
                        Host: <span className="text-ink font-medium">@{group.leader_username}</span>
                        {!isGroupPublic && (
                          <span className="text-secondary">&bull; Requires leader approval</span>
                        )}
                      </div>
                    </div>
                  </div>

                  {/* Status / Action Button */}
                  <div className="shrink-0 self-end sm:self-center">
                    {feedback && (
                      <div className="text-[10px] text-pine font-medium mb-1 text-right">
                        {feedback}
                      </div>
                    )}

                    {isMember ? (
                      <button
                        onClick={() => onJoinedOrSelected && onJoinedOrSelected(group)}
                        className="px-3.5 py-1.5 bg-pine hover:bg-fir text-sheet rounded-xl text-xs font-serif font-bold shadow-md border border-fir/70 flex items-center gap-1.5 transition-all cursor-pointer"
                        title="Jump directly to this group's chat"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Open Chat</span>
                      </button>
                    ) : hasPending ? (
                      <div className="flex items-center gap-1.5 px-3 py-1.5 bg-linen border border-pine/40 text-pine rounded-xl text-xs font-serif font-semibold">
                        <Clock className="w-3.5 h-3.5 animate-pulse" />
                        Request Pending
                      </div>
                    ) : isGroupPublic ? (
                      <button
                        onClick={() => handleJoinDirect(group)}
                        disabled={isRequesting}
                        className="px-4 py-2 bg-pine hover:bg-fir text-sheet rounded-xl text-xs font-serif font-bold shadow-md border border-fir/70 disabled:opacity-50 flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        {isRequesting ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Joining...
                          </>
                        ) : (
                          <>
                            <UserPlus className="w-3.5 h-3.5" />
                            Join Guild
                          </>
                        )}
                      </button>
                    ) : (
                      <button
                        onClick={() => handleJoinRequest(group.id)}
                        disabled={isRequesting}
                        className="px-4 py-2 bg-linen hover:bg-wash text-ink hover:text-fir border border-rule/60 rounded-xl text-xs font-serif font-bold shadow-md disabled:opacity-50 flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        {isRequesting ? (
                          <>
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                            Sending...
                          </>
                        ) : (
                          'Request to Join'
                        )}
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-rule/30 bg-sheet flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-linen hover:bg-wash text-ink text-xs font-serif font-bold rounded-xl border border-rule/50 transition-colors cursor-pointer"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};
