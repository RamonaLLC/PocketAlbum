import { varietyLabel } from '../varietyTypes';
import { CoinPhoto } from './CoinPhoto';
import React, { useState, useEffect } from 'react';
import {
  X,
  ArrowLeft,
  Columns,
  Grid,
  Award,
  ShieldCheck,
  Calendar,
  Layers,
  FileText,
  User,
  ZoomIn,
  RotateCcw,
  CheckCircle2,
  ExternalLink,
  Info,
  Scale
} from 'lucide-react';
import { CollectionItem, CoinIssue, CoinSeries, Denomination, ComparisonSpecimen } from '../types.ts';
import { fetchCoinComparisons, getCoinNameCategory, normalizeGrade, getGradeDesignation } from '../utils/coinComparison.ts';

interface CoinComparisonModalProps {
  isOpen: boolean;
  onClose: () => void;
  baseCoin: CollectionItem;
  denomination?: Denomination;
  series?: CoinSeries;
  issue?: CoinIssue;
  onNavigateToUser?: (userId: string) => void;
}

export const CoinComparisonModal: React.FC<CoinComparisonModalProps> = ({
  isOpen,
  onClose,
  baseCoin,
  denomination,
  series,
  issue,
  onNavigateToUser
}) => {
  const [viewMode, setViewMode] = useState<'side-by-side' | 'grid'>('side-by-side');
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [error, setError] = useState<string | null>(null);
  const [matchingCoins, setMatchingCoins] = useState<ComparisonSpecimen[]>([]);
  const [selectedComparisonIndex, setSelectedComparisonIndex] = useState<number>(0);
  const [lightboxPhoto, setLightboxPhoto] = useState<{ coin: CollectionItem | ComparisonSpecimen; title: string; subtitle: string } | null>(null);

  // Derive normalized category and grade
  const effectiveSeriesName = series?.name || baseCoin.series_name || baseCoin.series?.name || '';
  const effectiveDenomName = denomination?.name || baseCoin.denomination_name || baseCoin.denomination?.name || '';
  const category = getCoinNameCategory(effectiveSeriesName, effectiveDenomName);
  const rawGrade = baseCoin.grade || (baseCoin.condition_type === 'raw' ? 'Raw Uncertified' : 'MS 65');
  const normalizedGradeVal = normalizeGrade(baseCoin.grade) || rawGrade;
  const baseDesignation = getGradeDesignation(baseCoin.grade);

  const baseIssueName = issue?.issue_name || baseCoin.issue_name || `${baseCoin.year || ''} ${baseCoin.mint || ''} ${effectiveSeriesName}`.trim();
  const baseYear = issue?.year || baseCoin.year;
  const baseMint = issue?.mint || baseCoin.mint || 'P';
  const baseMintFacility = issue?.mint_facility_name || (
    baseMint === 'D' ? 'Denver Mint (D)' :
    baseMint === 'S' ? 'San Francisco Mint (S)' :
    baseMint === 'CC' ? 'Carson City Mint (CC)' :
    baseMint === 'O' ? 'New Orleans Mint (O)' :
    baseMint === 'W' ? 'West Point Mint (W)' :
    'Philadelphia Mint (No Mint Mark)'
  );

  useEffect(() => {
    if (isOpen) {
      loadComparisons();
    }
  }, [isOpen, baseCoin.id, normalizedGradeVal, category]);

  const loadComparisons = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await fetchCoinComparisons({
        grade: normalizedGradeVal,
        coin_name_category: category,
        series_id: series?.id || baseCoin.issue?.series_id,
        exclude_coin_id: baseCoin.id
      });
      // Filter out base coin if present in list
      const others = data.coins.filter(c => c.id !== baseCoin.id);
      setMatchingCoins(others);
      setSelectedComparisonIndex(0);
    } catch (err: any) {
      console.error('Error fetching coin comparisons:', err);
      setError(err.message || 'Failed to fetch coin comparisons');
    } finally {
      setIsLoading(false);
    }
  };

  if (!isOpen) return null;

  const currentComparison = matchingCoins[selectedComparisonIndex] || null;

  return (
    <>
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/55 backdrop-blur-sm p-2 sm:p-4 overflow-y-auto">
        <div className="bg-paper border border-rule/80 rounded-2xl max-w-5xl w-full shadow-2xl overflow-hidden my-4 sm:my-6 flex flex-col max-h-[92vh] animate-in fade-in zoom-in-95 duration-200">
          
          {/* Header */}
          <div className="bg-sheet border-b border-rule/50 px-4 sm:px-6 py-3.5 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={onClose}
                className="p-1.5 rounded-lg text-secondary hover:text-pine hover:bg-wash transition-colors cursor-pointer shrink-0"
                title="Back to Coin Details"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap text-xs text-secondary">
                  <span className="font-serif font-bold text-pine uppercase tracking-wider">
                    Numismatic Specimen Comparison
                  </span>
                  <span aria-hidden="true" className="text-secondary">&bull;</span>
                  <span>Category: <strong className="text-ink">{category}</strong></span>
                  <span aria-hidden="true" className="text-secondary">&bull;</span>
                  <span>Locked Grade: <strong className="text-fir font-mono">{normalizedGradeVal}</strong></span>
                </div>
                <h2 className="text-base sm:text-lg font-serif font-bold text-ink truncate mt-0.5">
                  Comparing {normalizedGradeVal} {category}s Across Community Albums
                </h2>
              </div>
            </div>

            {/* View Mode Toggle & Close */}
            <div className="flex items-center gap-2 shrink-0">
              <div className="hidden sm:flex items-center p-0.5 bg-sheet border border-rule/60 rounded-xl">
                <button
                  type="button"
                  onClick={() => setViewMode('side-by-side')}
                  className={`px-2.5 py-1 text-xs font-serif font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                    viewMode === 'side-by-side'
                      ? 'bg-pine text-sheet shadow'
                      : 'text-secondary hover:text-ink'
                  }`}
                >
                  <Columns className="w-3.5 h-3.5" />
                  Side-by-Side
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('grid')}
                  className={`px-2.5 py-1 text-xs font-serif font-semibold rounded-lg transition-all flex items-center gap-1.5 cursor-pointer ${
                    viewMode === 'grid'
                      ? 'bg-pine text-sheet shadow'
                      : 'text-secondary hover:text-ink'
                  }`}
                >
                  <Grid className="w-3.5 h-3.5" />
                  All Matches ({matchingCoins.length})
                </button>
              </div>

              <button
                onClick={onClose}
                className="text-secondary hover:text-ink p-1.5 rounded-lg hover:bg-wash transition-colors cursor-pointer"
                title="Close Comparison"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
          </div>

          {/* Subheader / Verification Guard */}
          <div className="px-4 sm:px-6 py-2 bg-sheet border-b border-rule/30 flex items-center justify-between text-[11px] text-secondary shrink-0">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-3.5 h-3.5 text-emerald-800 shrink-0" />
              <span>
                Verified Rule: Only comparing coins with identical grade <strong className="text-fir font-mono">{normalizedGradeVal}</strong> in the <strong className="text-ink">{category}</strong> category.
              </span>
            </div>
            <div className="hidden md:block">
              {matchingCoins.length} matching {category} {matchingCoins.length === 1 ? 'specimen' : 'specimens'} in community
            </div>
          </div>

          {/* Scrollable Content Body */}
          <div className="p-4 sm:p-6 overflow-y-auto flex-1 space-y-6 scrollbar-thin">
            {isLoading ? (
              <div className="py-16 flex flex-col items-center justify-center space-y-3 text-center">
                <RotateCcw className="w-7 h-7 text-pine animate-spin" />
                <p className="font-serif text-sm text-ink">Searching community albums for {normalizedGradeVal} {category}s...</p>
              </div>
            ) : error ? (
              <div className="p-4 bg-rose-100/40 border border-rose-400 rounded-xl text-center text-xs text-rose-800">
                {error}
              </div>
            ) : matchingCoins.length === 0 ? (
              /* No matching community coins empty state */
              <div className="py-12 px-4 text-center max-w-md mx-auto space-y-4">
                <div className="w-14 h-14 rounded-2xl bg-wash border border-rule/60 flex items-center justify-center mx-auto text-pine">
                  <Scale className="w-7 h-7" />
                </div>
                <div className="space-y-1">
                  <h3 className="font-serif font-bold text-base text-ink">
                    No Other {normalizedGradeVal} {category}s Found
                  </h3>
                  <p className="text-xs text-secondary leading-relaxed">
                    You currently have the only cataloged <strong className="text-fir">{normalizedGradeVal} {category}</strong> specimen in PocketAlbum!
                  </p>
                </div>
                <div className="p-3.5 bg-sheet border border-rule/40 rounded-xl text-left text-xs text-ink space-y-1.5">
                  <div className="flex items-center gap-2 font-bold text-pine">
                    <Info className="w-4 h-4" /> Comparison Rule:
                  </div>
                  <p className="text-[11px] text-secondary">
                    PocketAlbum strictly compares coins of the <strong>exact same grade ({normalizedGradeVal})</strong> and <strong>name category ({category})</strong> to ensure authentic numismatic evaluation.
                  </p>
                  <p className="text-[11px] text-secondary">
                    As you or other collectors add more {category}s graded {normalizedGradeVal}, they will appear here side-by-side automatically.
                  </p>
                </div>
              </div>
            ) : viewMode === 'side-by-side' ? (
              /* SIDE-BY-SIDE DUAL SPECIMEN INSPECTOR */
              <div className="space-y-6">
                
                {/* Community Specimen Carousel / Selector */}
                {matchingCoins.length > 1 && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-serif font-bold text-pine">
                        Select Comparison Specimen ({matchingCoins.length} Available):
                      </span>
                      <span className="text-[11px] text-secondary">
                        Click any specimen to inspect side-by-side
                      </span>
                    </div>

                    <div className="flex gap-2.5 overflow-x-auto pb-2 scrollbar-thin">
                      {matchingCoins.map((spec, idx) => (
                        <button
                          key={spec.id}
                          type="button"
                          onClick={() => setSelectedComparisonIndex(idx)}
                          className={`p-2 rounded-xl border text-left shrink-0 transition-all flex items-center gap-2.5 cursor-pointer ${
                            selectedComparisonIndex === idx
                              ? 'bg-wash border-pine shadow-lg shadow-pine/20 scale-102'
                              : 'bg-sheet border-rule/50 hover:border-rule opacity-80 hover:opacity-100'
                          }`}
                        >
                          <CoinPhoto coin={spec}
                            alt=""
                            className="w-10 h-10 rounded-lg object-cover border border-rule"
                          />
                          <div className="min-w-0 pr-1">
                            <div className="font-bold text-xs text-ink truncate max-w-[130px]">
                              {spec.issue_name}
                            </div>
                            <div className="text-[10px] text-secondary truncate">
                              @{spec.owner_username} &bull; <span className="text-fir font-semibold">{spec.grade}</span>
                            </div>
                          </div>
                        </button>
                      ))}
                    </div>
                  </div>
                )}

                {/* Dual Specimen Cards (Side-by-Side) */}
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 sm:gap-6">
                  
                  {/* LEFT: Current Coin Specimen */}
                  <div className="bg-sheet border-2 border-rule/70 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
                    <div className="flex items-center justify-between border-b border-rule/50 pb-2.5">
                      <div>
                        <span className="text-[10px] font-serif font-bold uppercase tracking-wider text-pine block">
                          Base Specimen (Active Album)
                        </span>
                        <h3 className="font-serif font-bold text-base text-ink truncate">
                          {baseIssueName}
                        </h3>
                      </div>
                      <div className="text-right">
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-pine/10 border border-pine/40 text-fir font-bold text-xs">
                          <Award className="w-3.5 h-3.5 text-pine" />
                          {baseCoin.tpg || 'TPG'} {normalizedGradeVal}
                          {baseDesignation ? ` ${baseDesignation}` : ''}
                        </span>
                      </div>
                    </div>

                    {/* Image Specimen Container */}
                    <div
                      onClick={() => setLightboxPhoto({
                        coin: baseCoin,
                        title: `${baseIssueName} (${normalizedGradeVal})`,
                        subtitle: `Active Album Specimen • Cert #${baseCoin.certification_number || 'N/A'}`
                      })}
                      className="group relative aspect-square w-full rounded-xl overflow-hidden bg-sheet border border-rule shadow-inner flex items-center justify-center cursor-pointer"
                    >
                      <CoinPhoto coin={baseCoin}
                        alt={baseIssueName}
                        className="w-full h-full object-cover group-hover:scale-105 transition-all duration-300"
                      />
                      <div className="absolute bottom-2.5 right-2.5 bg-black/75 backdrop-blur-sm text-sheet px-2 py-1 rounded-lg border border-rule/60 opacity-80 group-hover:opacity-100 transition-opacity flex items-center gap-1 text-[11px] font-serif">
                        <ZoomIn className="w-3 h-3" /> Enlarge
                      </div>
                    </div>

                    {/* Left Spec Details */}
                    <div className="space-y-2 text-xs divide-y divide-rule/30 pt-1">
                      <div className="flex justify-between py-1">
                        <span className="text-secondary">Issue / Year:</span>
                        <span className="font-serif font-bold text-ink">{baseYear} ({baseMintFacility})</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-secondary">Grading Service:</span>
                        <span className="font-serif font-semibold text-ink">{baseCoin.tpg || 'Uncertified / Raw'}</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-secondary">Certification #:</span>
                        <span className="font-mono text-ink">{baseCoin.certification_number || 'N/A'}</span>
                      </div>
                      <div className="flex justify-between py-1">
                        <span className="text-secondary">{baseCoin.error_name ? 'Error' : 'Variety'}</span>
                        <span className="font-semibold text-ink">{baseCoin.error_name || varietyLabel(baseCoin) || 'Normal Strike'}</span>
                      </div>
                      {baseCoin.notes && (
                        <div className="pt-2 text-[11px] text-ink italic">
                          "{baseCoin.notes}"
                        </div>
                      )}
                    </div>
                  </div>

                  {/* RIGHT: Selected Comparison Coin Specimen */}
                  {currentComparison && (
                    <div className="bg-sheet border-2 border-pine/70 rounded-2xl p-4 sm:p-5 space-y-4 shadow-xl">
                      <div className="flex items-center justify-between border-b border-rule/50 pb-2.5">
                        <div className="min-w-0 pr-2">
                          <span className="text-[10px] font-serif font-bold uppercase tracking-wider text-pine block">
                            Comparison Specimen ({selectedComparisonIndex + 1} of {matchingCoins.length})
                          </span>
                          <h3 className="font-serif font-bold text-base text-ink truncate">
                            {currentComparison.issue_name}
                          </h3>
                        </div>
                        <div className="text-right shrink-0">
                          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-lg bg-pine/10 border border-pine/40 text-fir font-bold text-xs">
                            <Award className="w-3.5 h-3.5 text-pine" />
                            {currentComparison.tpg || 'TPG'} {currentComparison.grade}
                          </span>
                        </div>
                      </div>

                      {/* Image Specimen Container */}
                      <div
                        onClick={() => setLightboxPhoto({
                          coin: currentComparison,
                          title: `${currentComparison.issue_name} (${currentComparison.grade})`,
                          subtitle: `Owner: @${currentComparison.owner_username} • Cert #${currentComparison.certification_number || 'N/A'}`
                        })}
                        className="group relative aspect-square w-full rounded-xl overflow-hidden bg-sheet border border-rule shadow-inner flex items-center justify-center cursor-pointer"
                      >
                        <CoinPhoto coin={currentComparison}
                          alt={currentComparison.issue_name}
                          className="w-full h-full object-cover group-hover:scale-105 transition-all duration-300"
                        />
                        <div className="absolute bottom-2.5 right-2.5 bg-black/75 backdrop-blur-sm text-sheet px-2 py-1 rounded-lg border border-rule/60 opacity-80 group-hover:opacity-100 transition-opacity flex items-center gap-1 text-[11px] font-serif">
                          <ZoomIn className="w-3 h-3" /> Enlarge
                        </div>
                      </div>

                      {/* Right Spec Details */}
                      <div className="space-y-2 text-xs divide-y divide-rule/30 pt-1">
                        <div className="flex justify-between py-1 items-center">
                          <span className="text-secondary">Collector / Album:</span>
                          <div className="flex items-center gap-1.5 font-bold text-ink">
                            {currentComparison.owner_photo && (
                              <img src={currentComparison.owner_photo} alt="" className="w-4 h-4 rounded-full object-cover border border-pine" />
                            )}
                            <span>@{currentComparison.owner_username}</span>
                            {onNavigateToUser && (
                              <button
                                type="button"
                                onClick={() => {
                                  onNavigateToUser(currentComparison.owner_id);
                                  onClose();
                                }}
                                className="text-[10px] text-pine hover:underline flex items-center gap-0.5 cursor-pointer ml-1"
                              >
                                View Album <ExternalLink className="w-2.5 h-2.5" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-secondary">Issue / Year:</span>
                          <span className="font-serif font-bold text-ink">{currentComparison.year} ({currentComparison.mint || 'P'})</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-secondary">Grading Service:</span>
                          <span className="font-serif font-semibold text-ink">{currentComparison.tpg || 'Uncertified'}</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-secondary">Certification #:</span>
                          <span className="font-mono text-ink">{currentComparison.certification_number || 'N/A'}</span>
                        </div>
                        <div className="flex justify-between py-1">
                          <span className="text-secondary">{currentComparison.error_name ? 'Error' : 'Variety'}</span>
                          <span className="font-semibold text-ink">{currentComparison.error_name || varietyLabel(currentComparison) || 'Normal Strike'}</span>
                        </div>
                        {currentComparison.notes && (
                          <div className="pt-2 text-[11px] text-ink italic">
                            "{currentComparison.notes}"
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </div>

                {/* Direct Spec-by-Spec Comparison Table */}
                {currentComparison && (
                  <div className="bg-sheet border border-rule/60 rounded-xl overflow-hidden shadow-lg">
                    <div className="px-4 py-2.5 bg-paper border-b border-rule/50 flex items-center justify-between text-xs font-serif font-bold text-pine">
                      <span>Side-by-Side Numismatic Metric Comparison</span>
                      <span className="text-[11px] font-sans font-normal text-secondary">Grade: {normalizedGradeVal}</span>
                    </div>

                    <div className="divide-y divide-rule/30 text-xs">
                      {/* Metric 1: Collector */}
                      <div className="grid grid-cols-12 p-3">
                        <span className="col-span-4 text-secondary font-semibold">Collector</span>
                        <span className="col-span-4 font-serif font-bold text-ink">You / Active Album</span>
                        <span className="col-span-4 font-serif font-bold text-pine">@{currentComparison.owner_username}</span>
                      </div>

                      {/* Metric 2: Issue / Date */}
                      <div className="grid grid-cols-12 p-3 bg-sheet/50">
                        <span className="col-span-4 text-secondary font-semibold">Issue &amp; Date</span>
                        <span className="col-span-4 font-serif text-ink">{baseIssueName}</span>
                        <span className="col-span-4 font-serif text-ink">{currentComparison.issue_name}</span>
                      </div>

                      {/* Metric 3: Grade Match */}
                      <div className="grid grid-cols-12 p-3">
                        <span className="col-span-4 text-secondary font-semibold">Grade Certification</span>
                        <span className="col-span-4 font-mono font-bold text-fir">
                          {baseCoin.tpg} {baseCoin.grade || normalizedGradeVal}
                        </span>
                        <span className="col-span-4 font-mono font-bold text-fir">
                          {currentComparison.tpg} {currentComparison.grade}
                        </span>
                      </div>

                      {/* Metric 4: Cert # */}
                      <div className="grid grid-cols-12 p-3 bg-sheet/50">
                        <span className="col-span-4 text-secondary font-semibold">Certification #</span>
                        <span className="col-span-4 font-mono text-secondary">{baseCoin.certification_number || 'None'}</span>
                        <span className="col-span-4 font-mono text-secondary">{currentComparison.certification_number || 'None'}</span>
                      </div>

                      {/* Metric 5: Mint Location */}
                      <div className="grid grid-cols-12 p-3">
                        <span className="col-span-4 text-secondary font-semibold">Mint Location</span>
                        <span className="col-span-4 text-ink">{baseMintFacility}</span>
                        <span className="col-span-4 text-ink">{currentComparison.mint_facility_name || `${currentComparison.mint || 'P'} Mint`}</span>
                      </div>

                      {/* Metric 6: Strike / Variety */}
                      <div className="grid grid-cols-12 p-3 bg-sheet/50">
                        <span className="col-span-4 text-secondary font-semibold">Variety / Error</span>
                        <span className="col-span-4 text-ink">{baseCoin.error_name || varietyLabel(baseCoin) || 'Normal Strike'}</span>
                        <span className="col-span-4 text-ink">{currentComparison.error_name || varietyLabel(currentComparison) || 'Normal Strike'}</span>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            ) : (
              /* GRID GALLERY VIEW */
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-secondary">
                  <span>Showing all {matchingCoins.length} verified {normalizedGradeVal} {category}s</span>
                  <span className="text-[11px]">Click any card to select for side-by-side inspection</span>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4">
                  {matchingCoins.map((spec, idx) => (
                    <div
                      key={spec.id}
                      className="p-4 bg-sheet border border-rule/70 hover:border-pine rounded-2xl space-y-3 transition-all shadow-md group"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-serif font-bold text-ink truncate">
                          {spec.issue_name}
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-pine/10 border border-pine/40 text-fir font-bold text-[11px]">
                          {spec.grade}
                        </span>
                      </div>

                      <div
                        onClick={() => {
                          setSelectedComparisonIndex(idx);
                          setViewMode('side-by-side');
                        }}
                        className="relative aspect-square w-full rounded-xl overflow-hidden bg-sheet border border-rule cursor-pointer"
                      >
                        <CoinPhoto coin={spec}
                          alt=""
                          className="w-full h-full object-cover group-hover:scale-105 transition-all duration-300"
                        />
                      </div>

                      <div className="text-xs space-y-1 pt-1 border-t border-rule/30">
                        <div className="flex items-center justify-between text-secondary">
                          <span>Collector:</span>
                          <span className="font-semibold text-ink">@{spec.owner_username}</span>
                        </div>
                        <div className="flex items-center justify-between text-secondary">
                          <span>Grading Service:</span>
                          <span className="font-semibold text-ink">{spec.tpg || 'Raw'}</span>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => {
                          setSelectedComparisonIndex(idx);
                          setViewMode('side-by-side');
                        }}
                        className="w-full py-1.5 text-xs font-serif font-bold bg-linen hover:bg-wash border border-rule text-pine rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                      >
                        <Columns className="w-3.5 h-3.5" />
                        Inspect Side-by-Side
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Modal Footer */}
          <div className="bg-sheet border-t border-rule/40 px-4 sm:px-6 py-3 flex items-center justify-between shrink-0">
            <span className="text-[11px] text-secondary hidden sm:inline">
              PocketAlbum High-Resolution Numismatic Comparison Suite
            </span>
            <button
              onClick={onClose}
              className="px-4 py-2 text-xs font-serif font-semibold text-ink hover:text-ink hover:bg-wash rounded-lg transition-colors cursor-pointer ml-auto"
            >
              Close Comparison
            </button>
          </div>
        </div>
      </div>

      {/* Lightbox for Zoomed High-Resolution Inspection */}
      {lightboxPhoto && (
        <div
          className="fixed inset-0 z-60 flex items-center justify-center bg-scrim/55 backdrop-blur-sm p-4 animate-in fade-in duration-200"
          onClick={() => setLightboxPhoto(null)}
        >
          <button
            onClick={() => setLightboxPhoto(null)}
            className="absolute top-4 right-4 text-ink hover:text-pine p-2 rounded-full bg-paper/80 border border-rule/60 hover:bg-wash transition-colors cursor-pointer"
            title="Close Lightbox"
          >
            <X className="w-6 h-6" />
          </button>
          <div className="max-w-4xl max-h-[90vh] flex flex-col items-center gap-3">
            <div onClick={e => e.stopPropagation()}>
              <CoinPhoto coin={lightboxPhoto.coin} alt={lightboxPhoto.title}
                className="w-[min(84vw,70dvh)] aspect-square object-contain rounded-xl" />
            </div>
            <div className="text-center bg-paper rounded-xl px-4 py-2" onClick={(e) => e.stopPropagation()}>
              <h3 className="font-serif text-lg font-bold text-ink">
                {lightboxPhoto.title}
              </h3>
              <p className="text-xs text-pine">
                {lightboxPhoto.subtitle}
              </p>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
