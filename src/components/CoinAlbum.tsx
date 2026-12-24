import { DateChoice, AlbumSlots } from './SpecialAlbum';
import { groupBySlot, orderedAlbumCoins } from '../albumSlots';
import React, { useState, useEffect, useLayoutEffect, useMemo } from 'react';
import { CoinSeries, Denomination, CoinIssue, CollectionItem, EntryKind, AlbumLayout } from '../types.ts';
import { fetchIssuesForSeries, fetchCollectionForSeries } from '../utils/api.ts';
import { AddCoinModal } from './AddCoinModal.tsx';
import { CoinDetailModal } from './CoinDetailModal.tsx';
import { MultipleCoinsPickerModal } from './MultipleCoinsPickerModal.tsx';
import { FacebookSharingModal } from './FacebookSharingModal.tsx';
import { ChevronLeft, ChevronRight, BookOpen, Sparkles, Layers } from 'lucide-react';
import { albumRoute, pushAlbumRoute, pushAlbumOverlay, returnFromAlbumRoute, returnFromAlbumOverlay } from '../albumNavigation';

interface CoinAlbumProps {
  series: CoinSeries;
  denomination: Denomination;
  ownerId: string;
  refreshKey?: number;
  layout?: AlbumLayout;
  isReadOnly?: boolean;
  viewerId?: string;
  onBackToSeriesList: () => void;
  onCollectionUpdated?: () => void;
  onViewUser?: (userId: string) => void;
  allowProof?: boolean;
}

const SLOTS_PER_PAGE = 20;

function yearRange(first?: number, last?: number) {
  return first === last ? first : first + '–' + last;
}

