import { AttributionFields, dateLabel } from './AttributionFields';
import { type Attribution, attributionPayload, editAttribution } from '../varietyTypes';
import React, { useState, useEffect } from 'react';
import { CoinIssue, CoinSeries, Denomination, EntryKind, CollectionItem } from '../types.ts';
import { addCoinItem, updateCoinItem } from '../utils/api.ts';
import { imagePayload, storedCoinImages, type CoinImage } from '../coinPhotoSlots';
import { CoinPhotoFields } from './CoinPhotoFields';
import { X, Award, Sparkles, ChevronLeft } from 'lucide-react';

interface AddCoinModalProps {
  isOpen: boolean;
  onClose: () => void;
  denomination: Denomination;
  series: CoinSeries;
  issue: CoinIssue;
  ownerId: string;
  onCoinSaved: (savedCoin: CollectionItem) => void;
  entryKind?: EntryKind;
  editingCoin?: CollectionItem | null;
  backLabel?: string;
}

export const AddCoinModal: React.FC<AddCoinModalProps> = ({
  isOpen,
  onClose,
  denomination,
  series,
  issue,
  ownerId,
  onCoinSaved,
  editingCoin,
  backLabel,
  entryKind = 'date',
}) => {
  const [conditionType, setConditionType] = useState<'raw' | 'graded'>('graded');
  const [tpg, setTpg] = useState<string>('PCGS');
  const [grade, setGrade] = useState<string>('MS-64');
  const [certNumber, setCertNumber] = useState<string>('');
  const [entry, setEntry] = useState<Attribution>({ entry_kind: editingCoin?.entry_kind ?? entryKind });
  const [notes, setNotes] = useState<string>('');
  const [images, setImages] = useState<CoinImage[]>([]);
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Initialize or reset form state
  useEffect(() => {
    if (!isOpen) return;

    setError(null);

    setEntry(editingCoin ? editAttribution(editingCoin) : { entry_kind: entryKind });
    if (editingCoin) {
      setConditionType(editingCoin.condition_type);
      setTpg(editingCoin.tpg || 'PCGS');
      setGrade(editingCoin.grade || '');
      setCertNumber(editingCoin.certification_number || '');
      setNotes(editingCoin.notes || '');
      setImages(storedCoinImages(editingCoin));
    } else {
      setConditionType('graded');
      setTpg('PCGS');
      setGrade('MS-64');
      setCertNumber('');
      setNotes('');
      setImages([]);
    }
  }, [isOpen, issue.id, editingCoin, entryKind, series.name, denomination.name]);

  if (!isOpen) return null;

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);

    try {
      const coinPayload = {
        owner_id: ownerId,
        issue_id: issue.id,
        ...attributionPayload(entry),
        condition_type: conditionType,
        tpg: conditionType === 'graded' ? tpg : undefined,
        grade: conditionType === 'graded' ? grade.trim() : undefined,
        certification_number: conditionType === 'graded' ? certNumber.trim() : undefined,
        notes: notes.trim(),
        ...imagePayload(images),
      };

      let saved: CollectionItem;
      if (editingCoin) {
        saved = await updateCoinItem(editingCoin.id, coinPayload);
      } else {
        saved = await addCoinItem(coinPayload);
      }

      onCoinSaved(saved);
      onClose();
    } catch (err: any) {
      setError(err.message || 'Failed to save coin');
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/55 backdrop-blur-sm p-4 overflow-y-auto">
      <div role="dialog" aria-modal="true" aria-label={editingCoin ? 'Edit coin' : 'Add coin'} className="bg-paper border border-rule/60 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden max-h-[calc(100dvh-2rem)] flex flex-col">
        {/* Vintage Numismatic Header */}
        <div className="shrink-0 bg-sheet border-b border-rule/40 px-4 sm:px-6 py-4 flex items-center justify-between">
          <div>
            {backLabel && <button type="button" onClick={onClose}
              className="mb-2 inline-flex items-center gap-1 text-xs font-semibold text-pine hover:underline">
              <ChevronLeft size={15} />{backLabel}
            </button>}
            <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-pine">
              <span>{denomination.name}</span>
              <span>&bull;</span>
              <span>{series.name}</span>
            </div>
            <h2 className="font-serif text-lg sm:text-xl font-bold text-ink flex items-center gap-2 mt-0.5">
              <Sparkles className="w-4 h-4 text-pine" />
              {editingCoin ? 'Edit ' : 'Add '}{entry.entry_kind === 'date' ? issue.issue_name : entry.entry_kind + ' · ' + dateLabel(issue)}
            </h2>
            <p className="text-xs text-secondary mt-0.5">
              Mint: <span className="font-semibold text-ink">{issue.mint || 'Philadelphia (No Mintmark)'}</span> &bull; Year: <span className="font-semibold text-ink">{issue.year}</span>
            </p>
          </div>
          <button
            onClick={onClose} aria-label="Close coin editor"
            className="text-secondary hover:text-ink p-2 rounded-xl hover:bg-wash transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {error && (
          <div className="mx-6 mt-4 p-3 bg-red-100/60 border border-red-400/80 rounded-xl text-xs text-red-800">
            {error}
          </div>
        )}

        {/* Form */}
        <form onSubmit={handleSave} className="overflow-y-auto overscroll-contain min-h-0 p-4 sm:p-6 space-y-6">
          <AttributionFields value={entry} onChange={setEntry} />

          <CoinPhotoFields images={images} setImages={setImages} onError={setError}
            identity={{ ...issue, series_id: series.id, ...attributionPayload(entry) }} />

          {/* Condition: Raw vs Graded */}
          <div>
            <label className="block text-sm font-semibold text-ink mb-2">
              Coin Condition
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setConditionType('raw')}
                className={`py-2.5 px-4 rounded-xl border text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
                  conditionType === 'raw'
                    ? 'bg-wash border-pine text-fir shadow-sm'
                    : 'bg-paper border-rule/60 text-secondary hover:text-ink hover:bg-wash'
                }`}
              >
                Raw (Uncertified)
              </button>
              <button
                type="button"
                onClick={() => setConditionType('graded')}
                className={`py-2.5 px-4 rounded-xl border text-sm font-semibold transition-all flex items-center justify-center gap-2 ${
                  conditionType === 'graded'
                    ? 'bg-wash border-pine text-fir shadow-sm'
                    : 'bg-paper border-rule/60 text-secondary hover:text-ink hover:bg-wash'
                }`}
              >
                <Award className="w-4 h-4 text-pine" />
                Graded (Certified Slab)
              </button>
            </div>
          </div>

          {/* Graded Form Fields */}
          {conditionType === 'graded' && (
            <div className="p-4 bg-sheet border border-rule/40 rounded-2xl space-y-4 animate-in fade-in duration-150">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {/* TPG Dropdown */}
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    TPG (Grading Service)
                  </label>
                  <select
                    value={tpg}
                    onChange={(e) => setTpg(e.target.value)}
                    className="w-full px-3 py-2 bg-paper border border-rule/70 rounded-xl text-sm text-ink focus:outline-none focus:border-pine"
                  >
                    <option value="PCGS">PCGS</option>
                    <option value="NGC">NGC</option>
                    <option value="ANACS">ANACS</option>
                    <option value="CAC">CAC</option>
                    <option value="ICG">ICG</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                {/* Grade Input */}
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Grade
                  </label>
                  <input
                    type="text"
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    placeholder="e.g. MS-64, AU-58, VF-30"
                    className="w-full px-3 py-2 bg-paper border border-rule/70 rounded-xl text-sm text-ink placeholder-secondary focus:outline-none focus:border-pine"
                  />
                </div>

                {/* Certification Number */}
                <div>
                  <label className="block text-xs font-semibold text-ink mb-1">
                    Cert Number
                  </label>
                  <input
                    type="text"
                    value={certNumber}
                    onChange={(e) => setCertNumber(e.target.value)}
                    placeholder="e.g. 38947102"
                    className="w-full px-3 py-2 bg-paper border border-rule/70 rounded-xl text-sm text-ink placeholder-secondary focus:outline-none focus:border-pine"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Notes */}
          <div>
            <label className="block text-sm font-semibold text-ink mb-1">
              Collector Notes (Optional)
            </label>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g. Purchased at FUN show, vibrant original mint bloom, CAC sticker..."
              rows={2}
              className="w-full px-3 py-2 bg-paper border border-rule/70 rounded-xl text-sm text-ink placeholder-secondary focus:outline-none focus:border-pine resize-none"
            />
          </div>

          {/* Action Buttons */}
          <div className="flex items-center justify-end gap-3 pt-4 border-t border-brass/30">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-secondary hover:text-ink hover:bg-wash rounded-xl transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-6 py-2.5 text-sm font-bold text-sheet bg-pine hover:bg-fir rounded-xl shadow-lg shadow-pine/25 transition-all disabled:opacity-50"
            >
              {isSaving ? 'Saving...' : (editingCoin ? 'Save Changes' : 'Save Coin to Album')}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
