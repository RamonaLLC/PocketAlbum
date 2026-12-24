import React, { useEffect, useRef, useState } from 'react';
import { ChevronRight, Layers, Plus, X } from 'lucide-react';
import type { CoinIssue, CollectionItem } from '../types';
import { gradeLabel } from '../albumSlots';
import { varietyLabel } from '../varietyTypes';
import { CoinPhoto, coinPhotos, mintNames } from './CoinPhoto';

interface Props {
  title: string;
  seriesName: string;
  coins: CollectionItem[];
  dates?: CoinIssue[];
  onClose: () => void;
  onSelectCoin: (coin: CollectionItem) => void;
  onSelectDate: (issue: CoinIssue) => void;
  onAdd?: () => void;
}

export const MultipleCoinsPickerModal: React.FC<Props> = ({
  title, seriesName, coins, dates, onClose, onSelectCoin, onSelectDate, onAdd,
}) => {
  const dialog = useRef<HTMLDialogElement>(null);
  const [query, setQuery] = useState('');
  useEffect(() => {
    const el = dialog.current!;
    el.showModal();
    return () => el.close();
  }, []);
  const matches = dates?.filter(issue => {
    const label = [issue.year + '-' + (issue.mint || 'P'), issue.issue_name, issue.mint_facility_name].join(' ');
    return label.toLowerCase().includes(query.trim().toLowerCase());
  });

  return (
    <dialog ref={dialog} className="coin-stack-dialog" aria-labelledby="stack-title"
      onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="stack-panel">
        <div className="p-4 border-b border-rule/40">
          <div className="flex gap-3 justify-between items-start">
            <div>
              <p className="text-xs text-pine font-bold flex items-center gap-1.5"><Layers size={14} />{seriesName}</p>
              <h2 id="stack-title" className="font-serif font-bold text-xl mt-1">{title}</h2>
            </div>
            <button className="p-2 rounded-xl hover:bg-wash" aria-label={dates ? 'Close date picker' : 'Close stack'} onClick={onClose}>
              <X size={19} />
            </button>
          </div>
          {dates && <input autoFocus type="search" aria-label="Find a date or mint" placeholder="Find a date or mint"
            className="mt-3 w-full bg-sheet border border-rule rounded-xl px-3 py-2 text-sm"
            value={query} onChange={e => setQuery(e.target.value)} />}
        </div>
        <div className="p-3 space-y-2 overflow-y-auto overscroll-contain min-h-0">
          {matches ? (
            matches.length ? matches.map(issue => (
              <button key={issue.id} className="stack-row" onClick={() => onSelectDate(issue)}>
                <strong className="text-sm flex-1">{issue.issue_name}</strong>
                <ChevronRight size={16} />
              </button>
            )) : <p className="p-4 text-sm text-secondary">No matching dates or mints.</p>
          ) : coins.map((coin, index) => {
            const photos = coinPhotos(coin).length;
            const name = coin.error_name || (coin.entry_kind === 'variety' ? varietyLabel(coin) : '');
            const date = coin.year + (coin.mint && coin.mint !== 'P' ? '-' + coin.mint : '');
            const description = coin.issue_name?.replace(/^\d{4}(?:-[A-Z]{1,2}\b)?\s*(?:—\s*)?/, '')
              .replace(/^\((.*)\)$/, '$1');
            return (
              <button key={coin.id} className="stack-row" onClick={() => onSelectCoin(coin)}>
                <span aria-hidden="true" className="size-16 shrink-0 rounded-full overflow-hidden border border-rule/50">
                  <CoinPhoto coin={coin} className="w-full h-full object-cover" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2 flex-wrap">
                    <strong className="font-serif text-lg">{date}</strong>
                    <span className="text-xs font-bold text-pine bg-wash rounded-lg px-2 py-1">{gradeLabel(coin)}</span>
                  </span>
                  <span className="block text-sm font-semibold wrap-anywhere">{name || description || mintNames[coin.mint || 'P'] || seriesName}</span>
                  <span className="block text-xs text-secondary mt-1">
                    #{index + 1} · {photos ? photos + (photos === 1 ? ' photo' : ' photos') : 'No photo'}
                    {coin.certification_number && ' · Cert. ' + coin.certification_number}
                  </span>
                  {coin.notes && <span className="block text-xs italic text-secondary mt-1 truncate">{coin.notes}</span>}
                </span>
                <ChevronRight size={16} className="shrink-0 text-pine" />
              </button>
            );
          })}
        </div>
        {onAdd && !dates && (
          <div className="border-t border-rule/40 p-3">
            <button className="flex items-center justify-center gap-2 rounded-xl bg-pine text-sheet font-bold text-sm w-full py-3"
              onClick={onAdd}><Plus size={16} />Add another coin</button>
          </div>
        )}
      </div>
    </dialog>
  );
};
