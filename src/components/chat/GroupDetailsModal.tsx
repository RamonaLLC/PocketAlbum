import { ReportContent } from '../CommunitySafety';
import React, { useState, useEffect, useRef } from 'react';
import {
  X, Users, Settings, UserMinus, UserPlus, Check, Ban,
  Loader2, AlertTriangle, LogOut, BookOpen, Save,
  Globe, Lock, Camera
} from 'lucide-react';
import {
  fetchGroupDetail, fetchGroupMembers, removeGroupMember,
  leaveGroup, fetchGroupJoinRequests, respondToJoinRequest,
  updateGroup, sendGroupInvite
} from '../../utils/api.ts';
import { ChatGroup, GroupMember, GroupJoinRequest, User } from '../../types.ts';

interface GroupDetailsModalProps {
  groupId: string;
  currentUser: User;
  onClose: () => void;
  onGroupUpdated: (group: ChatGroup) => void;
  onLeftOrDeleted: () => void;
  onViewUserProfile?: (userId: string) => void;
}

const PHOTO_EMOJI_PRESETS = ['🪙', '💰', '📸', '🦅', '💎', '👑', '⭐', '🔥', '🏆', '🔍', '🏛️', '🇺🇸'];

export const GroupDetailsModal: React.FC<GroupDetailsModalProps> = ({
  groupId,
  currentUser,
  onClose,
  onGroupUpdated,
  onLeftOrDeleted,
  onViewUserProfile,
}) => {
  const [group, setGroup] = useState<ChatGroup | null>(null);
  const [members, setMembers] = useState<GroupMember[]>([]);
  const [requests, setRequests] = useState<GroupJoinRequest[]>([]);
  const [activeTab, setActiveTab] = useState<'overview' | 'members' | 'requests' | 'settings'>('overview');
  const [loading, setLoading] = useState(true);

  // Invite member form state
  const [showInviteForm, setShowInviteForm] = useState(false);
  const [inviteUsername, setInviteUsername] = useState('');
  const [isSendingInvite, setIsSendingInvite] = useState(false);
  const [inviteFeedback, setInviteFeedback] = useState<string | null>(null);

  // Member removal confirmation state
  const [confirmRemoveMember, setConfirmRemoveMember] = useState<GroupMember | null>(null);
  const [isRemoving, setIsRemoving] = useState(false);

  // Leave group confirmation state
  const [confirmLeave, setConfirmLeave] = useState(false);
  const [isLeaving, setIsLeaving] = useState(false);

  // Settings form state (for Leader)
  const [editName, setEditName] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editIcon, setEditIcon] = useState('🪙');
  const [editIsPublic, setEditIsPublic] = useState(true);
  const [editRules, setEditRules] = useState('');
  const [editProfanity, setEditProfanity] = useState(true);
  const [editSpam, setEditSpam] = useState(true);
  const [editPictures, setEditPictures] = useState(true);
  const [editMemberInvites, setEditMemberInvites] = useState(true);
  const [editColor, setEditColor] = useState('amber');
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsFeedback, setSettingsFeedback] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Join request action state
  const [respondingRequestId, setRespondingRequestId] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    try {
      const g = await fetchGroupDetail(groupId, currentUser.id);
      setGroup(g);
      setEditName(g.name);
      setEditDesc(g.description || '');
      setEditIcon(g.icon_url || '🪙');
      setEditIsPublic(g.is_public !== 0);
      setEditRules(g.rules || '');
      setEditProfanity(g.profanity_filter === 1);
      setEditSpam(g.spam_filter === 1);
      setEditPictures(g.allow_pictures === 1);
      setEditMemberInvites(g.allow_member_invites === 1);
      setEditColor(g.chat_color || 'amber');

      const m = await fetchGroupMembers(groupId);
      setMembers(m);

      if (g.is_leader) {
        const r = await fetchGroupJoinRequests(groupId, currentUser.id);
        setRequests(r);
      }
    } catch (err) {
      console.error('Failed to load group details:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, [groupId]);

  const isLeader = group?.is_leader;
  const canInvite = isLeader || (group?.allow_member_invites === 1);

  const handleSendInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inviteUsername.trim() || isSendingInvite) return;

    setIsSendingInvite(true);
    setInviteFeedback(null);

    try {
      const res = await sendGroupInvite(groupId, currentUser.id, inviteUsername.trim());
      setInviteFeedback(res.message || 'Invitation sent successfully!');
      setInviteUsername('');
    } catch (err: any) {
      setInviteFeedback(err.message || 'Failed to send invitation.');
    } finally {
      setIsSendingInvite(false);
    }
  };

  const handleRemoveMember = async () => {
    if (!confirmRemoveMember || isRemoving) return;
    setIsRemoving(true);

    try {
      await removeGroupMember(groupId, confirmRemoveMember.user_id, currentUser.id);
      setMembers(prev => prev.filter(m => m.user_id !== confirmRemoveMember.user_id));
      setConfirmRemoveMember(null);
    } catch (err: any) {
      alert(err.message || 'Failed to remove member');
    } finally {
      setIsRemoving(false);
    }
  };

  const handleLeaveGroup = async () => {
    if (isLeaving) return;
    setIsLeaving(true);

    try {
      await leaveGroup(groupId, currentUser.id);
      onLeftOrDeleted();
      onClose();
    } catch (err: any) {
      alert(err.message || 'Failed to leave group');
      setIsLeaving(false);
    }
  };

  const handleRespondRequest = async (requestId: string, action: 'accept' | 'deny') => {
    if (respondingRequestId) return;
    setRespondingRequestId(requestId);

    try {
      await respondToJoinRequest(groupId, requestId, currentUser.id, action);
      setRequests(prev => prev.filter(r => r.request_id !== requestId));
      if (action === 'accept') {
        const updatedMembers = await fetchGroupMembers(groupId);
        setMembers(updatedMembers);
      }
    } catch (err: any) {
      alert(err.message || 'Failed to respond to request');
    } finally {
      setRespondingRequestId(null);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSavingSettings) return;

    setIsSavingSettings(true);
    setSettingsFeedback(null);

    try {
      const updated = await updateGroup(groupId, {
        user_id: currentUser.id,
        name: editName.trim(),
        description: editDesc.trim() || undefined,
        icon_url: editIcon,
        rules: editRules.trim() || undefined,
        profanity_filter: editProfanity ? 1 : 0,
        spam_filter: editSpam ? 1 : 0,
        allow_pictures: editPictures ? 1 : 0,
        allow_member_invites: editMemberInvites ? 1 : 0,
        chat_color: editColor,
        is_public: editIsPublic ? 1 : 0,
      });

      setGroup(updated);
      onGroupUpdated(updated);
      setSettingsFeedback('Guild settings updated successfully!');
    } catch (err: any) {
      setSettingsFeedback(err.message || 'Failed to save settings');
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (file.size > 3 * 1024 * 1024) {
      alert('Photo is too large. Please select an image under 3MB.');
      return;
    }

    const reader = new FileReader();
    reader.onload = (event) => {
      if (typeof event.target?.result === 'string') {
        setEditIcon(event.target.result);
      }
    };
    reader.readAsDataURL(file);
  };

  if (loading || !group) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/55 backdrop-blur-sm">
        <div className="p-8 bg-linen border border-rule/60 rounded-3xl flex items-center gap-3 text-ink">
          <Loader2 className="w-6 h-6 animate-spin text-pine" />
          Loading guild details...
        </div>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/55 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-xl bg-paper border border-rule/70 rounded-3xl shadow-2xl overflow-hidden my-6">
        {/* Header with Group Info Banner */}
        <div className="p-6 border-b border-rule/40 bg-paper flex items-start justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-linen border border-rule/60 flex items-center justify-center text-3xl shrink-0 shadow-inner overflow-hidden">
              {group.icon_url && (group.icon_url.startsWith('http') || group.icon_url.startsWith('data:')) ? (
                <img src={group.icon_url} alt={group.name} className="w-full h-full object-contain" />
              ) : (
                <span>{group.icon_url || '🪙'}</span>
              )}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h3 className="text-lg font-serif font-bold text-ink truncate">{group.name}</h3>
                {!isLeader && <ReportContent kind="group" id={group.id} label="Report group" />}
                {isLeader && (
                  <span className="px-2 py-0.5 rounded-full text-[11px] font-serif font-bold bg-pine/10 text-fir border border-pine/40">
                    Host / Leader
                  </span>
                )}
              </div>
              <p className="text-xs text-secondary mt-1 flex items-center gap-2">
                <span>{members.length} {members.length === 1 ? 'member' : 'members'}</span>
                <span>&bull;</span>
                <span>Host: @{group.leader_username}</span>
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-secondary hover:text-ink hover:bg-wash transition-colors shrink-0 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex border-b border-rule/30 bg-sheet p-1.5 gap-1 overflow-x-auto">
          <button
            onClick={() => setActiveTab('overview')}
            className={`px-3 py-1.5 rounded-xl text-xs font-serif font-bold transition-all shrink-0 cursor-pointer ${
              activeTab === 'overview'
                ? 'bg-pine text-sheet shadow-sm border border-fir/70'
                : 'text-secondary hover:text-ink'
            }`}
          >
            Overview & Rules
          </button>
          <button
            onClick={() => setActiveTab('members')}
            className={`px-3 py-1.5 rounded-xl text-xs font-serif font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
              activeTab === 'members'
                ? 'bg-pine text-sheet shadow-sm border border-fir/70'
                : 'text-secondary hover:text-ink'
            }`}
          >
            Members ({members.length})
          </button>

          {isLeader && (
            <button
              onClick={() => setActiveTab('requests')}
              className={`px-3 py-1.5 rounded-xl text-xs font-serif font-bold transition-all shrink-0 flex items-center gap-1.5 cursor-pointer ${
                activeTab === 'requests'
                  ? 'bg-pine text-sheet shadow-sm border border-fir/70'
                  : 'text-secondary hover:text-ink'
              }`}
            >
              Join Requests
              {requests.length > 0 && (
                <span className="w-4 h-4 rounded-full bg-sheet text-fir text-[11px] font-bold flex items-center justify-center">
                  {requests.length}
                </span>
              )}
            </button>
          )}

          {isLeader && (
            <button
              onClick={() => setActiveTab('settings')}
              className={`px-3 py-1.5 rounded-xl text-xs font-serif font-bold transition-all shrink-0 flex items-center gap-1 cursor-pointer ${
                activeTab === 'settings'
                  ? 'bg-pine text-sheet shadow-sm border border-fir/70'
                  : 'text-secondary hover:text-ink'
              }`}
            >
              <Settings className="w-3.5 h-3.5" />
              Settings
            </button>
          )}
        </div>

        {/* Tab Contents */}
        <div className="p-6 max-h-[60vh] overflow-y-auto">
          {/* TAB 1: OVERVIEW */}
          {activeTab === 'overview' && (
            <div className="space-y-5">
              {group.description && (
                <div>
                  <h4 className="text-xs font-serif font-bold text-secondary uppercase tracking-wider mb-1.5">
                    About this Guild
                  </h4>
                  <p className="text-sm text-ink leading-relaxed bg-sheet border border-rule/40 rounded-2xl p-4">
                    {group.description}
                  </p>
                </div>
              )}

              <div>
                <h4 className="text-xs font-serif font-bold text-secondary uppercase tracking-wider mb-1.5 flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-pine" />
                  Guild Rules & Code of Conduct
                </h4>
                <div className="text-sm text-ink leading-relaxed bg-sheet border border-rule/40 rounded-2xl p-4 whitespace-pre-line">
                  {group.rules || 'No custom rules provided. Standard numismatic courtesy applies.'}
                </div>
              </div>

              {/* Group Settings Summary */}
              <div>
                <h4 className="text-xs font-serif font-bold text-secondary uppercase tracking-wider mb-2">
                  Active Community Policies
                </h4>
                <div className="grid grid-cols-2 gap-2 text-xs">
                  <div className="p-2.5 rounded-xl bg-sheet border border-rule/40 flex items-center justify-between">
                    <span className="text-secondary">Profanity Filter:</span>
                    <span className={`font-serif font-bold ${group.profanity_filter ? 'text-emerald-800' : 'text-secondary'}`}>
                      {group.profanity_filter ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-sheet border border-rule/40 flex items-center justify-between">
                    <span className="text-secondary">Spam Filter:</span>
                    <span className={`font-serif font-bold ${group.spam_filter ? 'text-emerald-800' : 'text-secondary'}`}>
                      {group.spam_filter ? 'Enabled' : 'Disabled'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-sheet border border-rule/40 flex items-center justify-between">
                    <span className="text-secondary">Picture Sharing:</span>
                    <span className={`font-serif font-bold ${group.allow_pictures ? 'text-emerald-800' : 'text-secondary'}`}>
                      {group.allow_pictures ? 'Allowed' : 'Disabled'}
                    </span>
                  </div>
                  <div className="p-2.5 rounded-xl bg-sheet border border-rule/40 flex items-center justify-between">
                    <span className="text-secondary">Member Invites:</span>
                    <span className={`font-serif font-bold ${group.allow_member_invites ? 'text-emerald-800' : 'text-pine'}`}>
                      {group.allow_member_invites ? 'Members Allowed' : 'Host Only'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Leave Group Action (for non-leader members) */}
              {!isLeader && (
                <div className="pt-4 border-t border-rule/30">
                  <button
                    onClick={() => setConfirmLeave(true)}
                    className="w-full py-2.5 px-4 bg-rose-100/40 hover:bg-rose-100/60 text-rose-800 border border-rose-500/40 rounded-xl text-xs font-serif font-bold transition-colors flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <LogOut className="w-4 h-4" />
                    Leave Guild
                  </button>
                </div>
              )}
            </div>
          )}

          {/* TAB 2: MEMBERS */}
          {activeTab === 'members' && (
            <div className="space-y-4">
              {/* Invite Collector Button / Bar */}
              {canInvite && (
                <div className="bg-sheet border border-rule/40 rounded-2xl p-3.5">
                  {!showInviteForm ? (
                    <button
                      onClick={() => setShowInviteForm(true)}
                      className="w-full py-2 px-3 bg-pine/15 hover:bg-wash/25 text-fir border border-pine/40 rounded-xl text-xs font-serif font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
                    >
                      <UserPlus className="w-4 h-4" />
                      Invite a Collector to this Guild
                    </button>
                  ) : (
                    <form onSubmit={handleSendInvite} className="space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-xs font-serif font-bold text-ink">Invite Collector</span>
                        <button
                          type="button"
                          onClick={() => {
                            setShowInviteForm(false);
                            setInviteFeedback(null);
                          }}
                          className="text-secondary hover:text-ink text-xs cursor-pointer"
                        >
                          Cancel
                        </button>
                      </div>
                      <div className="flex gap-2">
                        <input
                          type="text"
                          required
                          value={inviteUsername}
                          onChange={e => setInviteUsername(e.target.value)}
                          placeholder="Enter account username (e.g. MorganMaster)..."
                          className="flex-1 px-3 py-1.5 bg-sheet border border-rule/50 rounded-xl text-xs text-ink placeholder-secondary/50 focus:outline-none focus:border-pine"
                        />
                        <button
                          type="submit"
                          disabled={isSendingInvite || !inviteUsername.trim()}
                          className="px-4 py-1.5 bg-pine hover:bg-fir text-sheet font-bold text-xs rounded-xl border border-fir/70 disabled:opacity-50 flex items-center gap-1 shrink-0 cursor-pointer"
                        >
                          {isSendingInvite ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Send Invite'}
                        </button>
                      </div>
                      {inviteFeedback && (
                        <p className="text-[11px] text-pine font-medium">{inviteFeedback}</p>
                      )}
                    </form>
                  )}
                </div>
              )}

              {/* Members List */}
              <div className="space-y-2">
                {members.map(member => {
                  const isThisLeader = member.role === 'leader' || member.user_id === group.leader_id;
                  const isMe = member.user_id === currentUser.id;

                  return (
                    <div
                      key={member.user_id}
                      className="p-3 rounded-2xl bg-sheet border border-rule/40 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={member.profile_photo || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
                          alt={member.username}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border border-rule/60"
                        />
                        <div className="min-w-0">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-serif font-bold text-ink truncate">
                              @{member.username}
                            </span>
                            {isThisLeader && (
                              <span className="px-2 py-0.5 rounded-full text-[9px] font-serif font-extrabold bg-pine/10 text-fir border border-pine/40">
                                Host
                              </span>
                            )}
                            {isMe && (
                              <span className="text-[10px] text-secondary font-medium">
                                (You)
                              </span>
                            )}
                          </div>
                          <div className="text-[11px] text-secondary">
                            Joined {new Date(member.joined_at).toLocaleDateString()}
                          </div>
                        </div>
                      </div>

                      {/* Leader remove button */}
                      {isLeader && !isThisLeader && (
                        <button
                          onClick={() => setConfirmRemoveMember(member)}
                          className="px-2.5 py-1.5 bg-rose-100/40 hover:bg-rose-100/60 text-rose-800 border border-rose-500/40 rounded-xl text-xs font-semibold transition-colors flex items-center gap-1 shrink-0 cursor-pointer"
                          title="Remove member from group"
                        >
                          <UserMinus className="w-3.5 h-3.5" />
                          Remove
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* TAB 3: JOIN REQUESTS (Leader only) */}
          {activeTab === 'requests' && isLeader && (
            <div className="space-y-3">
              {requests.length === 0 ? (
                <div className="py-14 text-center text-xs text-secondary">
                  <Check className="w-8 h-8 mx-auto text-emerald-800/70 mb-2" />
                  All caught up! No pending join requests for this group.
                </div>
              ) : (
                requests.map(req => {
                  const isThisResponding = respondingRequestId === req.request_id;

                  return (
                    <div
                      key={req.request_id}
                      className="p-4 rounded-2xl bg-sheet border border-rule/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <img
                          src={req.profile_photo || 'https://images.unsplash.com/photo-1535713875002-d1d0cf377fde?w=100'}
                          alt={req.username}
                          referrerPolicy="no-referrer"
                          className="w-10 h-10 rounded-full object-cover border border-rule/60"
                        />
                        <div className="min-w-0">
                          <div className="text-sm font-serif font-bold text-ink">
                            @{req.username}
                          </div>
                          {req.about_me && (
                            <p className="text-xs text-secondary mt-0.5 line-clamp-1">
                              {req.about_me}
                            </p>
                          )}
                          <div className="text-[10px] text-secondary mt-1">
                            Requested on {new Date(req.created_at).toLocaleDateString()}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                        <button
                          onClick={() => handleRespondRequest(req.request_id, 'deny')}
                          disabled={isThisResponding}
                          className="px-3 py-1.5 bg-linen hover:bg-wash text-ink rounded-xl text-xs font-semibold border border-rule/50 disabled:opacity-50 transition-colors flex items-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          Decline
                        </button>
                        <button
                          onClick={() => handleRespondRequest(req.request_id, 'accept')}
                          disabled={isThisResponding}
                          className="px-3.5 py-1.5 bg-pine hover:bg-fir text-sheet font-serif font-bold rounded-xl text-xs border border-fir/70 disabled:opacity-50 flex items-center gap-1 cursor-pointer"
                        >
                          {isThisResponding ? (
                            <Loader2 className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <>
                              <Check className="w-3.5 h-3.5" />
                              Accept
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          )}

          {/* TAB 4: SETTINGS (Leader only) */}
          {activeTab === 'settings' && isLeader && (
            <form onSubmit={handleSaveSettings} className="space-y-4">
              {settingsFeedback && (
                <div className="p-3 bg-pine/10 border border-pine/30 rounded-xl text-xs text-pine font-medium">
                  {settingsFeedback}
                </div>
              )}

              <div>
                <label className="block text-xs font-serif font-semibold text-ink mb-1">
                  Guild Name
                </label>
                <input
                  type="text"
                  required
                  value={editName}
                  onChange={e => setEditName(e.target.value)}
                  maxLength={50}
                  className="w-full px-3.5 py-2 bg-sheet border border-rule/50 rounded-xl text-xs text-ink placeholder-secondary/50 focus:outline-none focus:border-pine"
                />
              </div>

              {/* Group Photo & Icon Settings */}
              <div className="p-3 bg-sheet border border-rule/40 rounded-2xl space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <label className="block text-xs font-serif font-bold text-ink">
                      Guild Photo / Icon
                    </label>
                    <p className="text-[11px] text-secondary">
                      Choose an icon or upload a custom guild image
                    </p>
                  </div>
                  {/* Photo Preview */}
                  <div className="size-20 rounded-2xl bg-linen border border-rule/60 flex items-center justify-center overflow-hidden shrink-0 shadow-md p-1">
                    {editIcon.startsWith('http') || editIcon.startsWith('data:') ? (
                      <img
                        src={editIcon}
                        alt="Group Photo Preview"
                        className="w-full h-full object-contain"
                        onError={() => setEditIcon('🪙')}
                      />
                    ) : (
                      <span className="text-2xl">{editIcon || '🪙'}</span>
                    )}
                  </div>
                </div>

                {/* Upload or Image URL controls */}
                <div className="flex items-center gap-2">
                  <input
                    type="file"
                    ref={fileInputRef}
                    onChange={handlePhotoUpload}
                    accept="image/*"
                    className="hidden"
                  />
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="px-3 py-1.5 bg-linen hover:bg-wash border border-rule/60 text-ink text-xs font-serif font-semibold rounded-xl flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-pine" />
                    Upload Photo
                  </button>
                  <div className="flex-1 min-w-0">
                    <input
                      type="text"
                      value={editIcon.startsWith('data:') ? '' : editIcon}
                      onChange={e => setEditIcon(e.target.value)}
                      placeholder="Or paste image URL / emoji..."
                      className="w-full px-3 py-1.5 bg-sheet border border-rule/50 rounded-xl text-xs text-ink placeholder-secondary/50 focus:outline-none focus:border-pine"
                    />
                  </div>
                </div>

                {/* Quick Emoji Presets */}
                <div>
                  <div className="text-[10px] font-serif font-bold text-secondary uppercase tracking-wider mb-1.5">
                    Quick Preset Badges
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {PHOTO_EMOJI_PRESETS.map(emoji => (
                      <button
                        key={emoji}
                        type="button"
                        onClick={() => setEditIcon(emoji)}
                        className={`w-8 h-8 rounded-xl flex items-center justify-center text-base border transition-all cursor-pointer ${
                          editIcon === emoji
                            ? 'bg-pine/30 border-pine text-fir scale-105'
                            : 'bg-paper border-rule/40 hover:border-rule text-ink'
                        }`}
                      >
                        {emoji}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Group Privacy (Public vs Private) */}
              <div className="p-3 bg-sheet border border-rule/40 rounded-2xl space-y-2">
                <div>
                  <label className="block text-xs font-serif font-bold text-ink">
                    Guild Privacy
                  </label>
                  <p className="text-[11px] text-secondary">
                    Control who can discover and join your guild
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {/* Public Option */}
                  <div
                    onClick={() => setEditIsPublic(true)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      editIsPublic
                        ? 'bg-linen border-pine text-fir shadow-sm ring-1 ring-pine/30'
                        : 'bg-sheet border-rule/40 text-secondary hover:border-rule'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-ink">
                      <Globe className={`w-3.5 h-3.5 ${editIsPublic ? 'text-pine' : 'text-secondary'}`} />
                      <span>Public Guild</span>
                      {editIsPublic && <span className="ml-auto text-[11px] text-pine font-bold">Active</span>}
                    </div>
                    <p className="text-[11px] text-secondary mt-1 leading-relaxed">
                      Shows on the list of available groups when members click Join Group. Anyone can join directly.
                    </p>
                  </div>

                  {/* Private Option */}
                  <div
                    onClick={() => setEditIsPublic(false)}
                    className={`p-3 rounded-xl border cursor-pointer transition-all ${
                      !editIsPublic
                        ? 'bg-linen border-pine text-fir shadow-sm ring-1 ring-pine/30'
                        : 'bg-sheet border-rule/40 text-secondary hover:border-rule'
                    }`}
                  >
                    <div className="flex items-center gap-2 font-bold text-xs text-ink">
                      <Lock className={`w-3.5 h-3.5 ${!editIsPublic ? 'text-pine' : 'text-secondary'}`} />
                      <span>Private Guild</span>
                      {!editIsPublic && <span className="ml-auto text-[11px] text-pine font-bold">Active</span>}
                    </div>
                    <p className="text-[11px] text-secondary mt-1 leading-relaxed">
                      Hidden from public list. Requires an invite from a member or a join request the leader must accept.
                    </p>
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-xs font-serif font-semibold text-ink mb-1">
                  Description
                </label>
                <textarea
                  rows={2}
                  value={editDesc}
                  onChange={e => setEditDesc(e.target.value)}
                  maxLength={200}
                  className="w-full px-3.5 py-2 bg-sheet border border-rule/50 rounded-xl text-xs text-ink placeholder-secondary/50 focus:outline-none focus:border-pine resize-none"
                />
              </div>

              <div>
                <label className="block text-xs font-serif font-semibold text-ink mb-1">
                  Guild Rules
                </label>
                <textarea
                  rows={3}
                  value={editRules}
                  onChange={e => setEditRules(e.target.value)}
                  maxLength={500}
                  className="w-full px-3.5 py-2 bg-sheet border border-rule/50 rounded-xl text-xs text-ink placeholder-secondary/50 focus:outline-none focus:border-pine resize-none"
                />
              </div>

              {/* Toggles */}
              <div className="pt-2 border-t border-rule/30 space-y-2">
                <label className="flex items-center justify-between p-2 rounded-xl bg-sheet border border-rule/40 cursor-pointer">
                  <span className="text-xs font-serif text-ink">Profanity Filter</span>
                  <input
                    type="checkbox"
                    checked={editProfanity}
                    onChange={e => setEditProfanity(e.target.checked)}
                    className="w-4 h-4 text-pine focus:ring-pine bg-linen border-rule"
                  />
                </label>
                <label className="flex items-center justify-between p-2 rounded-xl bg-sheet border border-rule/40 cursor-pointer">
                  <span className="text-xs font-serif text-ink">Spam Filter</span>
                  <input
                    type="checkbox"
                    checked={editSpam}
                    onChange={e => setEditSpam(e.target.checked)}
                    className="w-4 h-4 text-pine focus:ring-pine bg-linen border-rule"
                  />
                </label>
                <label className="flex items-center justify-between p-2 rounded-xl bg-sheet border border-rule/40 cursor-pointer">
                  <span className="text-xs font-serif text-ink">Allow Pictures / Photos</span>
                  <input
                    type="checkbox"
                    checked={editPictures}
                    onChange={e => setEditPictures(e.target.checked)}
                    className="w-4 h-4 text-pine focus:ring-pine bg-linen border-rule"
                  />
                </label>
                <label className="flex items-center justify-between p-2 rounded-xl bg-sheet border border-rule/40 cursor-pointer">
                  <span className="text-xs font-serif text-ink">Allow Member Invites</span>
                  <input
                    type="checkbox"
                    checked={editMemberInvites}
                    onChange={e => setEditMemberInvites(e.target.checked)}
                    className="w-4 h-4 text-pine focus:ring-pine bg-linen border-rule"
                  />
                </label>
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="submit"
                  disabled={isSavingSettings}
                  className="px-4 py-2 bg-pine hover:bg-fir text-sheet font-bold text-xs rounded-xl shadow-md border border-fir/70 disabled:opacity-50 flex items-center gap-1.5 transition-all cursor-pointer"
                >
                  {isSavingSettings ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                  Save Settings
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-rule/30 bg-sheet flex justify-end">
          <button
            onClick={onClose}
            className="px-4 py-2 bg-linen hover:bg-wash text-ink text-xs font-serif font-bold rounded-xl border border-rule/50 transition-colors cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>

      {/* Confirmation Modal: Remove Member */}
      {confirmRemoveMember && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-scrim/55 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-linen border border-rose-400/60 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-800 flex items-center justify-center mx-auto border border-rose-500/30">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h4 className="text-base font-serif font-bold text-ink">Remove Member?</h4>
              <p className="text-xs text-secondary mt-1">
                Are you sure you want to remove <span className="font-semibold text-ink">@{confirmRemoveMember.username}</span> from <span className="font-semibold text-pine">{group.name}</span>?
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmRemoveMember(null)}
                disabled={isRemoving}
                className="flex-1 py-2.5 bg-paper hover:bg-wash text-ink text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleRemoveMember}
                disabled={isRemoving}
                className="flex-1 py-2.5 bg-rose-700 hover:bg-rose-600 text-white text-xs font-serif font-bold rounded-xl shadow-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isRemoving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Yes, Remove'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal: Leave Group */}
      {confirmLeave && (
        <div className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-scrim/55 backdrop-blur-sm">
          <div className="w-full max-w-sm bg-linen border border-rose-400/60 rounded-3xl p-6 shadow-2xl space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-rose-500/20 text-rose-800 flex items-center justify-center mx-auto border border-rose-500/30">
              <LogOut className="w-6 h-6" />
            </div>
            <div className="text-center">
              <h4 className="text-base font-serif font-bold text-ink">Leave Guild?</h4>
              <p className="text-xs text-secondary mt-1">
                Are you sure you want to leave <span className="font-semibold text-pine">{group.name}</span>? You will need to request to join again.
              </p>
            </div>
            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setConfirmLeave(false)}
                disabled={isLeaving}
                className="flex-1 py-2.5 bg-paper hover:bg-wash text-ink text-xs font-semibold rounded-xl transition-colors cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleLeaveGroup}
                disabled={isLeaving}
                className="flex-1 py-2.5 bg-rose-700 hover:bg-rose-600 text-white text-xs font-serif font-bold rounded-xl shadow-md transition-colors flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {isLeaving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : 'Leave Guild'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
