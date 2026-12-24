import React, { useState, useEffect } from 'react';
import { CollectionItem, CoinIssue, CoinSeries, Denomination } from '../types.ts';
import { fetchRecentlyAdded } from '../utils/api.ts';
import { CoinDetailModal } from './CoinDetailModal.tsx';
import { AddCoinModal } from './AddCoinModal.tsx';
import { ChevronDown, ChevronUp, Search, ShieldAlert, X } from 'lucide-react';
import { CoinPhoto, mintNames, seriesTitle } from './CoinPhoto';

interface RecentlyAddedSectionProps {
  totalCount: number;
  searching: boolean;
  onCloseSearch: () => void;
  onAdd?: () => void;
  userId: string;
  currentUserId?: string;
  isCollectionPrivate?: boolean;
  onCoinClick?: (coin: CollectionItem) => void;
  onCoinSaved?: (coin: CollectionItem) => void;
  onCoinDeleted?: (coinId: string) => void;
  onCollectionUpdated?: () => void;
  refreshKey?: number | string;
}

export const RecentlyAddedSection: React.FC<RecentlyAddedSectionProps> = ({
  searching, onCloseSearch, onAdd, totalCount,
  userId,
  currentUserId,
  isCollectionPrivate = false,
  onCoinClick,
  onCoinSaved,
  onCoinDeleted,
  onCollectionUpdated,
  refreshKey,
}) => {
  const [items, setItems] = useState<CollectionItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAll, setShowAll] = useState(false);
  const [query, setQuery] = useState('');
  useEffect(() => {
    if (!searching) setQuery('');
  }, [searching]);
  const [error, setError] = useState<string | null>(null);
  const [selectedCoinForDetail, setSelectedCoinForDetail] = useState<CollectionItem | null>(null);
  const [editingCoin, setEditingCoin] = useState<CollectionItem | null>(null);

  const isOwner = currentUserId === userId;
  const isBlocked = isCollectionPrivate && !isOwner;

  // Leave the initial gallery light, and request the rest only when needed.
  const byMintYear = searching || showAll;
  const limit = byMintYear ? Math.max(4, totalCount) : 4;
  useEffect(() => {
    if (isBlocked) return;
    let active = true;
    setLoading(true);
    setError(null);
    fetchRecentlyAdded(userId, limit, currentUserId)
      .then(data => { if (active) setItems(data); })
      .catch(err => { if (active) setError(err.message || 'Could not load coins.'); })
      .finally(() => { if (active) setLoading(false); });
    return () => { active = false; };
  }, [userId, currentUserId, isBlocked, limit, refreshKey]);

  const handleCardClick = (coin: CollectionItem) => {
    setSelectedCoinForDetail(coin);
    if (onCoinClick) {
      onCoinClick(coin);
    }
  };

  if (isBlocked) {
    return (
      <div className="rounded-2xl bg-sheet border border-rule/40 p-6 text-center shadow-xl shadow-ink/10 my-6">
        <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-paper border border-brass/40 flex items-center justify-center text-pine">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h3 className="font-serif text-base sm:text-lg text-ink tracking-wide">
          Private Collection
        </h3>
        <p className="text-xs sm:text-sm text-secondary mt-1 max-w-md mx-auto">
          This collector has marked their collection and acquisitions private.
        </p>
      </div>
    );
  }

  const normalize = (value: string) => value.toLowerCase().replace(/[-–]/g, ' ');
  const terms = searching ? normalize(query).trim().split(/\s+/) : [];
  const displayedItems = items.filter(coin => {
    const text = normalize([seriesTitle(coin), coin.series_name, coin.issue_name, coin.year, coin.mint,
      coin.denomination_name, coin.grade, coin.tpg, coin.variety_id, coin.variety_name, coin.error_name, mintNames[coin.mint || '']].join(' '));
    return terms.every(term => text.includes(term));
  });
  // Sort the filtered copy so closing search restores the latest additions.
  if (byMintYear) {
    displayedItems.sort((a, b) => (a.year ?? Infinity) - (b.year ?? Infinity));
  }

  // Helper fallback objects for editing
  const editingIssue: CoinIssue | null = editingCoin ? (editingCoin.issue || {
    id: editingCoin.issue_id,
    series_id: (editingCoin as any).series_id || '',
    year: editingCoin.year || 0,
    mint: editingCoin.mint || '',
    mint_mark: editingCoin.mint_mark || '',
    issue_name: editingCoin.issue_name || 'Specimen',
    composition: editingCoin.composition,
    weight_grams: (editingCoin as any).weight_grams,
    diameter_mm: (editingCoin as any).diameter_mm,
    mintage: (editingCoin as any).mintage,
    display_order: 0,
    active: 1,
  }) : null;

  const editingSeries: CoinSeries | null = editingCoin ? (editingCoin.series || {
    id: (editingCoin as any).series_id || '',
    denomination_id: (editingCoin as any).denomination_id || '',
    name: editingCoin.series_name || 'Coin Series',
    pcgs_reference_name: '',
    start_year: editingCoin.year || 0,
    end_year: editingCoin.year || 0,
    display_order: 0,
    active: 1,
  }) : null;

  const editingDenom: Denomination | null = editingCoin ? (editingCoin.denomination || {
    id: (editingCoin as any).denomination_id || '',
    name: editingCoin.denomination_name || 'United States Coinage',
    category: 'Coinage',
    display_order: 0,
    active: 1,
  }) : null;

  return (
    <section className="frontispiece" aria-labelledby="spread-title">
      <h2 id="spread-title">{searching ? 'Search collection' : showAll ? 'All coins' : 'Recently added'}</h2>
      {searching && (
        <div className="album-search">
          <Search size={18} />
          <input autoFocus type="search" placeholder="Name, year, mint or grade" aria-label="Search this album"
            value={query} onChange={e => setQuery(e.target.value)}
            onKeyDown={e => { if (e.key === 'Escape') onCloseSearch(); }} />
          <button aria-label="Done searching" onClick={onCloseSearch}><X size={18} /></button>
        </div>
      )}
      {loading ? (
        <div role="status" className="album-message">Opening album…</div>
      ) : error ? (
        <p role="alert" className="album-message text-red-800">{error}</p>
      ) : !displayedItems.length ? (
        <div className="album-message" role="status">
          <h2>{items.length ? 'No matching coins' : 'No coins yet'}</h2>
          {items.length ? <button onClick={() => setQuery('')}>Clear search</button>
            : onAdd && <button onClick={onAdd}>Add your first coin</button>}
        </div>
      ) : (
        <>
          <div className={!byMintYear && displayedItems.length === 4 ? 'plate-grid recent-spread' : 'plate-grid'}>
            {displayedItems.map(coin => {
              const date = coin.issue_name || [coin.year, coin.mint_mark].filter(Boolean).join('-');
              const name = seriesTitle(coin);
              return (
                <button key={coin.id} className="plate" onClick={() => handleCardClick(coin)}
                  aria-label={['View details for', date, name, coin.tpg, coin.grade].filter(Boolean).join(' ')}>
                  <span className="coin-mount"><CoinPhoto coin={coin} /></span>
                  <span className="plate-title">{name}</span>
                  <span className="plate-caption">
                    <span>{date.replace(/ Key Date$/i, '')}</span>
                    <span>{coin.grade || (coin.condition_type === 'raw' ? 'Raw' : 'Graded')}</span>
                  </span>
                </button>
              );
            })}
          </div>
          {totalCount > 4 && !searching && (
            <button className="show-coins" aria-expanded={showAll} onClick={() => setShowAll(!showAll)}>
              {showAll ? <>Show less <ChevronUp /></> : <>View all {totalCount} coins <ChevronDown /></>}
            </button>
          )}
        </>
      )}

      {/* Coin Detail Modal (When user clicks any recently added coin) */}
      {selectedCoinForDetail && (
        <CoinDetailModal
          viewerId={currentUserId}
          isOpen={!!selectedCoinForDetail}
          onClose={() => setSelectedCoinForDetail(null)}
          coin={selectedCoinForDetail}
          isReadOnly={!isOwner}
          backLabel="Back to Collection"
          onEdit={() => {
            setEditingCoin(selectedCoinForDetail);
            setSelectedCoinForDetail(null);
          }}
          onDeleted={(deletedId) => {
            setItems(prev => prev.filter(c => c.id !== deletedId));
            setSelectedCoinForDetail(null);
            if (onCoinDeleted) onCoinDeleted(deletedId);
            if (onCollectionUpdated) onCollectionUpdated();
          }}
        />
      )}

      {/* Add / Edit Coin Modal if owner chooses to edit from detail view */}
      {editingCoin && editingIssue && editingSeries && editingDenom && (
        <AddCoinModal
          isOpen={!!editingCoin}
          onClose={() => setEditingCoin(null)}
          denomination={editingDenom}
          series={editingSeries}
          issue={editingIssue}
          ownerId={userId}
          editingCoin={editingCoin}
          onCoinSaved={(updatedCoin) => {
            setItems(prev => prev.map(c => (c.id === updatedCoin.id ? { ...c, ...updatedCoin } : c)));
            setEditingCoin(null);
            if (onCoinSaved) onCoinSaved(updatedCoin);
            if (onCollectionUpdated) onCollectionUpdated();
          }}
        />
      )}
    </section>
  );
};
