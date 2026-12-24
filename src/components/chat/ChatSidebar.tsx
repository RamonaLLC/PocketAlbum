import React from 'react';
import {
  Globe, Plus, Compass, Mail, X, Users, Star
} from 'lucide-react';
import { ChatGroup, User } from '../../types.ts';

interface ChatSidebarProps {
  currentUser: User;
  activeChatId: string | null; // null when browsing conversations
  userGroups: ChatGroup[];
  pendingInvitesCount: number;
  onSelectChat: (chatId: string) => void;
  onCreateGroupClick: () => void;
  onJoinGroupClick: () => void;
  onGroupInvitesClick: () => void;
  onCloseMobileSidebar?: () => void;
}

export const ChatSidebar: React.FC<ChatSidebarProps> = ({
  currentUser,
  activeChatId,
  userGroups,
  pendingInvitesCount,
  onSelectChat,
  onCreateGroupClick,
  onJoinGroupClick,
  onGroupInvitesClick,
  onCloseMobileSidebar,
}) => {
  return (
    <div className="chat-sidebar h-full flex flex-col justify-between bg-paper border-r border-rule/40 p-3 sm:p-4">
      <div className="space-y-4 overflow-y-auto">
        {/* Mobile Header with Close Button */}
        {onCloseMobileSidebar && (
          <div className="flex items-center justify-between md:hidden pb-2.5 mb-1 border-b border-rule/40">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <Users className="w-4 h-4 text-pine" />
              <span>Conversations</span>
            </div>
            <button
              onClick={onCloseMobileSidebar}
              className="px-2.5 py-1 rounded-xl bg-linen hover:bg-wash text-ink hover:text-ink border border-rule/50 text-xs font-serif font-semibold flex items-center gap-1.5 transition-colors cursor-pointer"
              title="Close Channels Menu"
            >
              <X className="w-3.5 h-3.5" />
              <span>Close</span>
            </button>
          </div>
        )}

        {/* Top Action Buttons (Create Group, Join Group, Group Invites) */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-secondary uppercase tracking-wider px-2 mb-1">
            Collector groups
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            <button
              onClick={onCreateGroupClick}
              className="px-2.5 py-2 rounded-xl bg-pine hover:bg-fir text-sheet text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer border border-fir/70"
              title="Create a new numismatic group"
            >
              <Plus className="w-3.5 h-3.5" />
              <span className="truncate">Create Group</span>
            </button>

            <button
              onClick={onJoinGroupClick}
              className="px-2.5 py-2 rounded-xl bg-linen hover:bg-wash border border-rule/50 text-ink text-xs font-semibold flex items-center justify-center gap-1.5 transition-all shadow-sm cursor-pointer"
              title="Discover & join existing groups"
            >
              <Compass className="w-3.5 h-3.5 text-pine" />
              <span className="truncate">Join Group</span>
            </button>
          </div>

          {/* Group Invites Button */}
          <button
            onClick={onGroupInvitesClick}
            className="w-full px-3 py-2 rounded-xl bg-paper hover:bg-wash border border-rule/50 text-ink text-xs font-semibold flex items-center justify-between transition-all cursor-pointer"
          >
            <div className="flex items-center gap-2">
              <Mail className="w-3.5 h-3.5 text-pine" />
              <span>Group Invites</span>
            </div>
            {pendingInvitesCount > 0 ? (
              <span className="px-2 py-0.5 rounded-full bg-pine text-sheet text-[11px] font-extrabold shadow-sm">
                {pendingInvitesCount} New
              </span>
            ) : (
              <span className="text-xs text-secondary">View</span>
            )}
          </button>
        </div>

        {/* Divider */}
        <div className="border-t border-rule/30 my-2" />

        {/* Chat Channels Section */}
        <div className="space-y-1.5">
          <div className="text-xs font-semibold text-secondary uppercase tracking-wider px-2 mb-1">
            Conversations
          </div>

          {/* PERMANENT TOP OPTION: Universal Chat */}
          <button
            onClick={() => onSelectChat('universal')}
            className={`w-full text-left p-3 rounded-2xl transition-all flex items-center gap-3 cursor-pointer ${
              activeChatId === 'universal'
                ? 'bg-wash border border-pine/30 text-fir'
                : 'text-ink hover:text-ink hover:bg-wash border border-transparent'
            }`}
          >
            <div
              className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                activeChatId === 'universal'
                  ? 'bg-pine text-sheet font-bold shadow-md'
                  : 'bg-sheet text-pine border border-rule/50'
              }`}
            >
              <Globe className="w-5 h-5" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold truncate text-ink">
                  Universal Chat
                </span>
                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
              </div>
              <p className="text-[11px] text-secondary truncate mt-0.5">
                Continuous collector chat &bull; @tagging
              </p>
            </div>
          </button>

          {/* User's Group Chats */}
          <div className="pt-2">
            <div className="px-2 mb-1.5 flex items-center justify-between text-[11px] font-semibold text-secondary uppercase tracking-wider">
              <span>My Groups ({userGroups.length})</span>
            </div>

            {userGroups.length === 0 ? (
              <div className="p-3 text-center text-xs text-secondary bg-sheet rounded-xl border border-dashed border-rule/40">
                You haven't joined any groups yet. Use "Create Group" or "Join Group" above!
              </div>
            ) : (
              <div className="space-y-1">
                {userGroups.map(group => {
                  const isActive = activeChatId === group.id;
                  const isLeader = group.is_leader || group.user_role === 'leader';
                  const pendingCount = group.pending_requests_count || 0;

                  return (
                    <button
                      key={group.id}
                      onClick={() => onSelectChat(group.id)}
                      className={`w-full text-left p-2.5 rounded-2xl transition-all flex items-center gap-2.5 cursor-pointer ${
                        isActive
                          ? 'bg-linen border border-pine/70 text-fir shadow-md'
                          : 'text-secondary hover:text-ink hover:bg-wash border border-transparent'
                      }`}
                    >
                      <div className="size-[72px] sm:size-[80px] rounded-xl bg-sheet border border-rule/50 flex items-center justify-center text-3xl shrink-0 overflow-hidden">
                        {group.icon_url && (group.icon_url.startsWith('http') || group.icon_url.startsWith('data:image')) ? (
                          <img
                            src={group.icon_url}
                            alt=""
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-contain"
                          />
                        ) : (
                          <span>{group.icon_url || '🪙'}</span>
                        )}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center justify-between gap-1">
                          <span className="text-xs font-semibold text-ink truncate">
                            {group.name}
                          </span>
                          {isLeader && (
                            <span className="px-1.5 py-0.2 rounded text-[9px] font-bold bg-pine/10 text-fir border border-pine/40 shrink-0">
                              Host
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-secondary flex flex-wrap items-center gap-x-3 gap-y-1 mt-1">
                          <span>{group.members_count || 1} members</span>
                          {(group.leader_username || (group.leader_id === currentUser.id && currentUser.username)) && (
                            <span className="inline-flex items-center gap-1 text-pine">
                              <Star size={13} fill="currentColor" aria-hidden="true" />
                              <strong className="font-bold">Host @{group.leader_username || currentUser.username}</strong>
                            </span>
                          )}
                          {!!group.moderator_usernames?.length && (
                            <span> {group.moderator_usernames.length === 1 ? 'Mod' : 'Mods'} {group.moderator_usernames.map(name => '@' + name).join(', ')}</span>
                          )}
                          {isLeader && pendingCount > 0 && (
                            <span className="px-1.5 rounded-full bg-pine text-sheet font-extrabold text-[9px]">
                              {pendingCount} req
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* User Status Footer */}
      <div className="pt-3 border-t border-rule/30 flex items-center gap-3 px-1 mt-2">
        <img
          src={currentUser.profile_photo || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
          alt={currentUser.username}
          referrerPolicy="no-referrer"
          className="w-9 h-9 rounded-full object-cover border border-rule/70"
        />
        <div className="min-w-0 flex-1">
          <div className="text-xs font-semibold text-ink truncate">
            @{currentUser.username}
          </div>
          <div className="text-xs text-emerald-800 flex items-center gap-1">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            Connected
          </div>
        </div>
      </div>
    </div>
  );
};
