import { PagePublishing } from './PagePublishing.tsx';
import React, { useState, useEffect } from 'react';
import {
  Facebook,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  FileText,
  Clock,
  Trash2,
  ShieldCheck,
  Eye,
  X,
} from 'lucide-react';
import {
  FacebookConnectionInfo,
  FacebookAutomationConfig,
  FacebookQueueRecord,
  FacebookQueueResponse
} from '../../types.ts';
import {
  fetchFacebookConnection,
  fetchFacebookSettings,
  saveFacebookSettings,
  fetchFacebookQueue,
  retryFacebookPost,
  cancelFacebookPost,
  deleteFacebookPost,
  processFacebookQueueNow,
} from '../../utils/api.ts';

interface FacebookAutomationCenterProps {
  isOpen: boolean;
  onClose: () => void;
  adminUserId?: string;
}

export const FacebookAutomationCenter: React.FC<FacebookAutomationCenterProps> = ({
  isOpen,
  onClose,
  adminUserId
}) => {
  const [activeTab, setActiveTab] = useState<'connection' | 'templates' | 'preview' | 'queue'>('connection');
  
  // Connection State
  const [connection, setConnection] = useState<FacebookConnectionInfo | null>(null);
  const [isLoadingConn, setIsLoadingConn] = useState(false);
  // Settings State
  const [settings, setSettings] = useState<FacebookAutomationConfig | null>(null);
  const [isSavingSettings, setIsSavingSettings] = useState(false);
  const [settingsSuccess, setSettingsSuccess] = useState<string | null>(null);
  const [settingsError, setSettingsError] = useState<string | null>(null);

  // Queue State
  const [queueData, setQueueData] = useState<FacebookQueueResponse | null>(null);
  const [queueStatusFilter, setQueueStatusFilter] = useState<string>('');
  const [isLoadingQueue, setIsLoadingQueue] = useState(false);
  const [isProcessingQueue, setIsProcessingQueue] = useState(false);
  const [queueActionMsg, setQueueActionMsg] = useState<string | null>(null);

  // Preview State
  const [previewType, setPreviewType] = useState<string>('coin_add');

  useEffect(() => {
    if (isOpen) {
      loadAllData();
    }
  }, [isOpen]);

  const loadAllData = async () => {
    setIsLoadingConn(true);
    try {
      const [conn, sett, q] = await Promise.all([
        fetchFacebookConnection().catch(() => null),
        fetchFacebookSettings().catch(() => null),
        fetchFacebookQueue({ limit: 50 }).catch(() => null)
      ]);
      setConnection(conn);
      if (sett) setSettings(sett);
      if (q) setQueueData(q);
    } catch (err) {
      console.error('Error loading Facebook Automation data:', err);
    } finally {
      setIsLoadingConn(false);
    }
  };

  const handleSaveSettings = async () => {
    if (!settings) return;
    setIsSavingSettings(true);
    setSettingsSuccess(null);
    setSettingsError(null);
    try {
      const saved = await saveFacebookSettings(settings);
      setSettings(saved);
      setSettingsSuccess('Automation settings and templates saved successfully!');
      setTimeout(() => setSettingsSuccess(null), 3000);
    } catch (err: any) {
      setSettingsError(err.message);
    } finally {
      setIsSavingSettings(false);
    }
  };

  const handleFilterQueue = async (status: string) => {
    setQueueStatusFilter(status);
    setIsLoadingQueue(true);
    try {
      const res = await fetchFacebookQueue({ status: status || undefined, limit: 50 });
      setQueueData(res);
    } catch (err: any) {
      console.error(err);
    } finally {
      setIsLoadingQueue(false);
    }
  };

  const handleProcessQueueNow = async () => {
    setIsProcessingQueue(true);
    setQueueActionMsg(null);
    try {
      const res = await processFacebookQueueNow();
      setQueueActionMsg(`Queue processed: ${res.published} published, ${res.failed} failed out of ${res.processed} pending.`);
      const q = await fetchFacebookQueue({ status: queueStatusFilter || undefined, limit: 50 });
      setQueueData(q);
      const conn = await fetchFacebookConnection();
      setConnection(conn);
    } catch (err: any) {
      setQueueActionMsg(`Error processing queue: ${err.message}`);
    } finally {
      setIsProcessingQueue(false);
    }
  };

  const handleRetry = async (id: string) => {
    try {
      await retryFacebookPost(id);
      const q = await fetchFacebookQueue({ status: queueStatusFilter || undefined, limit: 50 });
      setQueueData(q);
    } catch (err: any) {
      alert('Retry error: ' + err.message);
    }
  };

  const handleCancel = async (id: string) => {
    try {
      await cancelFacebookPost(id);
      const q = await fetchFacebookQueue({ status: queueStatusFilter || undefined, limit: 50 });
      setQueueData(q);
    } catch (err: any) {
      alert('Cancel error: ' + err.message);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('Delete this item from history?')) return;
    try {
      await deleteFacebookPost(id);
      const q = await fetchFacebookQueue({ status: queueStatusFilter || undefined, limit: 50 });
      setQueueData(q);
    } catch (err: any) {
      alert('Delete error: ' + err.message);
    }
  };

  if (!isOpen) return null;

  // Format sample for Preview
  const getRenderedPreview = () => {
    if (!settings) return '';
    const t = settings.templates;
    switch (previewType) {
      case 'coin_add':
        return (t.coin_add || '')
          .replace('{username}', 'CollectorDan')
          .replace('{coin}', '1909-S VDB Lincoln Cent')
          .replace('{grade}', 'PCGS MS65 Red')
          .replace('{variety}', 'V.D.B. Key Date')
          .replace('{album}', 'Lincoln Cents')
          .replace('{link}', 'https://pocketalbum.com/user/user_dan');
      case 'daily_digest':
        return (t.daily_digest || '')
          .replace('{coin_list}', '• 1909-S VDB Lincoln Cent — MS65 (@CollectorDan)\n• 1943-D Steel Cent — MS64 (@GoldRush)\n• 1889-CC Morgan Dollar — MS63 (@DevinJenkins)\n• 1916-D Buffalo Nickel — MS65 (@SilverStacker)')
          .replace('{link}', 'https://pocketalbum.com');
      case 'weekly_showcase':
        return (t.weekly_showcase || '')
          .replace('{coin_list}', '• 1921 Peace Dollar High Relief (PCGS MS64) • Added by @DevinJenkins\n• 1794 Flowing Hair Half Dime (NGC VF35) • Added by @ColonialDan\n• 1937-D 3-Legged Buffalo Nickel (PCGS AU58) • Added by @CoinMaster')
          .replace('{link}', 'https://pocketalbum.com');
      case 'leaderboard_weekly':
        return (t.leaderboard_weekly || '')
          .replace('{top3}', '🥇 1st — @DevinJenkins (142 votes, 88 coins)\n🥈 2nd — @ColonialDan (98 votes, 64 coins)\n🥉 3rd — @GoldRush (76 votes, 52 coins)')
          .replace('{link}', 'https://pocketalbum.com/leaderboards');
      case 'leaderboard_monthly':
        return (t.leaderboard_monthly || '')
          .replace('{top3}', '🥇 1st — @DevinJenkins (520 votes, 110 coins)\n🥈 2nd — @GoldRush (340 votes, 85 coins)\n🥉 3rd — @ColonialDan (290 votes, 72 coins)')
          .replace('{link}', 'https://pocketalbum.com/leaderboards');
      case 'leaderboard_overall':
        return (t.leaderboard_overall || '')
          .replace('{top3}', '🥇 1st — @DevinJenkins (1,240 votes, 140 coins)\n🥈 2nd — @ColonialDan (980 votes, 115 coins)\n🥉 3rd — @GoldRush (890 votes, 95 coins)')
          .replace('{link}', 'https://pocketalbum.com/leaderboards');
      case 'new_collector':
        return (t.new_collector || '')
          .replace('{username}', 'NumismaticNovice')
          .replace('{link}', 'https://pocketalbum.com/user/user_new');
      case 'milestone':
        return (t.milestone || '')
          .replace('{username}', 'DevinJenkins')
          .replace('{album}', 'Morgan Silver Dollars')
          .replace('{milestone}', '75')
          .replace('{link}', 'https://pocketalbum.com/user/user_devin');
      case 'album_100':
        return (t.album_100 || '')
          .replace('{username}', 'DevinJenkins')
          .replace('{album}', 'Peace Dollars Complete')
          .replace('{link}', 'https://pocketalbum.com/user/user_devin');
      case 'achievement':
        return (t.achievement || '')
          .replace('{username}', 'ColonialDan')
          .replace('{achievement_name}', 'Reached 100 Collector Endorsement Votes')
          .replace('{link}', 'https://pocketalbum.com/user/user_dan');
      default:
        return '';
    }
  };

  return (
    <div
      id="facebook-automation-modal-backdrop"
      className="fixed inset-0 z-50 bg-scrim/55 backdrop-blur-sm flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
    >
      <div
        id="facebook-automation-modal"
        className="bg-paper border border-rule rounded-2xl w-full max-w-5xl shadow-2xl overflow-hidden flex flex-col max-h-[calc(100dvh-1.5rem)] sm:max-h-[calc(100dvh-2rem)]"
      >
        {/* Sticky Header */}
        <div className="sticky top-0 z-20 px-4 sm:px-6 py-3.5 bg-linen border-b border-rule/80 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-blue-700/20 border border-blue-400/50 text-blue-700">
              <Facebook className="w-5 h-5" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="text-[10px] font-bold uppercase tracking-wider text-pine px-2 py-0.5 rounded-md bg-wash border border-rule">
                  Admin Console
                </span>
                <span className={`inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full ${
                  connection?.status === 'connected'
                    ? 'bg-emerald-100/80 text-emerald-800 border border-emerald-600'
                    : 'bg-amber-100/80 text-brass border border-amber-600'
                }`}>
                  {connection?.status === 'connected' ? <CheckCircle2 className="w-3 h-3" /> : <AlertTriangle className="w-3 h-3" />}
                  {connection?.status === 'connected' ? 'Page Connected' : 'Not Connected'}
                </span>
              </div>
              <h2 className="text-base sm:text-lg font-serif font-bold text-ink">
                Facebook publishing
              </h2>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-xl text-secondary hover:text-ink hover:bg-wash transition-colors cursor-pointer"
            title="Close"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tab Navigation */}
        <div className="flex items-center gap-1 px-4 sm:px-6 pt-2 pb-2 bg-paper border-b border-rule/50 overflow-x-auto scrollbar-thin">
          <button
            onClick={() => setActiveTab('connection')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 ${
              activeTab === 'connection'
                ? 'bg-pine text-sheet shadow'
                : 'text-secondary hover:text-ink hover:bg-wash'
            }`}
          >
            <Facebook className="w-3.5 h-3.5" />
            Page Connection
          </button>
          <button
            onClick={() => setActiveTab('templates')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 ${
              activeTab === 'templates'
                ? 'bg-pine text-sheet shadow'
                : 'text-secondary hover:text-ink hover:bg-wash'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Post Templates
          </button>
          <button
            onClick={() => setActiveTab('preview')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 ${
              activeTab === 'preview'
                ? 'bg-pine text-sheet shadow'
                : 'text-secondary hover:text-ink hover:bg-wash'
            }`}
          >
            <Eye className="w-3.5 h-3.5" />
            Draft preview
          </button>
          <button
            onClick={() => { setActiveTab('queue'); handleFilterQueue(queueStatusFilter); }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition-all shrink-0 flex items-center gap-1.5 ${
              activeTab === 'queue'
                ? 'bg-pine text-sheet shadow'
                : 'text-secondary hover:text-ink hover:bg-wash'
            }`}
          >
            <Clock className="w-3.5 h-3.5" />
            Publishing Queue ({queueData?.counts.total || 0})
          </button>
        </div>

        {/* Scrollable Main Area */}
        <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6">

          {activeTab === 'connection' && (isLoadingConn && !connection ? <p>Checking Page…</p> :
            <PagePublishing connection={connection} adminId={adminUserId ?? ''} refresh={loadAllData} />)}
          {(activeTab === 'templates' || activeTab === 'preview') &&
            <p className="text-sm text-secondary">Saved templates are for drafting and preview only. The Page schedule uses the events shown under Page Connection.</p>}

          {settingsSuccess && <p role="status" className="text-pine text-sm">{settingsSuccess}</p>}
          {settingsError && <p role="alert" className="text-rose-800 text-sm">{settingsError}</p>}
          {/* TAB 5: TEMPLATES */}
          {activeTab === 'templates' && settings && (
            <div className="space-y-6">
              <div className="p-4 sm:p-5 bg-paper border border-rule/70 rounded-2xl space-y-4">
                <div>
                  <h3 className="text-sm font-serif font-bold text-ink flex items-center gap-2">
                    <FileText className="w-4 h-4 text-pine" /> Customizable Post Templates
                  </h3>
                  <p className="text-xs text-secondary">
                    Customize the wording and emojis for each post type. Supported placeholders: <code>{'{username}'}</code>, <code>{'{coin}'}</code>, <code>{'{grade}'}</code>, <code>{'{variety}'}</code>, <code>{'{album}'}</code>, <code>{'{link}'}</code>, <code>{'{coin_list}'}</code>, <code>{'{top3}'}</code>, <code>{'{milestone}'}</code>.
                  </p>
                </div>

                <div className="space-y-4 pt-2">
                  {/* Coin Add Template */}
                  <div>
                    <label className="block text-xs font-serif font-bold text-pine mb-1">
                      Individual Coin Addition Post Template
                    </label>
                    <textarea
                      value={settings.templates.coin_add || ''}
                      onChange={e => setSettings({
                        ...settings,
                        templates: { ...settings.templates, coin_add: e.target.value }
                      })}
                      rows={5}
                      className="w-full px-3 py-2 bg-sheet border border-rule/60 rounded-xl text-xs text-ink font-mono focus:outline-none focus:border-pine"
                    />
                  </div>

                  {/* Daily Digest Template */}
                  <div>
                    <label className="block text-xs font-serif font-bold text-pine mb-1">
                      Daily Digest Post Template
                    </label>
                    <textarea
                      value={settings.templates.daily_digest || ''}
                      onChange={e => setSettings({
                        ...settings,
                        templates: { ...settings.templates, daily_digest: e.target.value }
                      })}
                      rows={5}
                      className="w-full px-3 py-2 bg-sheet border border-rule/60 rounded-xl text-xs text-ink font-mono focus:outline-none focus:border-pine"
                    />
                  </div>

                  {/* Weekly Showcase Template */}
                  <div>
                    <label className="block text-xs font-serif font-bold text-pine mb-1">
                      Weekly Showcase Post Template
                    </label>
                    <textarea
                      value={settings.templates.weekly_showcase || ''}
                      onChange={e => setSettings({
                        ...settings,
                        templates: { ...settings.templates, weekly_showcase: e.target.value }
                      })}
                      rows={5}
                      className="w-full px-3 py-2 bg-sheet border border-rule/60 rounded-xl text-xs text-ink font-mono focus:outline-none focus:border-pine"
                    />
                  </div>

                  {/* Weekly Leaderboard Template */}
                  <div>
                    <label className="block text-xs font-serif font-bold text-pine mb-1">
                      Weekly Leaderboard Post Template
                    </label>
                    <textarea
                      value={settings.templates.leaderboard_weekly || ''}
                      onChange={e => setSettings({
                        ...settings,
                        templates: { ...settings.templates, leaderboard_weekly: e.target.value }
                      })}
                      rows={5}
                      className="w-full px-3 py-2 bg-sheet border border-rule/60 rounded-xl text-xs text-ink font-mono focus:outline-none focus:border-pine"
                    />
                  </div>

                  {/* 100% Album Completed Template */}
                  <div>
                    <label className="block text-xs font-serif font-bold text-pine mb-1">
                      100% Completed Album Mastered Template
                    </label>
                    <textarea
                      value={settings.templates.album_100 || ''}
                      onChange={e => setSettings({
                        ...settings,
                        templates: { ...settings.templates, album_100: e.target.value }
                      })}
                      rows={5}
                      className="w-full px-3 py-2 bg-sheet border border-rule/60 rounded-xl text-xs text-ink font-mono focus:outline-none focus:border-pine"
                    />
                  </div>
                </div>
              </div>

              <div className="flex justify-end">
                <button
                  onClick={handleSaveSettings}
                  disabled={isSavingSettings}
                  className="px-5 py-2 text-xs font-bold bg-pine text-sheet rounded-xl shadow transition-all cursor-pointer"
                >
                  {isSavingSettings ? 'Saving Settings...' : 'Save Templates'}
                </button>
              </div>
            </div>
          )}

          {/* TAB 6: LIVE PREVIEW */}
          {activeTab === 'preview' && (
            <div className="space-y-4">
              <div className="p-4 bg-paper border border-rule/70 rounded-2xl space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <h3 className="text-sm font-serif font-bold text-ink">
                      Interactive Facebook Post Preview Simulator
                    </h3>
                    <p className="text-xs text-secondary">
                      Preview a sample draft without publishing.
                    </p>
                  </div>
                  <select
                    value={previewType}
                    onChange={e => setPreviewType(e.target.value)}
                    className="px-3 py-2 bg-sheet border border-rule text-xs font-bold text-ink rounded-xl focus:outline-none cursor-pointer"
                  >
                    <option value="coin_add">New Coin Addition</option>
                    <option value="daily_digest">Daily Collection Digest</option>
                    <option value="weekly_showcase">Weekly Coin Showcase</option>
                    <option value="leaderboard_weekly">Weekly Leaderboard</option>
                    <option value="leaderboard_monthly">Monthly Leaderboard</option>
                    <option value="leaderboard_overall">All-Time Leaderboard</option>
                    <option value="new_collector">New Collector Welcome</option>
                    <option value="milestone">Collection Milestone (75%)</option>
                    <option value="album_100">Album Complete (100%)</option>
                    <option value="achievement">Collector Achievement</option>
                  </select>
                </div>

                {/* Simulated Facebook Post UI Card */}
                <div className="max-w-xl mx-auto bg-linen text-ink rounded-2xl border border-rule shadow-2xl overflow-hidden">
                  {/* Post Header */}
                  <div className="p-4 flex items-center justify-between">
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-full bg-pine flex items-center justify-center text-sheet font-bold text-sm shadow">
                        🪙
                      </div>
                      <div>
                        <div className="text-sm font-bold text-white flex items-center gap-1.5">
                          {connection?.page_name || 'PocketAlbum Official'}
                          <span className="w-3.5 h-3.5 rounded-full bg-blue-500 text-white flex items-center justify-center text-[8px]">✓</span>
                        </div>
                        <div className="text-[11px] text-secondary flex items-center gap-1">
                          <span>Just now</span> &bull; <span>🌐</span>
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Post Content */}
                  <div className="px-4 pb-4 text-sm leading-relaxed whitespace-pre-line text-ink">
                    {getRenderedPreview()}
                  </div>

                  {/* Optional Sample Image for Coin Posts */}
                  {previewType === 'coin_add' && (
                    <div className="bg-black flex items-center justify-center border-t border-b border-rule">
                      <img
                        src="https://images.unsplash.com/photo-1544716278-ca5e3f4abd8c?w=600&auto=format&fit=crop&q=80"
                        alt="Preview Coin"
                        className="max-h-72 object-contain"
                      />
                    </div>
                  )}

                  {/* Facebook Likes & Engagement Bar */}
                  <div className="px-4 py-2 border-t border-rule/80 flex items-center justify-between text-xs text-secondary">
                    <div className="flex items-center gap-1">
                      <span>👍❤️🔥</span> <span>PocketAlbum Community & 24 others</span>
                    </div>
                    <div>12 Comments &bull; 4 Shares</div>
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 7: PUBLISHING QUEUE & HISTORY */}
          {activeTab === 'queue' && (
            <div className="space-y-4">
              {/* Queue Header & Filters */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 bg-paper border border-rule/70 rounded-2xl">
                <div>
                  <h3 className="text-sm font-serif font-bold text-ink flex items-center gap-2">
                    <Clock className="w-4 h-4 text-pine" /> Publishing Queue & Post History
                  </h3>
                  <p className="text-xs text-secondary">
                    Monitor pending, published, and retrying posts. Background runner executes every 30 seconds.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleProcessQueueNow}
                    disabled={isProcessingQueue}
                    className="px-3.5 py-1.5 text-xs font-bold bg-pine text-sheet rounded-xl flex items-center gap-1.5 shadow transition-all cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${isProcessingQueue ? 'animate-spin' : ''}`} />
                    {isProcessingQueue ? 'Processing...' : 'Process Queue Now'}
                  </button>
                </div>
              </div>

              {queueActionMsg && (
                <div className="p-3 bg-linen border border-pine/60 rounded-xl text-xs text-pine">
                  {queueActionMsg}
                </div>
              )}

              {/* Status filter pills */}
              <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs">
                <button
                  onClick={() => handleFilterQueue('')}
                  className={`px-3 py-1 rounded-xl font-bold transition-all ${
                    queueStatusFilter === '' ? 'bg-pine text-sheet' : 'bg-paper text-secondary hover:text-ink'
                  }`}
                >
                  All ({queueData?.counts.total || 0})
                </button>
                <button
                  onClick={() => handleFilterQueue('PUBLISHED')}
                  className={`px-3 py-1 rounded-xl font-bold transition-all ${
                    queueStatusFilter === 'PUBLISHED' ? 'bg-emerald-600 text-white' : 'bg-paper text-emerald-800 hover:text-emerald-800'
                  }`}
                >
                  Published ({queueData?.counts.published || 0})
                </button>
                <button
                  onClick={() => handleFilterQueue('PENDING')}
                  className={`px-3 py-1 rounded-xl font-bold transition-all ${
                    queueStatusFilter === 'PENDING' ? 'bg-amber-600 text-white' : 'bg-paper text-brass hover:text-brass'
                  }`}
                >
                  Pending ({queueData?.counts.pending || 0})
                </button>
                <button
                  onClick={() => handleFilterQueue('RETRYING')}
                  className={`px-3 py-1 rounded-xl font-bold transition-all ${
                    queueStatusFilter === 'RETRYING' ? 'bg-blue-600 text-white' : 'bg-paper text-blue-800 hover:text-blue-800'
                  }`}
                >
                  Retrying ({queueData?.counts.retrying || 0})
                </button>
                <button
                  onClick={() => handleFilterQueue('FAILED')}
                  className={`px-3 py-1 rounded-xl font-bold transition-all ${
                    queueStatusFilter === 'FAILED' ? 'bg-red-600 text-white' : 'bg-paper text-red-800 hover:text-red-800'
                  }`}
                >
                  Failed ({queueData?.counts.failed || 0})
                </button>
                <button
                  onClick={() => handleFilterQueue('CANCELLED')}
                  className={`px-3 py-1 rounded-xl font-bold transition-all ${
                    queueStatusFilter === 'CANCELLED' ? 'bg-zinc-600 text-white' : 'bg-paper text-secondary hover:text-ink'
                  }`}
                >
                  Cancelled ({queueData?.counts.cancelled || 0})
                </button>
              </div>

              {/* Queue Items Table */}
              <div className="bg-sheet border border-rule/50 rounded-2xl overflow-hidden">
                {isLoadingQueue ? (
                  <div className="p-8 text-center text-xs text-secondary">Loading queue items...</div>
                ) : !queueData || queueData.items.length === 0 ? (
                  <div className="p-8 text-center space-y-2">
                    <p className="text-xs text-secondary">No posts found in the publishing queue for this filter.</p>
                    <p className="text-[11px] text-secondary">Add coins or trigger digests to see items appear here.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-rule/30">
                    {queueData.items.map((item: FacebookQueueRecord) => (
                      <div key={item.id} className="p-4 hover:bg-wash transition-colors space-y-2">
                        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            {/* Status badge */}
                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider ${
                              item.status === 'PUBLISHED'
                                ? 'bg-emerald-100/80 border border-emerald-600 text-emerald-800'
                                : item.status === 'PENDING'
                                ? 'bg-amber-100/80 border border-amber-600 text-brass animate-pulse'
                                : item.status === 'PROCESSING'
                                ? 'bg-blue-100/80 border border-blue-600 text-blue-800'
                                : item.status === 'RETRYING'
                                ? 'bg-blue-100/80 border border-blue-600 text-blue-800'
                                : item.status === 'CANCELLED'
                                ? 'bg-linen text-secondary'
                                : 'bg-red-100/80 border border-red-600 text-red-800'
                            }`}>
                              {item.status}
                            </span>

                            <span className="text-xs font-bold text-ink">
                              Type: <code className="text-pine">{item.post_type}</code>
                            </span>

                            {item.username && (
                              <span className="text-xs text-secondary">
                                Collector: @{item.username}
                              </span>
                            )}
                          </div>

                          {/* Action Buttons */}
                          <div className="flex items-center gap-1.5 shrink-0">
                            {['FAILED', 'CANCELLED'].includes(item.status) && (
                              <button
                                onClick={() => handleRetry(item.id)}
                                className="px-2 py-1 text-[11px] font-bold bg-paper hover:bg-wash border border-rule text-pine rounded-lg transition-colors cursor-pointer"
                              >
                                Retry
                              </button>
                            )}

                            {['PENDING', 'RETRYING'].includes(item.status) && (
                              <button
                                onClick={() => handleCancel(item.id)}
                                className="px-2 py-1 text-[11px] font-bold bg-paper hover:bg-linen border border-rule text-ink rounded-lg transition-colors cursor-pointer"
                              >
                                Cancel
                              </button>
                            )}

                            <button
                              onClick={() => handleDelete(item.id)}
                              className="p-1 text-secondary hover:text-red-800 transition-colors cursor-pointer"
                              title="Delete from History"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        {/* Post snippet */}
                        <div className="text-xs text-ink/90 font-mono bg-sheet p-2.5 rounded-xl line-clamp-3 whitespace-pre-wrap border border-rule/30">
                          {item.content}
                        </div>

                        {/* Error info if any */}
                        {item.error_message && (
                          <div className="text-[11px] text-red-800 bg-red-100/30 p-2 rounded-lg border border-red-400/40">
                            Error: {item.error_message} (Retries: {item.retry_count}/{item.max_retries})
                          </div>
                        )}

                        {/* Footer metadata */}
                        <div className="flex flex-wrap items-center gap-3 text-[11px] text-secondary pt-1">
                          <span>Created: {new Date(item.created_at).toLocaleString()}</span>
                          {item.published_at && (
                            <span className="text-emerald-800 font-semibold">Published: {new Date(item.published_at).toLocaleString()}</span>
                          )}
                          {item.facebook_post_id && (
                            <span className="font-mono text-pine">Post ID: {item.facebook_post_id}</span>
                          )}
                          <span>Event ID: {item.event_id}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 bg-paper border-t border-rule/60 flex items-center justify-between text-xs text-secondary">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="w-4 h-4 text-pine" />
            <span>Local Page controls</span>
          </div>
          <button
            onClick={onClose}
            className="px-4 py-1.5 font-bold text-xs bg-sheet hover:bg-wash border border-rule text-ink rounded-xl transition-all cursor-pointer"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
};
