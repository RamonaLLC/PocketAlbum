import React, { useEffect, useState } from 'react';
import { Shield, X, RefreshCw } from 'lucide-react';
import { User } from '../../types';
import { fetchChatMessageReviews, resolveChatMessageReview, type ChatMessageReview } from '../../utils/api';

export function ChatModerationModal({ currentUser, onClose }: { currentUser: User; onClose: () => void }) {
  const [reports, setReports] = useState<ChatMessageReview[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [processing, setProcessing] = useState<string | null>(null);
  async function load() {
    setLoading(true);
    setError('');
    try { setReports(await fetchChatMessageReviews(currentUser.id)); }
    catch (err: any) { setError(err.message); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, [currentUser.id]);
  async function resolve(id: string, decision: 'approve' | 'remove') {
    setProcessing(id);
    setError('');
    try { await resolveChatMessageReview(id, currentUser.id, decision); await load(); }
    catch (err: any) { setError(err.message); }
    finally { setProcessing(null); }
  }
  return (
    <div className="fixed inset-0 z-50 bg-scrim/55 backdrop-blur-sm flex items-center justify-center p-4">
      <section role="dialog" aria-modal="true" aria-label="Chat moderation"
        className="w-full max-w-xl max-h-[90dvh] flex flex-col bg-paper border border-rule/60 rounded-3xl shadow-2xl overflow-hidden">
        <header className="flex items-center gap-2 p-4 border-b border-rule/40 shrink-0">
          <Shield className="text-pine" size={20} />
          <h2 className="font-serif font-bold flex-1">Chat message review</h2>
          <button aria-label="Refresh reports" onClick={load} className="p-2"><RefreshCw size={17} /></button>
          <button aria-label="Close moderation" onClick={onClose} className="p-2"><X size={19} /></button>
        </header>
        <div className="overflow-y-auto p-4 space-y-3">
          <p className="text-sm text-secondary">Five independent reports hide a message or picture until a moderator decides.</p>
          {error && <p role="alert" className="text-sm text-rose-800">{error}</p>}
          {loading ? <p>Loading reports…</p> : reports.length === 0 ? <p>No messages awaiting review.</p> : reports.map(item => (
            <article key={item.id} className="rounded-2xl border border-rule/60 bg-sheet p-3 space-y-2">
              <p className="font-semibold">@{item.sender_username} · {item.report_count} distinct {item.report_count === 1 ? 'report' : 'reports'}</p>
              <p className="text-xs text-secondary">{item.state === 'hidden' ? 'Hidden pending review' : 'Visible pending review'} · {item.channel_id}</p>
              {item.content && <p className="whitespace-pre-wrap break-words text-sm">{item.content}</p>}
              {item.image_url && <img src={item.image_url} alt="Reported attachment" referrerPolicy="no-referrer"
                className="max-h-48 max-w-full object-contain rounded-lg" />}
              <ul className="text-xs text-secondary space-y-1">{item.reports.map((r, i) => (
                <li key={i}>@{r.reporter_username} · {r.reason}</li>
              ))}</ul>
              <div className="flex flex-wrap gap-2">
                <button disabled={processing === item.id} onClick={() => resolve(item.id, 'approve')}
                  className="px-3 py-2 rounded-xl bg-linen border border-rule/60 text-sm">Approve message</button>
                <button disabled={processing === item.id} onClick={() => resolve(item.id, 'remove')}
                  className="px-3 py-2 rounded-xl bg-rose-700 text-white text-sm">Remove message</button>
              </div>
            </article>
          ))}
        </div>
      </section>
    </div>
  );
}
