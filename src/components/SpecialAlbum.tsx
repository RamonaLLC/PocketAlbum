import { varietyLabel } from '../varietyTypes';
import { gradeLabel, slotContents } from '../albumSlots';
import React, { useEffect, useRef } from 'react';
import { Layers, Plus, ScanSearch, X } from 'lucide-react';
import type { CoinIssue, CollectionItem } from '../types';
import { CoinPhoto } from './CoinPhoto';
import { dateLabel } from './AttributionFields';

export function DateChoice({ issue, onChoose, onClose }: {
  issue: CoinIssue;
  onChoose: (kind: 'variety' | 'error') => void;
  onClose: () => void;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const element = dialog.current!;
    element.showModal();
    return () => element.close();
  }, []);

  return (
    <dialog ref={dialog} className="date-choice" aria-labelledby="date-choice-title"
      onCancel={onClose} onClick={e => { if (e.target === e.currentTarget) onClose(); }}>
      <div className="relative p-5">
        <button aria-label="Cancel" onClick={onClose} className="absolute top-2 right-2 p-2 text-secondary">
          <X size={18} />
        </button>
        <p className="text-xs font-bold uppercase tracking-widest text-pine">Varieties + Errors</p>
        <h2 id="date-choice-title" className="font-serif text-xl font-bold mt-1 mb-4">Add a coin · {issue.issue_name}</h2>
        <div className="grid grid-cols-2 gap-3">
          <button onClick={() => onChoose('variety')}><Layers size={22} />Variety</button>
          <button onClick={() => onChoose('error')}><ScanSearch size={22} />Error</button>
        </div>
      </div>
    </dialog>
  );
}

export function AlbumSlots({ issues, coinsBySlot, seriesName, readOnly, stacked, onAdd, onOpen, onStack }: {
  issues: CoinIssue[];
  coinsBySlot: Map<string, CollectionItem[]>;
  seriesName: string;
  readOnly: boolean;
  stacked: boolean;
  onAdd: (issue: CoinIssue) => void;
  onOpen: (coin: CollectionItem, issue: CoinIssue) => void;
  onStack: (issue: CoinIssue) => void;
}) {
  return (
    <div className="relative grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-y-6 gap-x-3">
      {issues.map(issue => {
        const coins = coinsBySlot.get(issue.id) ?? [];
        const { displayed, isStack, showAddSlot, showAddButton } = slotContents(coins, stacked, readOnly);
        const date = dateLabel(issue);
        const addLabel = (coins.length ? 'Add another ' : 'Add ') + issue.issue_name;
        return (
          <React.Fragment key={issue.id}>
            {displayed.map((coin, index) => {
              const isError = coin.entry_kind === 'error';
              const special = isError || coin.entry_kind === 'variety';
              const name = isError ? coin.error_name : varietyLabel(coin);
              return (
                <div key={coin.id} className="flex flex-col items-center min-w-0">
                  <button className="special-slot w-full" onClick={() => isStack ? onStack(issue) : onOpen(coin, issue)}>
                    <span aria-hidden="true" className={'specimen-circle' + (isStack ? ' stacked' : '')}>
                      <CoinPhoto coin={coin} alt={issue.issue_name} className="w-full h-full object-cover" />
                    </span>
                    <strong>{special && !isStack ? date + ' · ' + name : issue.issue_name}</strong>
                    {isStack ? (
                      <span className="stack-count"><Layers size={13} />{coins.length} coins</span>
                    ) : special ? (
                      <>
                        <span className="text-secondary">{seriesName}</span>
                        <span className="specimen-kind">{isError ? 'Error' : 'Variety'}</span>
                      </>
                    ) : (
                      <span className="text-pine">{gradeLabel(coin)}{coins.length > 1 && ' · #' + (index + 1)}</span>
                    )}
                  </button>
                  {showAddButton && (
                    <button className="stack-add" aria-label={addLabel} onClick={() => onAdd(issue)}>
                      <Plus size={14} />Add another
                    </button>
                  )}
                </div>
              );
            })}
            {showAddSlot && (
              <button className="special-slot" disabled={readOnly} onClick={() => onAdd(issue)}
                aria-label={readOnly ? issue.issue_name : addLabel}>
                <span className="specimen-circle empty">{!readOnly && <Plus size={23} strokeWidth={1.6} />}</span>
                <strong>{issue.issue_name}</strong>
                {!!coins.length && <span className="text-pine">Add another</span>}
              </button>
            )}
          </React.Fragment>
        );
      })}
    </div>
  );
}

export function SeriesStack({ coins, onOpen, onAdd, readOnly }: {
  coins: CollectionItem[];
  onOpen: () => void;
  onAdd: () => void;
  readOnly: boolean;
}) {
  const cover = coins.find(coin => coin.main_photo) ?? coins[0];
  return (
    <div className="relative flex flex-col items-center pb-4 text-center">
      {cover ? (
        <button className="special-slot w-48" onClick={onOpen}>
          <span aria-hidden="true" className="specimen-circle stacked">
            <CoinPhoto coin={cover} alt="" className="w-full h-full object-cover" />
          </span>
          <span className="stack-count"><Layers size={14} />{coins.length} {coins.length === 1 ? 'coin' : 'coins'}</span>
          <strong>Open stack</strong>
        </button>
      ) : (
        <p className="text-sm text-secondary">No coins in this stack yet.</p>
      )}
      {!readOnly && (
        <button className="mt-4 bg-pine hover:bg-fir text-sheet flex items-center justify-center gap-1.5 rounded-xl px-5 py-2.5 text-sm font-bold"
          onClick={onAdd}><Plus size={16} />Add a coin</button>
      )}
    </div>
  );
}
