import { varietyLabel } from '../varietyTypes';
import React, { useEffect, useRef, useState } from 'react';
import { CollectionItem, CoinIssue, CoinSeries, Denomination } from '../types.ts';
import { coinVote, deleteCoinItem } from '../utils/api.ts';
import { X, ArrowLeft, Edit3, Trash2, Scale, Rotate3D, Heart } from 'lucide-react';
import { ReportContent } from './CommunitySafety';
import { CoinComparisonModal } from './CoinComparisonModal.tsx';
import { CoinPhoto, coinPhotoEntries, mintNames, seriesTitle } from './CoinPhoto';

interface CoinDetailModalProps {
  isOpen: boolean;
  onClose: () => void;
  coin: CollectionItem;
  denomination?: Denomination;
  series?: CoinSeries;
  issue?: CoinIssue;
  onEdit?: () => void;
  onDeleted?: (deletedCoinId: string) => void;
  isReadOnly?: boolean;
  viewerId?: string;
  backLabel?: string;
  onNavigateToUser?: (userId: string) => void;
}

export const CoinDetailModal: React.FC<CoinDetailModalProps> = ({
  isOpen,
  onClose,
  coin,
  denomination,
  series,
  issue,
  onEdit,
  onDeleted,
  isReadOnly = false,
  viewerId,
  backLabel = 'Back to Collection',
  onNavigateToUser,
}) => {
  const [vote, setVote] = useState<Awaited<ReturnType<typeof coinVote>> | null>(null);
  const [voting, setVoting] = useState(false);
  const [voteError, setVoteError] = useState(false);
  useEffect(() => {
    if (!viewerId || !isOpen) return;
    let active = true;
    setVote(null);
    setVoteError(false);
    coinVote(coin.id, viewerId).then(result => { if (active) setVote(result); }).catch(() => {});
    return () => { active = false; };
  }, [coin.id, viewerId, isOpen]);

  async function toggleVote() {
    if (!viewerId || !vote?.canVote || voting) return;
    setVoting(true);
    setVoteError(false);
    try { setVote(await coinVote(coin.id, viewerId, true)); }
    catch { setVoteError(true); }
    finally { setVoting(false); }
  }

  const [photoIndex, setPhotoIndex] = useState(0);
  useEffect(() => { setPhotoIndex(0); }, [coin.id]);
  const dialog = useRef<HTMLDialogElement>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [isLightboxOpen, setIsLightboxOpen] = useState(false);
  const [isComparisonOpen, setIsComparisonOpen] = useState(false);

  useEffect(() => {
    const el = dialog.current;
    if (!el || !isOpen || isComparisonOpen) return;
    el.showModal();
    return () => el.close();
  }, [isOpen, isComparisonOpen]);

  if (!isOpen) return null;
  const entries = coinPhotoEntries(coin);
  const photos = entries.map(photo => photo.url);
  const current = entries[photoIndex] ?? entries[0];
  const currentPhoto = current?.url;
  const reference = current?.reference;
  const hasPair = entries.length === 2 && entries[0].kind === 'obverse' && entries[1].kind === 'reverse';

  const effectiveDenomName = denomination?.name || coin.denomination_name || coin.denomination?.name || 'United States Coinage';
  const effectiveSeriesName = series?.name || coin.series_name || coin.series?.name || 'Coin Series';
  const effectiveIssueName = issue?.issue_name || coin.issue_name || `${coin.year || ''} ${coin.mint || ''} ${effectiveSeriesName}`.trim();
  const effectiveYear = issue?.year || coin.year;
  const effectiveMint = issue?.mint || coin.mint || '';
  const metadata = issue ?? coin.issue ?? coin;
  const specs = [
    ['Mint', metadata.mint_facility_name || mintNames[effectiveMint] || effectiveMint || 'No mint mark'],
    ['Denomination', effectiveDenomName],
    ['Grading service', coin.tpg || 'Ungraded'],
    ['Grade', coin.grade || 'Raw'],
    ['Year', effectiveYear],
    coin.entry_kind === 'error' ? ['Error', coin.error_name] : ['Variety', varietyLabel(coin) || 'Normal strike'],
    ['Series', effectiveSeriesName],
    ['Certification #', coin.certification_number],
    ['Composition', metadata.composition],
    ['Weight', metadata.weight_grams ? metadata.weight_grams + ' g' : null],
    ['Diameter', metadata.diameter_mm ? metadata.diameter_mm + ' mm' : null],
    ['Mintage', metadata.mintage],
    ['Added', new Date(coin.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })],
  ].filter(([, value]) => value != null && value !== '');

  const handleDelete = async () => {
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await deleteCoinItem(coin.id);
      if (onDeleted) onDeleted(coin.id);
      onClose();
    } catch (err: any) {
      setDeleteError(err.message || 'Failed to delete coin');
      setIsDeleting(false);
    }
  };

  return (
    <>
      <dialog className="specimen-dialog" ref={dialog} aria-labelledby="specimen-name"
        onClick={e => { if (e.target === e.currentTarget) onClose(); }}
        onCancel={e => {
          e.preventDefault();
          if (isLightboxOpen) setIsLightboxOpen(false);
          else if (confirmDelete) setConfirmDelete(false);
          else onClose();
        }}>
        <div>
          <div className="specimen-bar">
            <button onClick={onClose} aria-label={backLabel} title={backLabel}><ArrowLeft /></button>
            <strong>Coin details</strong>
            <button aria-label="Close details" onClick={onClose}><X /></button>
          </div>
          <div className="specimen-body">
            <button className="coin-mount" disabled={!currentPhoto} aria-label="Enlarge photo"
              onClick={() => setIsLightboxOpen(true)}>
              <CoinPhoto coin={coin} src={currentPhoto} alt={effectiveIssueName} />
            </button>
            {photos.length > 1 && (
              <button className="flip-control" onClick={() => setPhotoIndex((photoIndex + 1) % photos.length)}>
                <Rotate3D size={17} />
                {hasPair ? (photoIndex === 0 ? 'Show reverse' : 'Show obverse')
                  : 'Next photo (' + (photoIndex + 1) + ' of ' + photos.length + ')'}
              </button>
            )}
            {photos.length > 2 && (
              <div className="mt-3 flex gap-2 flex-wrap justify-center">
                {photos.map((src,index) => (
                  <button key={index} onClick={() => setPhotoIndex(index)} aria-label={'Photo ' + (index + 1)}
                    aria-pressed={index === photoIndex} className="rounded-lg p-1 aria-pressed:ring-2 ring-pine">
                    <CoinPhoto coin={coin} src={src} className="size-10 object-cover rounded-md"/>
                  </button>
                ))}
              </div>
            )}
            <h1 id="specimen-name">{seriesTitle({ ...coin, series_name: effectiveSeriesName })}</h1>
            <p className="text-sm text-secondary">{effectiveIssueName}</p>
            {isReadOnly && <ReportContent kind="coin" id={coin.id} label="Report coin or photo" />}
            {vote && <div className="mt-4">
              <button type="button" className="flip-control aria-pressed:bg-pine aria-pressed:text-sheet"
                onClick={toggleVote} aria-pressed={vote.voted} disabled={!vote.canVote || voting}>
                <Heart size={16} fill={vote.voted ? 'currentColor' : 'none'} />
                {vote.canVote ? (vote.voted ? 'Voted · ' : 'Vote · ') : 'Daily votes · '}{vote.count}
              </button>
              <p className="mt-1 text-xs text-secondary">Coin of the day · Closes at 15:00 UTC</p>
              {voteError && <p role="alert">Couldn’t update your vote. Try again.</p>}
            </div>}
            <dl className="specimen-specs">
              {specs.map(([label, value]) => <div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}
            </dl>
            {coin.notes && <div className="w-full text-left mt-4">
              <h2 className="text-lg">Collector notes</h2>
              <p className="whitespace-pre-wrap text-sm wrap-anywhere">{coin.notes}</p>
            </div>}
            {reference && <a className="mt-4 text-sm underline text-pine" href={currentPhoto?.startsWith('/specimens/') ? '/specimens/series/credits.txt' : '/assets/coin-defaults/CREDITS.md'} target="_blank" rel="noreferrer">
              Representative photo · Credits
            </a>}
          </div>
          <div className="specimen-actions">
            {deleteError && <div role="alert" className="w-full text-rose-800">{deleteError}</div>}
            {confirmDelete && !isReadOnly ? (
              <>
                <span>Delete this coin?</span>
                <button disabled={isDeleting} className="text-rose-800" onClick={handleDelete}>{isDeleting ? 'Deleting…' : 'Yes, delete'}</button>
                <button disabled={isDeleting} onClick={() => setConfirmDelete(false)}>Cancel</button>
              </>
            ) : (
              <>
                <button onClick={() => setIsComparisonOpen(true)}><Scale />Compare</button>
                {!isReadOnly && onEdit && <button onClick={onEdit}><Edit3 />Edit</button>}
                {!isReadOnly && <button className="text-rose-800" onClick={() => setConfirmDelete(true)}><Trash2 />Delete</button>}
              </>
            )}
          </div>
        </div>
        {isLightboxOpen && <button autoFocus className="specimen-zoom" aria-label="Close enlarged photo" onClick={() => setIsLightboxOpen(false)}>
          <X className="absolute top-5 right-5" />
          <CoinPhoto coin={coin} src={currentPhoto} alt={effectiveIssueName} className="w-[min(88vw,76dvh)] max-h-[76dvh] object-contain" />
          <span>{effectiveIssueName} · {coin.tpg} {coin.grade || 'Raw'}</span>
        </button>}
      </dialog>

      {/* Coin Specimen Comparison Modal */}
      {isComparisonOpen && (
        <CoinComparisonModal
          isOpen={isComparisonOpen}
          onClose={() => setIsComparisonOpen(false)}
          baseCoin={coin}
          denomination={denomination}
          series={series}
          issue={issue}
          onNavigateToUser={(uid) => {
            setIsComparisonOpen(false);
            onClose();
            if (onNavigateToUser) onNavigateToUser(uid);
          }}
        />
      )}

    </>
  );
};