export const CoinAlbum: React.FC<CoinAlbumProps> = ({
  series,
  denomination,
  ownerId,
  refreshKey,
  layout = 'all',
  isReadOnly = false,
  viewerId,
  onBackToSeriesList,
  onViewUser,
  onCollectionUpdated,
  allowProof = false,
}) => {
  const [proofView, setProofView] = useState(() => allowProof && sessionStorage.getItem('pocketalbum.proof.' + series.id) === 'true');
  const [issues, setIssues] = useState<CoinIssue[]>([]);
  const [coins, setCoins] = useState<CollectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [stackedDates, setStackedDates] = useState(layout === 'stack');
  useEffect(() => {
    if (layout !== 'series') setStackedDates(layout === 'stack');
  }, [layout, series.id, ownerId]);

  const start = React.useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    start.current?.scrollIntoView({ block: 'start' });
  }, [series.id, currentPage]);

  const [special, setSpecial] = useState(false);
  const [picking, setPicking] = useState<CoinIssue | null>(null);
  const [entryKind, setEntryKind] = useState<EntryKind>('date');

  // Modals state
  const [selectedEmptyIssue, setSelectedEmptyIssue] = useState<CoinIssue | null>(null);
  const [selectedCoinDetail, setSelectedCoinDetail] = useState<{ coin: CollectionItem; issue: CoinIssue } | null>(null);
  const [editingCoin, setEditingCoin] = useState<{ coin: CollectionItem; issue: CoinIssue } | null>(null);
  const [stack, setStack] = useState<CoinIssue | 'series' | null>(null);
  const [choosingDate, setChoosingDate] = useState(false);
  const [facebookPromptCoin, setFacebookPromptCoin] = useState<CollectionItem | null>(null);

  function openEditor(issue: CoinIssue, kind: EntryKind) {
    setEntryKind(kind);
    const route = albumRoute();
    const replace = route?.page === 'album' && (route.overlay?.type === 'choice' || route.overlay?.type === 'dates');
    pushAlbumRoute({ page: 'add', seriesId: series.id, issueId: issue.id, kind }, replace);
    setSelectedEmptyIssue(issue);
  }

  function openStack(value: CoinIssue | 'series') {
    pushAlbumOverlay({ type: 'stack', stackId: value === 'series' ? 'series' : value.id });
    setStack(value);
  }

  function openDetail(coin: CollectionItem, issue: CoinIssue) {
    pushAlbumOverlay({ type: 'detail', coinId: coin.id, stackId: stack === 'series' ? 'series' : stack?.id });
    setSelectedCoinDetail({ coin, issue });
  }

  function closeOverlay(type: 'stack' | 'dates' | 'choice' | 'detail' | 'edit', fallback: () => void) {
    if (!returnFromAlbumOverlay(type, series.id)) fallback();
  }

  function closeEditor() {
    if (returnFromAlbumRoute('add', series.id)) return;
    setSelectedEmptyIssue(null);
  }

  useEffect(() => {
    function restoreEditor() {
      const route = albumRoute();
      const overlay = route?.page === 'album' && route.seriesId === series.id ? route.overlay : undefined;
      const stackIssue = overlay?.stackId === 'series' ? 'series' : issues.find(item => item.id === overlay?.stackId) ?? null;
      const detailCoin = coins.find(item => item.id === overlay?.coinId);
      const detailIssue = detailCoin && issues.find(item => item.id === (detailCoin.slot_id || detailCoin.issue_id));
      const detail = detailCoin && detailIssue ? { coin: detailCoin, issue: detailIssue } : null;
      setStack(stackIssue);
      setChoosingDate(overlay?.type === 'dates');
      setPicking(overlay?.type === 'choice' ? issues.find(item => item.id === overlay.issueId) ?? null : null);
      setSelectedCoinDetail(overlay?.type === 'detail' || overlay?.type === 'edit' ? detail : null);
      setEditingCoin(overlay?.type === 'edit' ? detail : null);
      if (route?.page === 'add' && route.seriesId === series.id) {
        const issue = issues.find(item => item.id === route.issueId);
        if (issue) {
          setEntryKind(route.kind ?? 'date');
          setSelectedEmptyIssue(issue);
        }
      } else {
        setSelectedEmptyIssue(null);
      }
    }
    restoreEditor();
    window.addEventListener('popstate', restoreEditor);
    return () => window.removeEventListener('popstate', restoreEditor);
  }, [series.id, issues, coins]);

  useEffect(() => {
    setCurrentPage(1);
    setSpecial(false);
    setStack(null);
    setChoosingDate(false);
    setLoading(true);
  }, [series.id, ownerId]);

  useEffect(() => {
    let live = true;
    setLoading(true);
    Promise.all([fetchIssuesForSeries(series.id, allowProof ? (proofView ? 'proof' : 'circulation') : undefined), fetchCollectionForSeries(ownerId, series.id)])
      .then(([issueList, collectionList]) => {
        if (!live) return;
        setIssues(issueList);
        setCoins(collectionList);
      })
      .catch(err => console.error('Failed to load album data', err))
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [series.id, ownerId, refreshKey, allowProof, proofView]);

  function changeStrike() {
    const next = !proofView;
    setProofView(next);
    sessionStorage.setItem('pocketalbum.proof.' + series.id, String(next));
    setCurrentPage(1);
    setStack(null);
    setPicking(null);
    setChoosingDate(false);
  }

  // Both views paginate by issue. Adding a second example never moves a date.
  const coinsByIssue = useMemo(() => groupBySlot(coins, false), [coins]);
  const attributed = useMemo(() => groupBySlot(coins, true), [coins]);
  const varietyCount = coins.filter(c => c.entry_kind === 'variety').length;
  const errorCount = coins.filter(c => c.entry_kind === 'error').length;

  // Distinct pages calculation: each page has up to 20 actual CoinIssue records
  const totalPages = Math.max(1, Math.ceil(issues.length / SLOTS_PER_PAGE));
  const currentIssues = useMemo(() => {
    const start = (currentPage - 1) * SLOTS_PER_PAGE;
    return issues.slice(start, start + SLOTS_PER_PAGE);
  }, [issues, currentPage]);

  // Calculate series completion stats
  // Rule: completed issues / total required issues * 100
  // An issue counts as complete when user owns at least one coin for that issue.
  // Multiple coins for same issue do NOT increase beyond 1 completed issue.
  const filledCount = useMemo(() => {
    let count = 0;
    for (const issue of issues) {
      const issueCoins = coinsByIssue.get(issue.id);
      if (issueCoins && issueCoins.length > 0) count++;
    }
    return count;
  }, [issues, coinsByIssue]);

  const completionPercent = issues.length > 0 ? Math.round((filledCount / issues.length) * 100) : 0;
  const is100PercentComplete = issues.length > 0 && filledCount === issues.length;

  const bySlot = special ? attributed : coinsByIssue;
  const ordered = useMemo(() => orderedAlbumCoins(issues, bySlot), [issues, bySlot]);
  const stackCoins = stack && stack !== 'series' ? bySlot.get(stack.id) ?? [] : ordered;
  const addToDate = (issue: CoinIssue) => {
    if (isReadOnly) return;
    setChoosingDate(false);
    if (special) {
      const route = albumRoute();
      pushAlbumOverlay({ type: 'choice', issueId: issue.id, stackId: stack === 'series' ? 'series' : stack?.id },
        route?.page === 'album' && route.overlay?.type === 'dates');
      setPicking(issue);
    }
    else openEditor(issue, 'date');
  };
  const showStack = stack && (stack === 'series' || stackCoins.length > 0) && !selectedCoinDetail && !editingCoin
    && !selectedEmptyIssue && !picking && !facebookPromptCoin;

  return (
    <div ref={start} className="space-y-4 sm:space-y-6 min-w-0 w-full scroll-mt-3">
      {/* Top Breadcrumbs and Album Header */}
      <div className="flex flex-col items-stretch gap-3 sm:gap-4 bg-sheet/90 border border-rule rounded-2xl p-3.5 sm:p-4 shadow-lg">
        <div className="flex items-center justify-between flex-wrap gap-2.5">
        <div className="flex items-center gap-2.5 sm:gap-3">
          <button
            onClick={onBackToSeriesList}
            className="px-2.5 sm:px-3 py-1.5 text-xs font-semibold text-ink hover:text-fir bg-linen hover:bg-wash border border-rule rounded-xl transition-all flex items-center gap-1 shrink-0"
          >
            <ChevronLeft className="w-4 h-4" />
            {denomination.name}
          </button>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap">
              <span className="text-[11px] font-semibold text-pine uppercase tracking-wider">{denomination.name}</span>
              <span className="text-secondary">•</span>
              <span className="text-[11px] text-secondary">{yearRange(series.start_year, series.end_year)}</span>
            </div>
            <h1 className="text-base sm:text-xl md:text-2xl font-bold tracking-tight text-ink flex items-center gap-1.5 sm:gap-2">
              <BookOpen className="w-4 h-4 sm:w-5 sm:h-5 text-pine shrink-0" />
              <span>{series.name} Album</span>
            </h1>
          </div>
        </div>
        {allowProof && (
          <button type="button" aria-pressed={proofView} onClick={changeStrike}
            className="px-3 py-2 rounded-xl border border-rule bg-linen hover:bg-wash text-pine text-xs sm:text-sm font-semibold">
            {proofView ? 'Change to Circulation' : 'Switch to Proof'}
          </button>
        )}
        </div>

        {special ? (
          <div className="text-sm font-semibold text-pine px-3 py-2 rounded-xl bg-wash">
            {varietyCount} {varietyCount === 1 ? 'variety' : 'varieties'} · {errorCount} {errorCount === 1 ? 'error' : 'errors'}
          </div>
        ) : (
        <div
          className={`relative overflow-hidden flex items-center justify-between sm:justify-start gap-3 sm:gap-4 px-3 sm:px-4 py-2 rounded-xl transition-all duration-300 ${
            is100PercentComplete
              ? 'bg-gradient-to-r from-linen/90 via-linen/90 to-linen/90 border-2 border-rule shadow-xl shadow-amber-500/30 ring-2 ring-amber-400/40'
              : 'bg-sheet/70 border border-rule/80'
          }`}
        >
          {is100PercentComplete && (
            <div className="absolute inset-0 bg-gradient-to-r from-transparent via-amber-300/15 to-transparent animate-shimmer pointer-events-none" />
          )}
          <div className="relative z-10">
            <div className="text-[10px] sm:text-[11px] font-semibold uppercase tracking-wider flex items-center gap-1">
              {is100PercentComplete ? (
                <span className="text-pine font-bold flex items-center gap-1">
                  <Sparkles className="w-3.5 h-3.5 text-pine" />
                  ✨ 100% COMPLETE ✨
                </span>
              ) : (
                <span className="text-secondary">Slots Filled</span>
              )}
            </div>
            <div className="text-sm sm:text-base font-bold text-pine">
              {filledCount}{' '}
              <span className="text-xs text-secondary font-normal">
                / {issues.length} ({completionPercent}%)
              </span>
            </div>
          </div>
          <div
            className={`w-20 sm:w-24 h-2.5 sm:h-3 rounded-full overflow-hidden border p-0.5 relative z-10 ${
              is100PercentComplete ? 'border-rule bg-sheet shadow-sm shadow-amber-400/50' : 'bg-linen border-rule'
            }`}
          >
            <div
              className={`h-full transition-all duration-500 rounded-full ${
                is100PercentComplete
                  ? 'w-full bg-gradient-to-r from-brass via-brass to-brass shadow-sm shadow-yellow-300'
                  : 'bg-gradient-to-r from-pine to-pine'
              }`}
              style={{ width: `${completionPercent}%` }}
            />
          </div>
        </div>
        )}
      </div>

      <div className="album-modes" role="group" aria-label="Album view">
        <button aria-pressed={!special} onClick={() => setSpecial(false)}>
          <BookOpen size={16} />Date album
        </button>
        <button aria-pressed={special} onClick={() => setSpecial(true)}>
          <Layers size={16} />Varieties + Errors
        </button>
      </div>

      {/* Special Celebratory Banner when Album reaches 100% Completion */}
      {!special && is100PercentComplete && (
        <div className="relative overflow-hidden rounded-2xl bg-gradient-to-r from-linen/90 via-linen/60 to-linen/90 border-2 border-rule p-3 sm:p-4 text-center shadow-xl shadow-amber-500/25 animate-in fade-in zoom-in-95 duration-300">
          <div className="absolute inset-0 bg-gradient-to-r from-transparent via-amber-400/10 to-transparent animate-shimmer pointer-events-none" />
          <div className="relative flex items-center justify-center gap-2 sm:gap-3 flex-wrap">
            <Sparkles className="w-5 h-5 text-pine animate-bounce" />
            <span className="text-xs sm:text-sm md:text-base font-bold uppercase tracking-wider text-pine drop-shadow-md">
              ✨ GOLD 100% COMPLETE &bull; ALBUM MASTERED ✨
            </span>
            <Sparkles className="w-5 h-5 text-pine animate-bounce" />
          </div>
          <p className="relative text-[11px] sm:text-xs text-pine/90 mt-1 font-medium">
            Every required issue slot in the official {series.name} album has been collected!
          </p>
        </div>
      )}

      {/* Album Page Navigation Tabs */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-2.5 sm:gap-3 bg-sheet/60 border border-rule/70 p-2.5 sm:px-4 sm:py-3 rounded-2xl">
        <div className="flex items-center justify-between sm:justify-start gap-2">
          <button
            onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
            disabled={currentPage === 1}
            className="p-1.5 sm:p-2 rounded-xl text-secondary hover:text-ink hover:bg-linen disabled:opacity-40 disabled:pointer-events-none transition-colors"
            title="Previous Page"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <span className="text-xs sm:text-sm font-bold text-ink tracking-wide px-3 py-1 bg-sheet border border-rule/30 rounded-lg text-pine">
            Page {currentPage} of {totalPages}
          </span>

          <button
            onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
            disabled={currentPage === totalPages}
            className="p-1.5 sm:p-2 rounded-xl text-secondary hover:text-ink hover:bg-linen disabled:opacity-40 disabled:pointer-events-none transition-colors"
            title="Next Page"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>

        {/* Quick Page Jump Buttons */}
        <div className="flex items-center gap-1 overflow-x-auto py-1 max-w-full scrollbar-none">
          {Array.from({ length: totalPages }, (_, i) => i + 1).map(pageNum => (
            <button
              key={pageNum}
              aria-label={'Page ' + pageNum + ', starting ' + issues[(pageNum - 1) * SLOTS_PER_PAGE]?.year}
              aria-current={currentPage === pageNum ? 'page' : undefined}
              onClick={() => setCurrentPage(pageNum)}
              className={`px-2.5 sm:px-3 py-1 text-xs font-bold rounded-lg border whitespace-nowrap transition-all shrink-0 ${
                currentPage === pageNum
                  ? 'bg-wash border-rule text-pine shadow-sm shadow-amber-500/10'
                  : 'bg-linen/50 border-rule/50 text-secondary hover:text-ink hover:bg-linen'
              }`}
            >
              {yearRange(issues[(pageNum - 1) * SLOTS_PER_PAGE]?.year, issues[Math.min(issues.length, pageNum * SLOTS_PER_PAGE) - 1]?.year)}
            </button>
          ))}
        </div>
      </div>

      {/* Main Physical Coin Album Page Frame */}
      <div className="relative rounded-2xl sm:rounded-3xl p-3 sm:p-6 md:p-10 shadow-2xl bg-gradient-to-br from-paper via-paper to-paper border-2 sm:border-4 border-rule/70 overflow-hidden w-full">
        {/* Decorative embossed gold album foil line */}
        <div className="absolute inset-1.5 sm:inset-3.5 border border-rule/25 rounded-xl sm:rounded-2xl pointer-events-none" />
        <div className="absolute inset-2.5 sm:inset-4.5 border border-rule/10 rounded-lg sm:rounded-xl pointer-events-none" />

        {/* Embossed Album Page Header */}
        <div className="relative text-center mb-6 sm:mb-8 border-b border-rule/30 pb-3 sm:pb-4">
          <div className="text-[10px] sm:text-[11px] uppercase tracking-[0.2em] sm:tracking-[0.3em] font-bold text-pine/80">
            {special ? 'Varieties + Errors' : proofView ? 'Proof album' : 'Official album'}
          </div>
          <h2 className="text-base sm:text-xl md:text-2xl font-serif tracking-wider sm:tracking-widest text-pine uppercase mt-0.5 px-2">
            {series.name}
          </h2>
          {layout === 'series' ? (
            <button onClick={() => openStack('series')}
              className="mt-2 inline-flex items-center gap-1.5 rounded-xl border border-rule/60 bg-sheet px-3 py-2 text-xs font-semibold text-pine hover:bg-wash">
              <Layers size={15} />View all years in one stack
            </button>
          ) : (
            <div className="text-[11px] sm:text-xs text-secondary tracking-wider mt-1">
              {'Page ' + currentPage + ' of ' + totalPages}
            </div>
          )}
        </div>

        {loading ? (
          <div className="py-24 text-center text-secondary">
            <div className="inline-block w-8 h-8 border-3 border-rule border-t-transparent rounded-full animate-spin mb-3" />
            <p className="text-sm font-medium">Loading interactive album ports...</p>
          </div>
        ) : proofView && issues.length === 0 ? (
          <p className="py-12 text-center text-secondary">No documented proof dates are in the catalog for this series yet.</p>
        ) : (
          <AlbumSlots issues={currentIssues} coinsBySlot={bySlot} seriesName={series.name}
            stacked={stackedDates} readOnly={isReadOnly} onAdd={addToDate} onStack={openStack}
            onOpen={openDetail} />
        )}

        {/* Album Page Bottom Controls */}
        <div className="mt-10 pt-4 border-t border-rule/30 flex flex-wrap items-center justify-between text-xs text-secondary gap-3">
          <div className="flex items-center gap-2">
            <span className="inline-block w-2 h-2 rounded-full bg-amber-400" />
            <span>{isReadOnly ? 'Select a coin to see details' : special ? 'Select a date to add a variety or error' : 'Select a date to add a coin'}</span>
          </div>

          <div className="flex items-center gap-3">
            <button
              onClick={() => setCurrentPage(p => Math.max(1, p - 1))}
              disabled={currentPage === 1}
              className="px-3 py-1.5 rounded-lg bg-sheet hover:bg-linen disabled:opacity-30 text-ink font-medium transition-colors"
            >
              Previous
            </button>
            <span className="font-semibold text-pine">
              Page {currentPage} of {totalPages}
            </span>
            <button
              onClick={() => setCurrentPage(p => Math.min(totalPages, p + 1))}
              disabled={currentPage === totalPages}
              className="px-3 py-1.5 rounded-lg bg-sheet hover:bg-linen disabled:opacity-30 text-ink font-medium transition-colors"
            >
              Next
            </button>
          </div>
        </div>
      </div>

      {picking && !isReadOnly && (
        <DateChoice issue={picking} onClose={() => closeOverlay('choice', () => setPicking(null))}
          onChoose={kind => {
            openEditor(picking, kind);
            setPicking(null);
          }} />
      )}

      {/* Add Coin Modal (When clicking an empty slot or adding another coin) */}
      {selectedEmptyIssue && (
        <AddCoinModal
          isOpen={!!selectedEmptyIssue}
          onClose={closeEditor}
          backLabel="Back to album"
          denomination={denomination}
          series={series}
          issue={selectedEmptyIssue}
          entryKind={special ? entryKind : 'date'}
          ownerId={ownerId}
          onCoinSaved={(newCoin) => {
            setCoins(prev => [...prev, newCoin]);
            onCollectionUpdated?.();
            if (newCoin?.facebook_status === 'ask_needed') {
              setFacebookPromptCoin(newCoin);
            }
          }}
        />
      )}

      {/* Edit Coin Modal */}
      {editingCoin && (
        <AddCoinModal
          isOpen={!!editingCoin}
          backLabel="Back to coin details"
          onClose={() => closeOverlay('edit', () => setEditingCoin(null))}
          denomination={denomination}
          series={series}
          issue={editingCoin.issue}
          ownerId={ownerId}
          editingCoin={editingCoin.coin}
          onCoinSaved={(updatedCoin) => {
            setCoins(prev => prev.map(c => (c.id === updatedCoin.id ? updatedCoin : c)));
            onCollectionUpdated?.();
            setSelectedCoinDetail({ coin: updatedCoin, issue: editingCoin.issue });
          }}
        />
      )}

      {/* Coin Detail Modal (When clicking a filled slot with 1 coin) */}
      {selectedCoinDetail && !editingCoin && (
        <CoinDetailModal
          viewerId={viewerId}
          backLabel={stack ? 'Back to stack' : 'Back to album'}
          isOpen={!!selectedCoinDetail}
          onClose={() => closeOverlay('detail', () => setSelectedCoinDetail(null))}
          coin={selectedCoinDetail.coin}
          denomination={denomination}
          series={series}
          issue={selectedCoinDetail.issue}
          isReadOnly={isReadOnly}
          onNavigateToUser={onViewUser}
          onEdit={() => {
            pushAlbumOverlay({ type: 'edit', coinId: selectedCoinDetail.coin.id, stackId: stack === 'series' ? 'series' : stack?.id });
            setEditingCoin(selectedCoinDetail);
          }}
          onDeleted={(deletedId) => {
            setCoins(prev => prev.filter(c => c.id !== deletedId));
            if (stackCoins.length <= 1) setStack(null);
            onCollectionUpdated?.();
          }}
        />
      )}

      {(choosingDate || showStack) && (
        <MultipleCoinsPickerModal
          key={choosingDate ? 'dates' : 'coins'}
          title={choosingDate ? 'Choose a date and mint' : (stack && stack !== 'series' ? stack.issue_name : 'All years')
            + ' · ' + stackCoins.length + (stackCoins.length === 1 ? ' coin' : ' coins')}
          seriesName={series.name}
          coins={stackCoins}
          dates={choosingDate ? issues : undefined}
          onClose={() => choosingDate
            ? closeOverlay('dates', () => setChoosingDate(false))
            : closeOverlay('stack', () => setStack(null))}
          onSelectDate={addToDate}
          onSelectCoin={coin => {
            const issue = issues.find(i => i.id === (coin.slot_id || coin.issue_id));
            if (issue) openDetail(coin, issue);
          }}
          onAdd={isReadOnly ? undefined : () => {
            if (stack && stack !== 'series') addToDate(stack);
              else {
                pushAlbumOverlay({ type: 'dates', stackId: 'series' });
                setChoosingDate(true);
              }
          }}
        />
      )}

      {/* Facebook Sharing Confirmation Prompt */}
      {facebookPromptCoin && (
        <FacebookSharingModal
          isOpen={!!facebookPromptCoin}
          onClose={() => setFacebookPromptCoin(null)}
          coin={facebookPromptCoin}
          userId={ownerId}
          onPosted={() => {
            // refresh data if needed
          }}
        />
      )}
    </div>
  );
};
