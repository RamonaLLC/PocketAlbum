import { BlockCollector } from '../CommunitySafety';
import React, { useState } from 'react';
import { ChatMessage, User } from '../../types.ts';
import { X, ZoomIn, Flag, Shield, Loader2 } from 'lucide-react';
import { reportChatUser } from '../../utils/api.ts';

interface ChatMessageItemProps {
  message: ChatMessage;
  currentUser: User;
  onViewUserProfile?: (userId: string) => void;
  onTagUser?: (username: string) => void;
}

export const ChatMessageItem: React.FC<ChatMessageItemProps> = ({
  message,
  currentUser,
  onViewUserProfile,
  onTagUser,
}) => {
  const [showFullPhoto, setShowFullPhoto] = useState(false);
  const [showReportModal, setShowReportModal] = useState(false);
  const [reportReason, setReportReason] = useState('Inappropriate or offensive language');
  const [customDetails, setCustomDetails] = useState('');
  const [isSubmittingReport, setIsSubmittingReport] = useState(false);
  const [reportFeedback, setReportFeedback] = useState<string | null>(null);

  const isMine = message.sender_id === currentUser.id;
  const formattedTime = new Date(message.created_at).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmittingReport(true);
    setReportFeedback(null);

    const fullReason = customDetails.trim()
      ? `${reportReason}: ${customDetails.trim()}`
      : reportReason;

    try {
      const res = await reportChatUser({
        reporter_id: currentUser.id,
        reported_id: message.sender_id,
        message_id: message.id,
        reason: fullReason,
        channel: message.channel_id,
      });

      setReportFeedback(res.message_hidden
        ? 'This message is hidden pending moderator review.'
        : `Report sent to moderators. ${res.distinct_reports}/5 independent reports.`);

      setTimeout(() => {
        setShowReportModal(false);
        setReportFeedback(null);
        setCustomDetails('');
      }, 2400);
    } catch (err: any) {
      setReportFeedback(err.message || 'Failed to submit report');
    } finally {
      setIsSubmittingReport(false);
    }
  };

  // Render text with interactive and highlighted @mentions
  const renderFormattedContent = (content: string) => {
    if (!content) return null;

    // Split on mentions
    const parts = content.split(/(@[\p{L}\p{M}\p{N}_'’\-]+)/gu);

    return parts.map((part, idx) => {
      if (part.startsWith('@')) {
        const username = part.slice(1);
        const isMe = username.toLowerCase() === currentUser.username.toLowerCase();

        return (
          <button
            key={idx}
            onClick={() => onTagUser && onTagUser(username)}
            className={`inline-block font-bold cursor-pointer transition-all ${
              isMe
                ? 'bg-pine/10 text-fir px-1.5 py-0.5 rounded-md border border-pine/50 shadow-sm'
                : 'text-pine hover:text-fir underline decoration-pine/40'
            }`}
            title={isMe ? 'You were mentioned!' : `Click to mention @${username}`}
          >
            {part}
          </button>
        );
      }
      return <React.Fragment key={idx}>{part}</React.Fragment>;
    });
  };

  return (
    <>
      <div className={isMine ? 'chat-line mine' : 'chat-line'}>
        {!isMine && (
          <button className="chat-avatar" onClick={() => onViewUserProfile?.(message.sender_id)}
            aria-label={'View ' + message.sender_username + '’s collection'}>
            {message.sender_username[0]}
            {message.sender_photo && <img src={message.sender_photo} alt="" referrerPolicy="no-referrer"
              onError={e => e.currentTarget.hidden = true} />}
          </button>
        )}
        <div className="min-w-0">
          <div className="chat-meta">
            <button onClick={() => onViewUserProfile?.(message.sender_id)}>
              {isMine ? 'You' : '@' + message.sender_username}
            </button>
            <time dateTime={message.created_at}>{formattedTime}</time>
            {!isMine && <button onClick={() => setShowReportModal(true)} aria-label="Report message or picture" title="Report message or picture">
              <Flag size={13} />
            </button>}
          </div>
          {!isMine&&<BlockCollector id={message.sender_id} username={message.sender_username} />}
          <div className="chat-bubble">
            {message.content && (
              <div className="leading-relaxed">{renderFormattedContent(message.content)}</div>
            )}

            {/* Photo Attachment if present */}
            {message.image_url && (
              <div className="mt-2.5">
                <button
                  type="button"
                  onClick={() => setShowFullPhoto(true)}
                  className="relative group/img block rounded-xl overflow-hidden border border-rule/60 max-w-full sm:max-w-xs focus:outline-none cursor-pointer"
                >
                  <img
                    src={message.image_url}
                    alt="Chat upload"
                    referrerPolicy="no-referrer"
                    className="w-full max-h-56 object-cover group-hover/img:scale-102 transition-transform duration-200"
                  />
                  <div className="absolute inset-0 bg-black/50 opacity-0 group-hover/img:opacity-100 flex items-center justify-center gap-1 text-white text-xs font-semibold transition-opacity">
                    <ZoomIn className="w-4 h-4 text-pine" /> View Full Image
                  </div>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Full Photo Modal */}
      {showFullPhoto && message.image_url && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-scrim/55 backdrop-blur-sm"
          onClick={() => setShowFullPhoto(false)}
        >
          <div
            className="relative max-w-3xl max-h-[85vh] bg-sheet rounded-3xl border border-rule/60 overflow-hidden shadow-2xl"
            onClick={e => e.stopPropagation()}
          >
            <div className="absolute top-3 right-3 z-10">
              <button
                onClick={() => setShowFullPhoto(false)}
                className="p-2 rounded-full bg-black/70 hover:bg-black text-sheet transition-colors cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <img
              src={message.image_url}
              alt="Full size preview"
              referrerPolicy="no-referrer"
              className="w-auto h-auto max-h-[80vh] max-w-full object-contain mx-auto"
            />
            <div className="p-3 bg-paper border-t border-rule/40 flex items-center justify-between text-xs text-secondary">
              <span>Shared by @{message.sender_username}</span>
              {!isMine && <button type="button" className="inline-flex items-center gap-1 text-rose-800"
                onClick={() => { setShowFullPhoto(false); setShowReportModal(true); }}>
                <Flag size={13} /> Report picture
              </button>}
              <span>{new Date(message.created_at).toLocaleString()}</span>
            </div>
          </div>
        </div>
      )}

      {/* Report User Modal */}
      {showReportModal && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center p-4 bg-scrim/55 backdrop-blur-sm"
          onClick={() => setShowReportModal(false)}
        >
          <div
            className="relative w-full max-w-md bg-paper border border-rule/70 rounded-3xl shadow-2xl overflow-hidden"
            onClick={e => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-4 border-b border-rule/40 bg-paper">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-rose-500/20 text-rose-800 flex items-center justify-center border border-rose-500/30">
                  <Flag className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-serif font-bold text-ink">
                    Report message or picture
                  </h3>
                  <p className="text-[11px] text-secondary">Community Safety & Moderation</p>
                </div>
              </div>
              <button
                onClick={() => setShowReportModal(false)}
                className="p-1 rounded-lg text-secondary hover:text-ink hover:bg-wash cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleReportSubmit} className="p-5 space-y-3.5">
              {reportFeedback && (
                <div className="p-3 bg-rose-500/10 border border-rose-500/30 rounded-xl text-xs text-rose-800 leading-relaxed">
                  {reportFeedback}
                </div>
              )}

              <div className="p-3 bg-sheet rounded-xl border border-rule/40 text-[11px] text-secondary leading-relaxed space-y-1">
                <div className="font-serif font-semibold text-pine flex items-center gap-1.5 text-xs">
                  <Shield className="w-3.5 h-3.5" /> Message review
                </div>
                <p>
                  Five different accounts reporting this message will hide it until a moderator reviews it. Your report goes to the moderators.
                </p>
              </div>

              <div>
                <label className="block text-xs font-serif font-semibold text-ink mb-1.5">
                  Select Violation Category
                </label>
                <select
                  value={reportReason}
                  onChange={e => setReportReason(e.target.value)}
                  className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-xs text-ink focus:outline-none focus:border-pine"
                >
                  <option value="Child safety concern">Child safety concern</option>
                  <option value="Inappropriate or offensive language">Inappropriate or offensive language</option>
                  <option value="Spam or rapid message flooding">Spam or rapid message flooding</option>
                  <option value="Harassment, hostility, or bullying">Harassment, hostility, or bullying</option>
                  <option value="Scam, fraud, or fake coin listing">Scam, fraud, or fake coin listing</option>
                  <option value="Inappropriate picture or media">Inappropriate picture or media</option>
                  <option value="Other community violation">Other community violation</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-serif font-semibold text-ink mb-1">
                  Additional Details (Optional)
                </label>
                <textarea
                  value={customDetails}
                  onChange={e => setCustomDetails(e.target.value)}
                  rows={2}
                  maxLength={300}
                  placeholder="Provide context for moderators..."
                  className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-xs text-ink placeholder-secondary/50 focus:outline-none focus:border-pine resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-rule/40">
                <button
                  type="button"
                  onClick={() => setShowReportModal(false)}
                  className="px-3 py-1.5 text-xs font-semibold text-secondary hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmittingReport}
                  className="px-4 py-2 bg-rose-700 hover:bg-rose-600 text-white text-xs font-serif font-bold rounded-xl shadow disabled:opacity-50 flex items-center gap-1.5 transition-colors cursor-pointer"
                >
                  {isSubmittingReport ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      Submitting...
                    </>
                  ) : (
                    <>
                      <Flag className="w-3.5 h-3.5" />
                      Submit Report
                    </>
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
};
