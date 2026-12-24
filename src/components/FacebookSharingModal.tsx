import React, { useState } from 'react';
import { Share2, X, Check, Globe, Sparkles, ShieldCheck } from 'lucide-react';
import { CollectionItem } from '../types.ts';
import { confirmFacebookCoinPost } from '../utils/api.ts';

interface FacebookSharingModalProps {
  isOpen: boolean;
  coin: CollectionItem | null;
  ownerId: string;
  onClose: () => void;
  onShared?: () => void;
}

export const FacebookSharingModal: React.FC<FacebookSharingModalProps> = ({
  isOpen,
  coin,
  ownerId,
  onClose,
  onShared
}) => {
  const [isPosting, setIsPosting] = useState(false);
  const [success, setSuccess] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen || !coin) return null;

  const coinTitle = `${coin.year || ''} ${coin.mint ? coin.mint + ' ' : ''}${coin.series_name || coin.issue_name || 'Specimen'}`.trim();
  const gradeLabel = coin.condition_type === 'graded'
    ? `${coin.tpg ? coin.tpg + ' ' : ''}${coin.grade || 'Graded'}`
    : 'Raw / Ungraded Specimen';

  const handlePost = async () => {
    setIsPosting(true);
    setError(null);
    try {
      const res = await confirmFacebookCoinPost(coin.id, ownerId);
      if (res.success) {
        setSuccess(true);
        onShared?.();
        setTimeout(() => {
          setSuccess(false);
          onClose();
        }, 1200);
      } else {
        setError(res.message || 'Failed to submit post to Facebook');
      }
    } catch (err: any) {
      setError(err.message || 'Error submitting to Facebook');
    } finally {
      setIsPosting(false);
    }
  };

  return (
    <div
      id="facebook-sharing-modal-backdrop"
      className="fixed inset-0 z-50 bg-scrim/55 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
    >
      <div
        id="facebook-sharing-modal"
        className="bg-paper border border-rule rounded-2xl w-full max-w-md shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)]"
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-20 px-4 py-3.5 bg-linen border-b border-rule/70 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <div className="p-1.5 rounded-lg bg-blue-100/40 border border-blue-500/40 text-blue-800">
              <Share2 className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-sm font-serif font-bold text-ink">
                PocketAlbum Facebook Sharing
              </h3>
              <p className="text-[10px] text-secondary">First coin welcome</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-secondary hover:text-ink hover:bg-wash transition-colors"
            title="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Modal Body */}
        <div className="p-5 overflow-y-auto space-y-4">
          <div className="text-center space-y-1.5">
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-100/60 border border-emerald-400 text-emerald-800">
              <Check className="w-3 h-3" /> Coin Safely Saved to Your Collection
            </span>
            <h4 className="text-base font-serif font-bold text-ink pt-1">
              Share a welcome on the connected Facebook Page?
            </h4>
            <p className="text-xs text-ink/80">
              Celebrate your first coin with the PocketAlbum community.
            </p>
          </div>

          {/* Coin Preview Card */}
          <div className="p-3 bg-sheet border border-rule/40 rounded-xl flex items-center gap-3">
            {coin.main_photo ? (
              <img
                src={coin.main_photo}
                alt={coinTitle}
                referrerPolicy="no-referrer"
                className="w-14 h-14 rounded-lg object-cover border border-pine/40 shrink-0 shadow-sm"
              />
            ) : (
              <div className="w-14 h-14 rounded-lg bg-linen border border-rule flex items-center justify-center shrink-0">
                <Globe className="w-6 h-6 text-secondary" />
              </div>
            )}
            <div className="min-w-0 flex-1">
              <div className="text-xs font-serif font-bold text-ink truncate">
                {coinTitle}
              </div>
              <div className="text-[11px] text-pine font-semibold truncate">
                {gradeLabel}
              </div>
              <div className="text-[10px] text-secondary truncate">
                Album: {coin.series_name || 'My Collection'}
              </div>
            </div>
          </div>

          {/* Privacy Note */}
          <div className="p-2.5 bg-blue-100/20 border border-blue-400/40 rounded-xl flex items-start gap-2 text-[11px] text-blue-800/90">
            <ShieldCheck className="w-4 h-4 text-blue-800 shrink-0 mt-0.5" />
            <span>
              The welcome shares your public username and the fact that you added your first coin. Your photos and notes stay in PocketAlbum.
            </span>
          </div>

          {error && (
            <div className="p-2.5 bg-red-100/50 border border-red-400 rounded-xl text-xs text-red-800">
              {error}
            </div>
          )}

          {success && (
            <div className="p-2.5 bg-emerald-100/60 border border-emerald-400 rounded-xl text-xs text-emerald-800 flex items-center justify-center gap-1.5 font-bold">
              <Sparkles className="w-4 h-4 text-pine" /> Welcome queued for Facebook.
            </div>
          )}
        </div>

        {/* Action Buttons */}
        <div className="p-4 bg-paper border-t border-rule/60 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isPosting}
            className="px-4 py-2 text-xs font-bold text-ink hover:text-fir bg-sheet hover:bg-wash border border-rule rounded-xl transition-all"
          >
            NOT NOW
          </button>
          <button
            type="button"
            onClick={handlePost}
            disabled={isPosting || success}
            className="px-4 py-2 text-xs font-bold bg-gradient-to-r from-blue-700 to-blue-800 hover:from-blue-900 hover:to-blue-700 text-white rounded-xl flex items-center gap-1.5 shadow-md shadow-blue-900/30 transition-all disabled:opacity-50"
          >
            <Share2 className="w-3.5 h-3.5" />
            {isPosting ? 'POSTING...' : 'POST TO FACEBOOK'}
          </button>
        </div>
      </div>
    </div>
  );
};
