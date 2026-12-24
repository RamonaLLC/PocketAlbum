import React, { useState, useEffect } from 'react';
import { AlbumLayout, Denomination, CoinSeries } from '../types.ts';
import { fetchDenominations, fetchSeriesByDenomination, fetchSeriesById } from '../utils/api.ts';
import { CoinAlbum } from './CoinAlbum.tsx';
import { SeriesButton } from './SeriesButton';
import { Coins, Layers } from 'lucide-react';
import { albumRoute, goToCatalog, pushAlbumRoute, returnFromAlbumRoute, type SeriesCategory } from '../albumNavigation';
import { groupCommemorativeSeries } from '../commemorativeGroups';

interface CoinsExplorerProps {
  category: SeriesCategory;
  layout?: AlbumLayout;
  refreshKey?: number;
  photoMode?: boolean;
  ownerId?: string;
  userId?: string;
  isReadOnly?: boolean;
  viewerId?: string;
  onCollectionUpdated?: () => void;
  forceDenominationId?: string;
  categoryTitle?: string;
  categorySubtitle?: string;
}

export const CoinsExplorer: React.FC<CoinsExplorerProps> = ({
  category,
  layout,
  refreshKey,
  photoMode = false,
  ownerId,
  userId,
  isReadOnly = false,
  viewerId,
  onCollectionUpdated,
  forceDenominationId,
  categoryTitle,
  categorySubtitle
}) => {
  const effectiveOwnerId = ownerId || userId || '';
  const [denominations, setDenominations] = useState<Denomination[]>([]);
  const [selectedDenom, setSelectedDenom] = useState<Denomination | null>(null);
  const [seriesList, setSeriesList] = useState<CoinSeries[]>([]);
  const [selectedSeries, setSelectedSeries] = useState<CoinSeries | null>(null);
  const seriesListRef = React.useRef<HTMLDivElement>(null);
  const [loadingDenoms, setLoadingDenoms] = useState(true);
  const [loadingSeries, setLoadingSeries] = useState(false);

  function openAlbum(series: CoinSeries) {
    pushAlbumRoute({ page: 'album', category, seriesId: series.id, denominationId: selectedDenom?.id });
    setSelectedSeries(series);
  }

  useEffect(() => {
    let live = true;
    let revision = 0;
    const denomsRequest = fetchDenominations();
    const restore = async () => {
      const ticket = ++revision;
      const route = albumRoute();
      if (route?.category !== category || route.page === 'catalog') setSelectedSeries(null);
      try {
        const data = await denomsRequest;
        if (!live || ticket !== revision) return;
        const available = forceDenominationId ? data.filter(d => d.id === forceDenominationId)
          : data.filter(d => d.id !== 'denom_commem');
        setDenominations(available);
        const selected = available.find(d => d.id === (route?.category === category && route.page !== 'section' ? route.denominationId : undefined))
          ?? available.find(d => d.name === 'One Cent' || d.name === 'Cents') ?? available[0];
        if (selected) setSelectedDenom(selected);
        setLoadingDenoms(false);
        if (route?.category !== category || (route.page !== 'album' && route.page !== 'add')) return;
        const series = await fetchSeriesById(route.seriesId);
        if (!live || ticket !== revision || !series) return;
        const denom = available.find(d => d.id === series.denomination_id);
        if (denom) { setSelectedDenom(denom); setSelectedSeries(series); }
      } catch (err) {
        console.error('Failed to restore album navigation:', err);
        if (live) setLoadingDenoms(false);
      }
    };
    void restore();
    window.addEventListener('popstate', restore);
    return () => { live = false; window.removeEventListener('popstate', restore); };
  }, [category, forceDenominationId]);

  // When selected denomination changes, fetch its series
  useEffect(() => {
    if (!selectedDenom) return;
    setLoadingSeries(true);
    let live = true;
    fetchSeriesByDenomination(selectedDenom.id)
      .then(data => { if (live) setSeriesList(data); })
      .catch(err => console.error('Failed to fetch series:', err))
      .finally(() => { if (live) setLoadingSeries(false); });
    return () => { live = false; };
  }, [selectedDenom?.id]);

  // If a series is selected, show the interactive album!
  if (selectedSeries && selectedDenom) {
    return (
      <CoinAlbum
        key={selectedSeries.id}
        allowProof={category === 'coins'}
        layout={layout}
        refreshKey={refreshKey}
        viewerId={viewerId}
        series={selectedSeries}
        denomination={selectedDenom}
        ownerId={effectiveOwnerId}
        onCollectionUpdated={onCollectionUpdated}
        isReadOnly={isReadOnly}
        onBackToSeriesList={() => {
          if (returnFromAlbumRoute('album', selectedSeries.id, category)) return;
          goToCatalog(category, selectedDenom.id, true);
          setSelectedSeries(null);
          requestAnimationFrame(() => seriesListRef.current?.scrollIntoView({ block: 'start' }));
        }}
      />
    );
  }

  const renderSeries = (series: CoinSeries) => (
    <SeriesButton key={series.id} series={series} photoMode={category === 'coins' && photoMode}
      onOpen={() => openAlbum(series)} />
  );

  return (
    <div className="space-y-6">
      {/* Denominations: Bubble-style selection boxes (or Commemoratives header) */}
      <div className="denomination-picker bg-linen/50 border border-rule/45 rounded-2xl p-4 sm:p-6">
        <div className="series-heading flex items-center justify-between mb-4 flex-wrap gap-2">
          <div>
            <h2 className="text-xl sm:text-2xl font-serif font-semibold tracking-tight text-ink flex items-center gap-2">
              <Coins className="w-4 h-4 text-pine" />
              {categoryTitle || 'Denominations'}
            </h2>
            <p className="text-xs text-secondary mt-0.5">
              {categorySubtitle || 'Choose a denomination to browse its series.'}
            </p>
          </div>
          {selectedDenom && !forceDenominationId && (
            <span className="text-xs font-semibold px-3 py-1 bg-linen text-pine border border-rule/60 rounded-full shadow-sm">
              Active: {selectedDenom.name}
            </span>
          )}
        </div>

        {/* If this is NOT a forced single category like Commemoratives, display denomination selector */}
        {!forceDenominationId && (
          loadingDenoms ? (
            <div className="series-loading py-6 text-center text-xs text-secondary">Loading denominations...</div>
          ) : (
            <div className="flex flex-wrap gap-2 sm:gap-2.5">
              {denominations.map((denom) => {
                const isSelected = selectedDenom?.id === denom.id;
                return (
                  <button
                    key={denom.id}
                    onClick={() => { goToCatalog(category, denom.id, true); setSelectedDenom(denom); }}
                    className={`group relative px-3.5 py-2 rounded-xl border text-xs sm:text-sm font-semibold transition-all duration-200 flex items-center gap-2 shadow-sm ${
                      isSelected
                        ? 'bg-pine border-fir text-sheet shadow-pine/20 shadow-md font-bold scale-102'
                        : 'bg-sheet border-rule/50 text-ink hover:text-fir hover:border-rule hover:bg-wash'
                    }`}
                  >
                    <span
                      className={`w-5 h-5 rounded-full flex items-center justify-center text-[11px] font-bold border transition-colors ${
                        isSelected
                          ? 'bg-sheet text-pine border-brass'
                          : 'bg-linen text-secondary border-rule/60 group-hover:border-pine group-hover:text-fir'
                      }`}
                    >
                      {denom.icon_label || '$'}
                    </span>
                    <span>{denom.name}</span>
                  </button>
                );
              })}
            </div>
          )
        )}
      </div>

      {/* Series Grid belonging to the selected Denomination */}
      {selectedDenom && (
        <div ref={seriesListRef} className="space-y-4 scroll-mt-3">
          <div className="series-heading flex items-center justify-between gap-2">
            <div>
              <h3 className="text-base sm:text-lg font-serif font-bold text-ink flex items-center gap-2 tracking-wide">
                <Layers className="w-4 h-4 text-pine" />
                {selectedDenom.name} Series
              </h3>
              <p className="text-xs text-secondary">
                {category === 'coins' && photoMode ? 'Select a coin to open its album.' : 'Select a series to open its album.'}
              </p>
            </div>
            <span className="text-xs text-secondary font-medium bg-paper px-2.5 py-1 rounded-lg border border-rule/50">
              {seriesList.length} Series
            </span>
          </div>

          {loadingSeries ? (
            <div className="series-loading py-12 text-center text-xs text-secondary">
              <div className="inline-block w-6 h-6 border-2 border-pine border-t-transparent rounded-full animate-spin mb-2" />
              <p>Loading coin series...</p>
            </div>
          ) : seriesList.length === 0 ? (
            <div className="py-12 text-center text-secondary text-xs bg-sheet rounded-2xl border border-rule/40">
              No series found for this category.
            </div>
          ) : (
            <>
              {category === 'commemoratives' ? (
                <div className="space-y-5">
                  {groupCommemorativeSeries(seriesList).map(group => (
                    <section key={group.name} className="space-y-2">
                      <div className="series-heading"><h4 className="font-serif text-base font-semibold">{group.name}</h4></div>
                      <div className="series-grid">{group.series.map(renderSeries)}</div>
                    </section>
                  ))}
                </div>
              ) : (
                <div className={photoMode ? 'series-grid series-photos' : 'series-grid'}>
                  {seriesList.map(renderSeries)}
                </div>
              )}
              <a className="series-credits" href="/specimens/series/credits.txt" target="_blank" rel="noreferrer">
                Photo credits and references
              </a>
            </>
          )}
        </div>
      )}
    </div>
  );
};
