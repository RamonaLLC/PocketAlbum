import React, { useState, useEffect, useRef } from 'react';
import {
  Globe, ArrowLeft,
  Sparkles, Loader2, Shield, Settings, Info
} from 'lucide-react';
import { ChatMessage, ChatGroup, User } from '../types.ts';
import {
  fetchChatMessages, sendChatMessage, fetchUserGroups,
  fetchGroupDetail, fetchGroupInvitations
} from '../utils/api.ts';
import { ChatSidebar } from './chat/ChatSidebar.tsx';
import { ChatMessageItem } from './chat/ChatMessageItem.tsx';
import { ChatInput } from './chat/ChatInput.tsx';
import { CreateGroupModal } from './chat/CreateGroupModal.tsx';
import { JoinGroupModal } from './chat/JoinGroupModal.tsx';
import { GroupInvitesModal } from './chat/GroupInvitesModal.tsx';
import { GroupDetailsModal } from './chat/GroupDetailsModal.tsx';
import { ChatModerationModal } from './chat/ChatModerationModal.tsx';

interface ChatSectionProps {
  currentUser: User;
  isActive?: boolean;
  onViewUserCollection: (userId: string) => void;
}

export const ChatSection: React.FC<ChatSectionProps> = ({
  currentUser,
  isActive = true,
  onViewUserCollection,
}) => {
  const [activeChatId, setActiveChatId] = useState<string | null>(null);
  const [activeGroup, setActiveGroup] = useState<ChatGroup | null>(null);
  const [userGroups, setUserGroups] = useState<ChatGroup[]>([]);
  const [pendingInvitesCount, setPendingInvitesCount] = useState<number>(0);
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(true);

  // Modals
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [showJoinModal, setShowJoinModal] = useState(false);
  const [showInvitesModal, setShowInvitesModal] = useState(false);
  const [showDetailsModal, setShowDetailsModal] = useState(false);
  const [showModerationModal, setShowModerationModal] = useState(false);

  // Prefilled mention
  const [prefilledMention, setPrefilledMention] = useState<string | null>(null);

  const feedRef = useRef<HTMLDivElement>(null);
  const followLatest = useRef(true);
  const activeChatRef = useRef(activeChatId);
  activeChatRef.current = activeChatId;

  // Load User Groups & Pending Invites
  const loadUserGroupsAndInvites = async () => {
    try {
      const [groups, invites] = await Promise.all([
        fetchUserGroups(currentUser.id),
        fetchGroupInvitations(currentUser.id),
      ]);
      setUserGroups(groups);
      setPendingInvitesCount(invites.received?.length || 0);
    } catch (err) {
      console.error('Failed to load user groups or invites:', err);
    }
  };

  // Load Group Detail if group is active
  const loadActiveGroupDetail = async (groupId: string) => {
    try {
      const g = await fetchGroupDetail(groupId, currentUser.id);
      if (activeChatRef.current === groupId) setActiveGroup(g);
    } catch (err) {
      console.error('Failed to load group detail:', err);
      if (activeChatRef.current === groupId) setActiveChatId(null);
    }
  };

  // Load Messages for the current chat
  const loadMessages = async () => {
    if (!activeChatId) return;
    const requestedChat = activeChatId;
    try {
      const channelParam = activeChatId === 'universal' ? 'universal' : `group:${activeChatId}`;
      const data = await fetchChatMessages(channelParam, currentUser.id);
      if (activeChatRef.current === requestedChat) setMessages(data);
    } catch (err) {
      console.error('Failed to load chat messages:', err);
    } finally {
      if (activeChatRef.current === requestedChat) setLoadingMessages(false);
    }
  };

  // Initial load
  useEffect(() => {
    loadUserGroupsAndInvites();
  }, [currentUser.id]);

  // When active chat changes
  useEffect(() => {
    followLatest.current = true;
    if (!activeChatId) {
      setMessages([]);
      setActiveGroup(null);
      return;
    }
    setLoadingMessages(true);
    setActiveGroup(null);
    setMessages([]);
    if (activeChatId === 'universal') {
      setActiveGroup(null);
    } else {
      loadActiveGroupDetail(activeChatId);
    }
    loadMessages();

  }, [activeChatId]);

  // Polling for live chat updates every 3.5 seconds
  useEffect(() => {
    if (!isActive) return;
    const interval = setInterval(() => {
      if (activeChatId) loadMessages();
      loadUserGroupsAndInvites();
    }, 3500);

    return () => clearInterval(interval);
  }, [activeChatId, isActive]);

  // Keep a reader's place through background refreshes.
  const lastMessage = messages.at(-1);
  useEffect(() => {
    const feed = feedRef.current;
    if (feed && (followLatest.current || lastMessage?.sender_id === currentUser.id)) {
      feed.scrollTop = feed.scrollHeight;
    }
  }, [lastMessage?.id, loadingMessages, currentUser.id]);

  // Handlers
  const handleSelectChat = (chatId: string) => {
    if (chatId === activeChatId) {
      loadMessages();
      if (feedRef.current) feedRef.current.scrollTop = feedRef.current.scrollHeight;
      return;
    }
    setActiveChatId(chatId);
  };

  const handleSendMessage = async (content: string, imageUrl?: string) => {
    if (!activeChatId) return;
    const channelParam = activeChatId === 'universal' ? 'universal' : `group:${activeChatId}`;
    const newMsg = await sendChatMessage(currentUser.id, channelParam, content, imageUrl);
    if (activeChatRef.current === activeChatId) setMessages(prev => [...prev, newMsg]);
  };

  const handleGroupCreated = (newGroup: ChatGroup) => {
    setUserGroups(prev => [newGroup, ...prev]);
    setActiveChatId(newGroup.id);
  };

  const handleInviteAccepted = (groupId: string) => {
    loadUserGroupsAndInvites();
    setActiveChatId(groupId);
  };

  const isUniversal = activeChatId === 'universal';
  const currentChatName = isUniversal ? 'Universal Chat' : activeGroup?.name || 'Group Chat';
  const allowPicturesInCurrent = isUniversal || activeGroup?.allow_pictures !== 0;

  return (
    <div className="relative bg-paper border border-rule/45 rounded-3xl overflow-hidden shadow-2xl shadow-ink/10 guide-chat flex flex-col md:flex-row">
      {/* Show the conversation list first, at every screen size. */}
      <div
        className={`shrink-0 h-full ${activeChatId ? 'hidden md:block w-full md:w-64 lg:w-72' : 'block w-full'}`}
      >
        <ChatSidebar
          currentUser={currentUser}
          activeChatId={activeChatId}
          userGroups={userGroups}
          pendingInvitesCount={pendingInvitesCount}
          onSelectChat={handleSelectChat}
          onCreateGroupClick={() => setShowCreateModal(true)}
          onJoinGroupClick={() => setShowJoinModal(true)}
          onGroupInvitesClick={() => setShowInvitesModal(true)}
        />
      </div>

      {/* MAIN CHAT AREA */}
      {activeChatId && <div className="flex-1 flex flex-col justify-between bg-sheet/80 min-w-0 h-full">
        {/* Chat Header */}
        <div className="chat-heading px-3 sm:px-5 py-3 bg-paper border-b border-rule/40 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            {/* Return to the conversation list */}
            <button
              onClick={() => setActiveChatId(null)}
              className="px-2.5 py-1.5 rounded-xl bg-linen hover:bg-wash text-ink hover:text-fir transition-colors shrink-0 border border-rule/50 flex items-center gap-1.5 cursor-pointer shadow-sm"
              aria-label="Back to channels"
              title="Back to channels"
            >
              <ArrowLeft className="w-4 h-4 text-pine" />
            </button>

            <div
              className={`w-10 h-10 rounded-2xl hidden sm:flex items-center justify-center text-xl shrink-0 shadow-inner overflow-hidden ${
                isUniversal
                  ? 'bg-pine/10 border border-pine/50 text-pine'
                  : 'bg-linen border border-rule/50'
              }`}
            >
              {isUniversal ? (
                <Globe className="w-5 h-5 text-pine" />
              ) : activeGroup?.icon_url && (activeGroup.icon_url.startsWith('http') || activeGroup.icon_url.startsWith('data:image')) ? (
                <img
                  src={activeGroup.icon_url}
                  alt={activeGroup.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-contain"
                />
              ) : (
                <span>{activeGroup?.icon_url || '🪙'}</span>
              )}
            </div>

            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-xl sm:text-2xl font-serif font-medium text-ink truncate tracking-tight pt-1">
                  {currentChatName}
                </h3>
                {isUniversal ? (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-800 border border-emerald-500/30 flex items-center gap-1">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-400" />
                    Public
                  </span>
                ) : activeGroup?.is_leader ? (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-serif font-bold bg-pine/10 text-fir border border-pine/40">
                    Host
                  </span>
                ) : null}
              </div>

              <p className="text-xs text-secondary truncate">
                {isUniversal
                  ? 'Open to all collectors'
                  : `${activeGroup?.members_count || 1} members · Led by @${activeGroup?.leader_username || 'Leader'}`}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {/* Message review */}
            {(Boolean(currentUser.is_admin || currentUser.is_mod) || activeGroup?.is_leader || activeGroup?.user_role === 'moderator') && <button
              onClick={() => setShowModerationModal(true)}
              className="px-2.5 py-1.5 rounded-xl bg-linen hover:bg-wash text-ink hover:text-fir border border-rule/60 text-xs font-serif font-semibold flex items-center gap-1.5 transition-colors shrink-0 shadow-sm cursor-pointer"
              title="Chat moderation"
            >
              <Shield className="w-3.5 h-3.5 text-pine" />
              <span className="hidden sm:inline">Moderation</span>
            </button>}

            {/* Group Details / Settings Action */}
            {!isUniversal && activeGroup && (
              <button
                onClick={() => setShowDetailsModal(true)}
                className="px-3 py-1.5 rounded-xl bg-linen hover:bg-wash text-ink border border-rule/60 text-xs font-serif font-semibold flex items-center gap-1.5 transition-colors shrink-0 shadow-sm cursor-pointer"
                title="View Group Details & Settings"
              >
                {activeGroup.is_leader ? (
                  <>
                    <Settings className="w-3.5 h-3.5 text-pine" />
                    <span className="hidden sm:inline">Manage group</span>
                    {activeGroup.pending_requests_count ? (
                      <span className="w-4 h-4 rounded-full bg-pine text-sheet text-[9px] font-bold flex items-center justify-center">
                        {activeGroup.pending_requests_count}
                      </span>
                    ) : null}
                  </>
                ) : (
                  <>
                    <Info className="w-3.5 h-3.5 text-secondary" />
                    <span className="hidden sm:inline">Group info</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>

        {/* Messages Feed */}
        <div className="conversation" ref={feedRef} role="log" aria-label={currentChatName}
          onScroll={e => {
            const feed = e.currentTarget;
            followLatest.current = feed.scrollHeight - feed.clientHeight - feed.scrollTop < 72;
          }}>
          {loadingMessages ? (
            <div className="py-24 text-center text-xs text-secondary flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-pine" />
              Loading conversation...
            </div>
          ) : messages.length === 0 ? (
            <div className="my-auto px-4 text-center text-secondary text-sm space-y-2">
              <Sparkles className="w-8 h-8 mx-auto text-pine/70" />
              <p className="font-serif text-2xl text-ink">Welcome to {currentChatName}</p>
              <p className="text-secondary max-w-sm mx-auto">
                {isUniversal
                  ? 'Share a recent find or ask other collectors for grading advice.'
                  : 'Say hello and share your latest find.'}
              </p>
            </div>
          ) : (
            messages.map((msg, index) => (
              <React.Fragment key={msg.id}>
              {(index === 0 || new Date(msg.created_at).toDateString() !== new Date(messages[index - 1].created_at).toDateString()) && (
                <time className="chat-date" dateTime={msg.created_at}>
                  {new Date(msg.created_at).toLocaleDateString(undefined, { month: 'long', day: 'numeric', year: 'numeric' })}
                </time>
              )}
              <ChatMessageItem
                message={msg}
                currentUser={currentUser}
                onViewUserProfile={onViewUserCollection}
                onTagUser={username => setPrefilledMention(username)}
              />
              </React.Fragment>
            ))
          )}
        </div>

        {/* Input Bar */}
        {activeGroup?.locked_until && new Date(activeGroup.locked_until)>new Date() ? <p className="p-4 text-sm text-secondary">This group is locked until {new Date(activeGroup.locked_until).toLocaleString()}.</p> : <ChatInput
          currentUser={currentUser}
          channelName={currentChatName}
          allowPictures={allowPicturesInCurrent}
          onSendMessage={handleSendMessage}
          prefilledMention={prefilledMention || undefined}
          onClearPrefilledMention={() => setPrefilledMention(null)}
        />}
      </div>}

      {/* MODALS */}
      {showCreateModal && (
        <CreateGroupModal
          currentUser={currentUser}
          onClose={() => setShowCreateModal(false)}
          onGroupCreated={handleGroupCreated}
        />
      )}

      {showJoinModal && (
        <JoinGroupModal
          currentUser={currentUser}
          onClose={() => setShowJoinModal(false)}
          onJoinedOrSelected={(group) => {
            loadUserGroupsAndInvites();
            handleSelectChat(group.id);
            setShowJoinModal(false);
          }}
        />
      )}

      {showInvitesModal && (
        <GroupInvitesModal
          currentUser={currentUser}
          onClose={() => setShowInvitesModal(false)}
          onInviteAccepted={handleInviteAccepted}
        />
      )}

      {showModerationModal && (
        <ChatModerationModal
          currentUser={currentUser}
          onClose={() => setShowModerationModal(false)}
        />
      )}

      {showDetailsModal && activeGroup && (
        <GroupDetailsModal
          groupId={activeGroup.id}
          currentUser={currentUser}
          onClose={() => setShowDetailsModal(false)}
          onGroupUpdated={updated => {
            setActiveGroup(updated);
            loadUserGroupsAndInvites();
          }}
          onLeftOrDeleted={() => {
            setActiveChatId(null);
            loadUserGroupsAndInvites();
          }}
          onViewUserProfile={onViewUserCollection}
        />
      )}
    </div>
  );
};
