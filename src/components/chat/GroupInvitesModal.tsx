import React, { useState, useEffect } from 'react';
import { X, Mail, Check, Ban, Clock, Loader2 } from 'lucide-react';
import { fetchGroupInvitations, respondToInvitation } from '../../utils/api.ts';
import { GroupInvitation, User } from '../../types.ts';

interface GroupInvitesModalProps {
  currentUser: User;
  onClose: () => void;
  onInviteAccepted: (groupId: string) => void;
}

export const GroupInvitesModal: React.FC<GroupInvitesModalProps> = ({
  currentUser,
  onClose,
  onInviteAccepted,
}) => {
  const [activeTab, setActiveTab] = useState<'received' | 'sent'>('received');
  const [receivedInvites, setReceivedInvites] = useState<GroupInvitation[]>([]);
  const [sentInvites, setSentInvites] = useState<GroupInvitation[]>([]);
  const [loading, setLoading] = useState(true);
  const [respondingId, setRespondingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);

  const loadData = async () => {
    setLoading(true);
    try {
      const data = await fetchGroupInvitations(currentUser.id);
      setReceivedInvites(data.received || []);
      setSentInvites(data.sent || []);
    } catch (err) {
      console.error('Failed to load group invites:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleRespond = async (inviteId: string, action: 'accept' | 'deny', groupId: string) => {
    if (respondingId) return;
    setRespondingId(inviteId);
    setFeedback(null);

    try {
      await respondToInvitation(inviteId, currentUser.id, action);
      setReceivedInvites(prev => prev.filter(inv => inv.invitation_id !== inviteId));

      if (action === 'accept') {
        onInviteAccepted(groupId);
        onClose();
      } else {
        setFeedback('Invitation declined.');
      }
    } catch (err: any) {
      setFeedback(err.message || 'Failed to update invitation.');
    } finally {
      setRespondingId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-scrim/55 backdrop-blur-sm overflow-y-auto">
      <div className="relative w-full max-w-lg bg-paper border border-rule/70 rounded-3xl shadow-2xl overflow-hidden my-6">
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-rule/40 bg-paper">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-pine/10 text-pine flex items-center justify-center border border-pine/40">
              <Mail className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-serif font-bold text-ink">Guild Invitations</h3>
              <p className="text-xs text-secondary">Review invitations received and sent to collectors</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-secondary hover:text-ink hover:bg-wash transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Buttons */}
        <div className="flex border-b border-rule/30 bg-sheet p-1.5 gap-1.5">
          <button
            onClick={() => setActiveTab('received')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-serif font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'received'
                ? 'bg-pine text-sheet shadow-sm border border-fir/70'
                : 'text-secondary hover:text-ink'
            }`}
          >
            Received Invitations
            {receivedInvites.length > 0 && (
              <span className="w-5 h-5 rounded-full bg-sheet text-fir text-[11px] font-extrabold flex items-center justify-center">
                {receivedInvites.length}
              </span>
            )}
          </button>
          <button
            onClick={() => setActiveTab('sent')}
            className={`flex-1 py-2 px-3 rounded-xl text-xs font-serif font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              activeTab === 'sent'
                ? 'bg-pine text-sheet shadow-sm border border-fir/70'
                : 'text-secondary hover:text-ink'
            }`}
          >
            Sent Invitations
            {sentInvites.length > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-linen text-ink text-[11px] font-semibold border border-rule/40">
                {sentInvites.length}
              </span>
            )}
          </button>
        </div>

        {/* Feedback message */}
        {feedback && (
          <div className="p-3 mx-4 mt-3 bg-pine/10 border border-pine/30 rounded-xl text-xs text-pine font-medium">
            {feedback}
          </div>
        )}

        {/* Content Feed */}
        <div className="p-4 max-h-[60vh] overflow-y-auto space-y-3">
          {loading ? (
            <div className="py-16 text-center text-xs text-secondary flex flex-col items-center gap-2">
              <Loader2 className="w-6 h-6 animate-spin text-pine" />
              Loading invitations...
            </div>
          ) : activeTab === 'received' ? (
            receivedInvites.length === 0 ? (
              <div className="py-16 text-center text-xs text-secondary">
                <Mail className="w-8 h-8 mx-auto text-secondary mb-2 opacity-50" />
                No pending group invitations.
              </div>
            ) : (
              receivedInvites.map(inv => {
                const isThisResponding = respondingId === inv.invitation_id;

                return (
                  <div
                    key={inv.invitation_id}
                    className="p-4 rounded-2xl bg-sheet border border-rule/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-start gap-3 min-w-0">
                      <div className="w-11 h-11 rounded-2xl bg-linen flex items-center justify-center text-2xl shrink-0 border border-rule/60">
                        {inv.group_icon || '🪙'}
                      </div>
                      <div className="min-w-0">
                        <div className="text-sm font-serif font-bold text-ink truncate">
                          {inv.group_name}
                        </div>
                        <div className="text-xs text-secondary mt-0.5 flex items-center gap-1.5 flex-wrap">
                          <span>Invited by</span>
                          <span className="font-semibold text-ink">@{inv.inviter_username}</span>
                          <span className="text-secondary">&bull;</span>
                          <span className="text-[11px] text-secondary">
                            {new Date(inv.created_at).toLocaleDateString()}
                          </span>
                        </div>
                        {inv.group_description && (
                          <div className="text-[11px] text-secondary mt-1 line-clamp-1">
                            {inv.group_description}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="flex items-center gap-2 self-end sm:self-center shrink-0">
                      <button
                        onClick={() => handleRespond(inv.invitation_id, 'deny', inv.group_id)}
                        disabled={isThisResponding}
                        className="px-3 py-1.5 bg-linen hover:bg-wash text-ink border border-rule/50 rounded-xl text-xs font-semibold disabled:opacity-50 transition-colors flex items-center gap-1 cursor-pointer"
                      >
                        <Ban className="w-3.5 h-3.5" />
                        Decline
                      </button>
                      <button
                        onClick={() => handleRespond(inv.invitation_id, 'accept', inv.group_id)}
                        disabled={isThisResponding}
                        className="px-3.5 py-1.5 bg-pine hover:bg-fir text-sheet rounded-xl text-xs font-serif font-bold shadow-md border border-fir/70 disabled:opacity-50 flex items-center gap-1.5 transition-all cursor-pointer"
                      >
                        {isThisResponding ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <>
                            <Check className="w-3.5 h-3.5" />
                            Accept & Join
                          </>
                        )}
                      </button>
                    </div>
                  </div>
                );
              })
            )
          ) : sentInvites.length === 0 ? (
            <div className="py-16 text-center text-xs text-secondary">
              <Mail className="w-8 h-8 mx-auto text-secondary mb-2 opacity-50" />
              You haven't sent any group invitations yet.
            </div>
          ) : (
            sentInvites.map(inv => (
              <div
                key={inv.invitation_id}
                className="p-3.5 rounded-2xl bg-sheet border border-rule/40 flex items-center justify-between gap-3"
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="w-9 h-9 rounded-xl bg-linen flex items-center justify-center text-xl shrink-0 border border-rule/60">
                    {inv.group_icon || '🪙'}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-serif font-bold text-ink truncate">
                      To @{inv.invited_username} &bull; {inv.group_name}
                    </div>
                    <div className="text-[11px] text-secondary">
                      Sent {new Date(inv.created_at).toLocaleDateString()}
                    </div>
                  </div>
                </div>

                {/* Status Badge */}
                <span
                  className={`px-2.5 py-1 rounded-full text-[11px] font-bold capitalize flex items-center gap-1 shrink-0 ${
                    inv.status === 'accepted'
                      ? 'bg-emerald-100/40 text-emerald-800 border border-emerald-500/30'
                      : inv.status === 'denied'
                      ? 'bg-rose-100/40 text-rose-800 border border-rose-500/30'
                      : 'bg-linen text-pine border border-rule/40'
                  }`}
                >
                  {inv.status === 'pending' && <Clock className="w-2.5 h-2.5" />}
                  {inv.status}
                </span>
              </div>
            ))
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
    </div>
  );
};
