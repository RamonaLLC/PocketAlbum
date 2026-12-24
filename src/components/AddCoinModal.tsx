import { AttributionFields, dateLabel } from './AttributionFields';
import { type Attribution, attributionPayload, editAttribution } from '../varietyTypes';
import React, { useState, useEffect, useRef } from 'react';
import { CoinIssue, CoinSeries, Denomination, EntryKind, CollectionItem } from '../types.ts';
import { addCoinItem, updateCoinItem } from '../utils/api.ts';
import { fileToBase64 } from '../utils/photoPresets.ts';
import { CoinPhoto, coinPhotos } from './CoinPhoto';
import { X, Upload, Camera, Check, Award, Trash2, Plus, Sparkles } from 'lucide-react';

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
  entryKind = 'date',
}) => {
  const [conditionType, setConditionType] = useState<'raw' | 'graded'>('graded');
  const [tpg, setTpg] = useState<string>('PCGS');
  const [grade, setGrade] = useState<string>('MS-64');
  const [certNumber, setCertNumber] = useState<string>('');
  const [entry, setEntry] = useState<Attribution>({ entry_kind: editingCoin?.entry_kind ?? entryKind });
  const [notes, setNotes] = useState<string>('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [mainPhoto, setMainPhoto] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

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
      const existingPhotos = coinPhotos(editingCoin);
      setPhotos(existingPhotos);
      setMainPhoto(existingPhotos[0] ?? '');
    } else {
      setConditionType('graded');
      setTpg('PCGS');
      setGrade('MS-64');
      setCertNumber('');
      setNotes('');
      setPhotos([]);
      setMainPhoto('');
    }
  }, [isOpen, issue.id, editingCoin, entryKind, series.name, denomination.name]);

  if (!isOpen) return null;

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    try {
      const files = Array.from(e.target.files) as File[];
      const newUrls: string[] = [];
      for (const file of files) {
        const base64 = await fileToBase64(file);
        newUrls.push(base64);
      }
      const updatedPhotos = [...photos, ...newUrls];
      setPhotos(updatedPhotos);
      if (!mainPhoto || photos.length === 0) {
        setMainPhoto(newUrls[0]);
      }
    } catch (err: any) {
      setError('Error loading image files: ' + err.message);
    }
  };

  const handleRemovePhoto = (urlToRemove: string) => {
    const updated = photos.filter(p => p !== urlToRemove);
    setPhotos(updated);
    if (mainPhoto === urlToRemove) {
      setMainPhoto(updated.length > 0 ? updated[0] : '');
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSaving(true);
    setError(null);

    try {
      const primaryPhoto = mainPhoto || (photos.length > 0 ? photos[0] : '');

      const coinPayload = {
        owner_id: ownerId,
        issue_id: issue.id,
        ...attributionPayload(entry),
        condition_type: conditionType,
        tpg: conditionType === 'graded' ? tpg : undefined,
        grade: conditionType === 'graded' ? grade.trim() : undefined,
        certification_number: conditionType === 'graded' ? certNumber.trim() : undefined,
        main_photo: primaryPhoto,
        notes: notes.trim(),
        photos: photos.length > 0 ? photos : (primaryPhoto ? [primaryPhoto] : [])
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
      <div className="bg-paper border border-rule/60 rounded-3xl max-w-2xl w-full shadow-2xl overflow-hidden max-h-[calc(100dvh-2rem)] flex flex-col">
        {/* Vintage Numismatic Header */}
        <div className="shrink-0 bg-sheet border-b border-rule/40 px-4 sm:px-6 py-4 flex items-center justify-between">
          <div>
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

          {/* Photos Management */}
          <div>
            <div className="flex items-center flex-wrap gap-2 justify-between mb-2">
              <label className="block text-sm font-semibold text-ink">
                Coin Photos ({photos.length})
              </label>
              
              {/* Only Allow: Take Photo & Choose from Gallery / Upload Photo */}
              <div className="flex items-center gap-2">
                <input
                  ref={cameraInputRef}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink bg-sheet hover:bg-wash border border-brass/70 hover:border-pine rounded-xl shadow-md transition-all"
                >
                  <Camera className="w-3.5 h-3.5 text-pine" />
                  Take Photo
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleFileUpload}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink bg-sheet hover:bg-wash border border-brass/70 hover:border-pine rounded-xl shadow-md transition-all"
                >
                  <Upload className="w-3.5 h-3.5 text-pine" />
                  Upload photo
                </button>
              </div>
            </div>

            {/* Current Photos Grid */}
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-3 p-3.5 bg-sheet border border-rule/40 rounded-2xl">
              {photos.map((photoUrl, idx) => {
                const isMain = photoUrl === mainPhoto;
                return (
                  <div
                    key={idx}
                    className={`group relative aspect-square rounded-xl overflow-hidden border-2 transition-all cursor-pointer ${
                      isMain ? 'border-pine shadow-md shadow-pine/25' : 'border-rule/60 hover:border-brass'
                    }`}
                    onClick={() => setMainPhoto(photoUrl)}
                  >
                    {editingCoin ? (
                      <CoinPhoto coin={editingCoin} src={photoUrl} alt={isMain ? 'Main photo' : 'Photo ' + (idx + 1)} className="w-full h-full object-cover" />
                    ) : (
                      <img src={photoUrl} alt={`Photo ${idx + 1}`} referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                    )}

                    {/* Main Badge */}
                    {isMain && (
                      <div className="absolute top-1 left-1 bg-pine text-sheet text-[9px] font-bold px-1.5 py-0.5 rounded shadow flex items-center gap-0.5">
                        <Check className="w-2.5 h-2.5 stroke-[3]" /> Main
                      </div>
                    )}

                    {/* Hover controls */}
                    <div className="absolute inset-0 bg-black/70 opacity-0 group-hover:opacity-100 transition-opacity flex flex-col items-center justify-center gap-1 p-1">
                      {!isMain && (
                        <span className="text-[11px] font-semibold text-sheet hover:underline">
                          Set Main
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          handleRemovePhoto(photoUrl);
                        }}
                        className="p-1 text-red-800 hover:text-red-800 rounded hover:bg-wash"
                        title="Remove photo"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}

              {/* Add more button */}
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="aspect-square rounded-xl border border-dashed border-rule/70 hover:border-pine bg-paper/60 hover:bg-wash flex flex-col items-center justify-center gap-1 text-secondary hover:text-pine transition-all"
              >
                <Plus className="w-5 h-5" />
                <span className="text-[10px] font-medium">Add Photo</span>
              </button>
            </div>
            <p className="text-[11px] text-secondary mt-1.5">
              The <strong className="text-pine">Main Photo</strong> displays in the album slot. Add obverse, reverse, or slab photos for the collector ledger.
            </p>
          </div>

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
