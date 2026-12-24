import { ReportContent } from './CommunitySafety';
import { bullionOunces, formatOunces } from '../utils/bullion.ts';
import React, { useState, useEffect, useRef } from 'react';
import { BullionItem } from '../types.ts';
import { fetchBullion, addBullion, updateBullion, deleteBullion } from '../utils/api.ts';
import { fileToBase64 } from '../utils/photoPresets.ts';
import { albumRoute, pushInventoryOverlay, returnFromInventoryOverlay } from '../albumNavigation';
import { Shield, Plus, Upload, Trash2, Edit3, X, Scale, Camera } from 'lucide-react';

interface BullionSectionProps {
  ownerId?: string;
  userId?: string;
  isReadOnly?: boolean;
  onCollectionUpdated?: () => void;
}

const MATERIALS = ['All', 'Gold', 'Silver', 'Platinum', 'Copper', 'Other'];

export const BullionSection: React.FC<BullionSectionProps> = ({
  ownerId,
  userId,
  isReadOnly = false,
  onCollectionUpdated
}) => {
  const effectiveOwnerId = ownerId || userId || '';
  const [bullionList, setBullionList] = useState<BullionItem[]>([]);
  const [selectedMaterial, setSelectedMaterial] = useState<string>('All');
  const [loading, setLoading] = useState(true);

  // Modal state
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<BullionItem | null>(null);
  const [inspectingItem, setInspectingItem] = useState<BullionItem | null>(null);

  // Form inputs
  const [material, setMaterial] = useState<string>('Silver');
  const [label, setLabel] = useState<string>('');
  const [weightOz, setWeightOz] = useState<string>('1.0');
  const [fineness, setFineness] = useState<string>('.999 Fine');
  const [notes, setNotes] = useState<string>('');
  const [photos, setPhotos] = useState<string[]>([]);
  const [mainPhoto, setMainPhoto] = useState<string>('');
  const [isSaving, setIsSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const cameraInputRef = useRef<HTMLInputElement>(null);

  const loadData = async () => {
    if (!effectiveOwnerId) return;
    setLoading(true);
    try {
      const data = await fetchBullion(effectiveOwnerId, selectedMaterial);
      setBullionList(data);
    } catch (err) {
      console.error('Failed to load bullion items:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, [effectiveOwnerId, selectedMaterial]);

  const openAddModal = () => {
    pushInventoryOverlay('bullion', { type: 'add' });
    initializeAdd();
  };

  const initializeAdd = () => {
    setEditingItem(null);
    setMaterial(selectedMaterial === 'All' ? 'Silver' : selectedMaterial);
    setLabel('');
    setWeightOz('1.0');
    setFineness('.999 Fine');
    setNotes('');
    setPhotos([]);
    setMainPhoto('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: BullionItem, record = true, parentDetail = false) => {
    if (record) pushInventoryOverlay('bullion', { type: 'edit', itemId: item.id, parentDetail });
    setEditingItem(item);
    setMaterial(item.material);
    setLabel(item.label);
    setWeightOz(item.weight_oz || '');
    setFineness(item.fineness || '');
    setNotes(item.notes || '');
    const currentPhotos = item.photos && item.photos.length > 0 ? item.photos : [item.main_photo];
    setPhotos(currentPhotos);
    setMainPhoto(item.main_photo);
    setFormError(null);
    setIsModalOpen(true);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files || e.target.files.length === 0) return;
    try {
      const files = Array.from(e.target.files) as File[];
      const newUrls: string[] = [];
      for (const file of files) {
        const base64 = await fileToBase64(file);
        newUrls.push(base64);
      }
      const updated = [...photos, ...newUrls];
      setPhotos(updated);
      if (!mainPhoto) setMainPhoto(newUrls[0]);
    } catch (err: any) {
      setFormError('Error loading photo: ' + err.message);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim()) {
      setFormError('Label / Name is required');
      return;
    }

    if (bullionOunces(weightOz) === null) {
      setFormError('Enter a positive weight such as 1 oz, 1/2 oz, 100 g or 1 kg.');
      return;
    }
    setIsSaving(true);
    setFormError(null);

    try {
      const primaryPhoto = mainPhoto || (photos.length > 0 ? photos[0] : '');
      const payload = {
        owner_id: effectiveOwnerId,
        material,
        label: label.trim(),
        weight_oz: weightOz.trim() || undefined,
        fineness: fineness.trim() || undefined,
        notes: notes.trim() || undefined,
        main_photo: primaryPhoto,
        photos: photos.length > 0 ? photos : (primaryPhoto ? [primaryPhoto] : [])
      };

      if (editingItem) {
        const updated = await updateBullion(editingItem.id, payload);
        setBullionList(prev => prev.map(b => (b.id === updated.id ? updated : b)));
        if (inspectingItem?.id === updated.id) setInspectingItem(updated);
      } else {
        const created = await addBullion(payload);
        setBullionList(prev => [created, ...prev]);
      }

      onCollectionUpdated?.();
      if (!returnFromInventoryOverlay('bullion', editingItem ? 'edit' : 'add')) setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || 'Failed to save bullion item');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this bullion item?')) return;
    try {
      await deleteBullion(id);
      setBullionList(prev => prev.filter(b => b.id !== id));
      if (inspectingItem?.id === id) setInspectingItem(null);
      onCollectionUpdated?.();
    } catch (err) {
      console.error('Failed to delete bullion:', err);
    }
  };

  const closeEditor = () => {
    if (!returnFromInventoryOverlay('bullion', editingItem ? 'edit' : 'add')) setIsModalOpen(false);
  };
  const closeInspection = () => {
    if (!returnFromInventoryOverlay('bullion', 'detail')) setInspectingItem(null);
  };

  useEffect(() => {
    function restore(force = false) {
      const route = albumRoute();
      const inventory = route?.page === 'catalog' && route.category === 'bullion' ? route.inventory : undefined;
      if (!force && isModalOpen && (inventory?.type === 'add' && !editingItem
        || inventory?.type === 'edit' && editingItem?.id === inventory.itemId)) return;
      setIsModalOpen(false);
      setInspectingItem(null);
      if (!inventory) return;
      if (inventory.type === 'add') { initializeAdd(); return; }
      const item = bullionList.find(i => i.id === inventory.itemId);
      if (!item) return;
      if (inventory.type === 'detail' || inventory.parentDetail) setInspectingItem(item);
      if (inventory.type === 'edit') openEditModal(item, false);
    }
    const onPop = () => restore(true);
    restore();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [bullionList]);

  useEffect(() => {
    if (!isModalOpen && !inspectingItem) return;
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (isModalOpen) closeEditor();
      else closeInspection();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [isModalOpen, inspectingItem, editingItem]);

  return (
    <div className="space-y-6">
      {/* Header with Category Filter and Add Button */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-paper border border-rule/45 p-5 sm:p-6 rounded-3xl shadow-xl shadow-ink/10">
        <div>
          <h2 className="text-xl sm:text-2xl font-serif font-bold text-ink flex items-center gap-2">
            <Shield className="w-5 h-5 text-pine" />
            Bullion & Precious Metal Bars
          </h2>
          <p className="text-xs text-secondary mt-1">
            {!loading && formatOunces(bullionList.reduce((sum, item) => sum + (bullionOunces(item.weight_oz) ?? 0), 0))}
            {bullionList.some(item => bullionOunces(item.weight_oz) === null) && ' · Excludes entries with unknown weights'}
          </p>
        </div>

        {!isReadOnly && (
          <button
            onClick={openAddModal}
            className="px-4 py-2.5 text-xs font-serif font-bold text-sheet bg-pine hover:bg-fir rounded-xl shadow-md border border-fir/70 transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add Bullion / Bar
          </button>
        )}
      </div>

      {/* Material Filter Tabs */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {MATERIALS.map(mat => (
          <button
            key={mat}
            onClick={() => setSelectedMaterial(mat)}
            className={`px-4 py-2 rounded-xl text-xs font-bold border transition-all shrink-0 cursor-pointer ${
              selectedMaterial === mat
                ? 'bg-pine text-sheet border-fir shadow-sm'
                : 'bg-sheet border-rule/40 text-secondary hover:text-ink hover:bg-wash'
            }`}
          >
            {mat}
          </button>
        ))}
      </div>

      {/* Bullion Gallery / Rows */}
      {loading ? (
        <div className="py-20 text-center text-xs text-secondary">Loading bullion vault inventory...</div>
      ) : bullionList.length === 0 ? (
        <div className="py-20 text-center bg-sheet/70 border border-rule/40 rounded-3xl p-8">
          <Scale className="w-12 h-12 text-secondary mx-auto mb-3" />
          <h3 className="text-base font-serif font-bold text-ink">No Bullion Items Found</h3>
          <p className="text-xs text-secondary max-w-sm mx-auto mt-1 mb-4">
            {selectedMaterial === 'All'
              ? "Your bullion vault is currently empty. Add your first gold, silver, or platinum bar to display here!"
              : `No ${selectedMaterial} items in this category yet.`}
          </p>
          {!isReadOnly && (
            <button
              onClick={openAddModal}
              className="px-4 py-2 text-xs font-semibold text-pine bg-linen hover:bg-wash border border-rule/60 rounded-xl cursor-pointer"
            >
              Add Bullion Item
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {bullionList.map(item => (
            <div
              key={item.id}
                onClick={() => {
                  pushInventoryOverlay('bullion', { type: 'detail', itemId: item.id });
                  setInspectingItem(item);
                }}
              className="group bg-sheet border border-rule/40 hover:border-pine/70 rounded-2xl overflow-hidden shadow-lg shadow-ink/10 transition-all duration-200 cursor-pointer flex flex-col justify-between"
            >
              <div>
                {/* Photo Aspect Container */}
                <div className="relative aspect-video w-full overflow-hidden bg-black/60">
                  <img
                    src={item.main_photo}
                    alt={item.label}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute top-2 left-2 bg-sheet/90 backdrop-blur-sm border border-rule/60 px-2 py-0.5 rounded text-[11px] font-serif font-bold text-pine">
                    {item.material}
                  </div>
                  {item.photos && item.photos.length > 1 && (
                    <div className="absolute bottom-2 right-2 bg-scrim/85 backdrop-blur-sm text-sheet text-[11px] font-medium px-2 py-0.5 rounded border border-rule/50">
                      {item.photos.length} photos
                    </div>
                  )}
                </div>

                {/* Info */}
                <div className="p-4 space-y-2">
                  <h3 className="text-sm font-serif font-bold text-ink group-hover:text-fir transition-colors line-clamp-1">
                    {item.label}
                  </h3>

                  <div className="flex items-center gap-3 text-xs text-secondary">
                    {item.weight_oz && (
                      <span className="font-semibold text-ink">
                        {bullionOunces(item.weight_oz) == null ? item.weight_oz : formatOunces(bullionOunces(item.weight_oz)!)}
                      </span>
                    )}
                    {item.fineness && (
                      <span>&bull; {item.fineness}</span>
                    )}
                  </div>

                  {item.notes && (
                    <p className="text-xs text-secondary line-clamp-2 italic">
                      "{item.notes}"
                    </p>
                  )}
                </div>
              </div>

              {/* Card Footer */}
              <div className="p-3 bg-sheet/80 border-t border-rule/30 flex items-center justify-between text-xs">
                <span className="text-pine font-serif font-medium group-hover:text-fir">
                  Inspect Specimen
                </span>
                {!isReadOnly && (
                  <div className="flex items-center gap-1.5" onClick={e => e.stopPropagation()}>
                    <button
                      onClick={() => openEditModal(item)}
                      className="p-1.5 text-secondary hover:text-pine rounded hover:bg-wash"
                      title="Edit"
                    >
                      <Edit3 className="w-3.5 h-3.5" />
                    </button>
                    <button
                      onClick={() => handleDelete(item.id)}
                      className="p-1.5 text-secondary hover:text-rose-800 rounded hover:bg-wash"
                      title="Delete"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Bullion Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/55 backdrop-blur-sm p-4 overflow-y-auto">
          <div className="bg-paper border border-rule/60 rounded-2xl max-w-lg w-full shadow-2xl overflow-y-auto max-h-[calc(100dvh-2rem)]">
            <div className="bg-paper border-b border-rule/40 px-6 py-4 flex items-center justify-between">
              <h3 className="text-lg font-serif font-bold text-ink flex items-center gap-2">
                <Shield className="w-5 h-5 text-pine" />
                {editingItem ? 'Edit Bullion Item' : 'Add Bullion / Ingot / Bar'}
              </h3>
              <button
                onClick={closeEditor}
                className="text-secondary hover:text-ink p-1.5 rounded-lg"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mx-6 mt-4 p-3 bg-red-100/50 border border-red-400 rounded-xl text-xs text-red-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="p-6 space-y-4">
              {/* Material and Weight */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-serif font-semibold text-ink mb-1">
                    Precious Metal
                  </label>
                  <select
                    value={material}
                    onChange={e => setMaterial(e.target.value)}
                    className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink focus:outline-none focus:border-pine"
                  >
                    <option value="Gold">Gold</option>
                    <option value="Silver">Silver</option>
                    <option value="Platinum">Platinum</option>
                    <option value="Copper">Copper</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-serif font-semibold text-ink mb-1">
                    Weight (troy oz, g or kg)
                  </label>
                  <input
                    type="text"
                    value={weightOz}
                    onChange={e => setWeightOz(e.target.value)}
                    placeholder="e.g. 1.0 oz, 100g, 10 oz"
                    className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink focus:outline-none focus:border-pine"
                  />
                </div>
              </div>

              {/* Label and Fineness */}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-serif font-semibold text-ink mb-1">
                    Item Label / Brand
                  </label>
                  <input
                    type="text"
                    value={label}
                    onChange={e => setLabel(e.target.value)}
                    placeholder="e.g. Engelhard Poured Bar, PAMP Suisse"
                    required
                    className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink focus:outline-none focus:border-pine"
                  />
                </div>

                <div>
                  <label className="block text-xs font-serif font-semibold text-ink mb-1">
                    Purity / Fineness
                  </label>
                  <input
                    type="text"
                    value={fineness}
                    onChange={e => setFineness(e.target.value)}
                    placeholder="e.g. .999 Fine, .9999 Pure"
                    className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink focus:outline-none focus:border-pine"
                  />
                </div>
              </div>

              {/* Photos */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-serif font-semibold text-ink">Photos ({photos.length})</label>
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
                      className="text-xs text-pine hover:text-fir font-semibold flex items-center gap-1 bg-linen border border-rule/60 px-2 py-1 rounded-lg cursor-pointer"
                    >
                      <Camera className="w-3.5 h-3.5" /> Take Photo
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
                      className="text-xs text-ink hover:text-fir font-semibold flex items-center gap-1 bg-linen border border-rule/60 px-2 py-1 rounded-lg cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 text-pine" /> Upload Photo
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-4 gap-2 p-2.5 bg-sheet border border-rule/40 rounded-xl min-h-[50px]">
                  {photos.length === 0 ? (
                    <div className="col-span-4 py-2 text-center text-xs text-secondary italic">
                      No photos added yet
                    </div>
                  ) : (
                    photos.map((p, idx) => (
                      <div
                        key={idx}
                        onClick={() => setMainPhoto(p)}
                        className={`relative aspect-square rounded-lg overflow-hidden border-2 cursor-pointer ${
                          p === mainPhoto ? 'border-pine' : 'border-rule/60'
                        }`}
                      >
                        <img src={p} alt="" referrerPolicy="no-referrer" className="w-full h-full object-cover" />
                        {p === mainPhoto && (
                          <span className="absolute top-1 left-1 bg-pine text-sheet text-[9px] font-bold px-1 rounded">
                            Main
                          </span>
                        )}
                      </div>
                    ))
                  )}
                </div>
              </div>

              {/* Notes */}
              <div>
                <label className="block text-xs font-serif font-semibold text-ink mb-1">
                  Personal Notes / Serial Number
                </label>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="e.g. Serial #A38291, purchased from local coin shop..."
                  rows={2}
                  className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink focus:outline-none focus:border-pine resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-3 pt-3 border-t border-rule/40">
                <button
                  type="button"
                    onClick={closeEditor}
                  className="px-4 py-2 text-xs font-medium text-secondary hover:text-ink cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSaving}
                  className="px-5 py-2 text-xs font-serif font-bold text-sheet bg-pine hover:bg-fir rounded-xl shadow cursor-pointer border border-fir/70"
                >
                  {isSaving ? 'Saving...' : (editingItem ? 'Save Changes' : 'Save Bullion')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Bullion Specimen Modal */}
      {inspectingItem && !isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/55 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" aria-label="Bullion details" className="bg-paper border border-rule/60 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden max-h-[calc(100dvh-2rem)] flex flex-col">
            <div className="shrink-0 bg-paper border-b border-rule/40 px-6 py-4 flex items-center justify-between">
              <div>
                <span className="text-xs font-serif font-semibold text-pine uppercase">{inspectingItem.material}</span>
                <h3 className="text-lg font-serif font-bold text-ink">{inspectingItem.label}</h3>
                {isReadOnly && <ReportContent kind="bullion" id={inspectingItem.id} label="Report item or photo" />}
              </div>
              <button
                onClick={closeInspection} aria-label="Close bullion details"
                className="text-secondary hover:text-ink p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto min-h-0 p-6 space-y-4">
              <div className="w-full aspect-video rounded-xl overflow-hidden bg-black border border-rule/40">
                <img
                  src={inspectingItem.main_photo}
                  alt={inspectingItem.label}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 bg-sheet/80 p-4 rounded-xl border border-rule/40 text-xs">
                <div>
                  <span className="text-secondary block">Weight:</span>
                  <span className="text-sm font-bold text-ink">{bullionOunces(inspectingItem.weight_oz) == null ? inspectingItem.weight_oz || 'N/A' : formatOunces(bullionOunces(inspectingItem.weight_oz)!)}</span>
                </div>
                <div>
                  <span className="text-secondary block">Fineness:</span>
                  <span className="text-sm font-bold text-pine">{inspectingItem.fineness || 'N/A'}</span>
                </div>
              </div>

              {inspectingItem.notes && (
                <div className="p-3 bg-sheet/80 rounded-xl border border-rule/40 text-xs">
                  <span className="text-pine font-semibold block mb-1">Notes:</span>
                  <p className="text-ink italic">"{inspectingItem.notes}"</p>
                </div>
              )}
            </div>

            <div className="shrink-0 bg-paper px-6 py-3 border-t border-rule/40 flex items-center justify-between">
              <button
                onClick={closeInspection}
                className="text-xs text-secondary hover:text-ink cursor-pointer"
              >
                Close
              </button>
              {!isReadOnly && (
                <button
                  onClick={() => {
                    const item = inspectingItem;
                    openEditModal(item, true, true);
                  }}
                  className="px-3 py-1.5 text-xs font-semibold text-sheet bg-pine hover:bg-fir border border-fir/70 rounded-lg cursor-pointer"
                >
                  Edit Item
                </button>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
