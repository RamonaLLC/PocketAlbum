import { ReportContent } from './CommunitySafety';
import React, { useState, useEffect, useRef } from 'react';
import { ColonialPatternItem } from '../types.ts';
import { fetchColonials, addColonial, updateColonial, deleteColonial } from '../utils/api.ts';
import { fileToBase64 } from '../utils/photoPresets.ts';
import { albumRoute, pushInventoryOverlay, returnFromInventoryOverlay } from '../albumNavigation';
import { Compass, Plus, Upload, Trash2, Edit3, X, Award, Camera } from 'lucide-react';

interface ColonialsSectionProps {
  ownerId?: string;
  userId?: string;
  isReadOnly?: boolean;
  onCollectionUpdated?: () => void;
}

const CATEGORIES = ['Colonials', 'Territorial', 'Patterns'] as const;

const SUBCATEGORIES: Record<string, string[]> = {
  Colonials: [
    'All Colonials',
    'Post-1776 States Coinage',
    'Pre-1776 States Coinage',
    'Massachusetts Silver Coins',
    'Washington Pieces',
    'Pre-1776 Private and Regional Issues',
    'French Colonies',
    'Post-1776 Private and Regional Issues',
    'Proposed National Issues',
    'Libertas Americana Medals',
    'Colonial Restrikes and Fantasies',
    'Regulated Gold',
    'Counterstamped Coins'
  ],
  Territorial: [
    'All Territorial',
    'California Gold',
    'California Fractional Gold',
    'Bechtler',
    'Templeton Reid',
    'Oregon Gold',
    'Mormon Gold',
    'Colorado Gold',
    'Hawaii',
    'Confederate States of America',
    'Alaska Rural Rehabilitation Corp.',
    'Lesher Dollars'
  ],
  Patterns: [
    'All Patterns',
    'Patterns 1792-1859',
    'Patterns 1860-1865',
    'Patterns 1866-1869',
    'Patterns 1870',
    'Patterns 1871-1873',
    'Patterns 1874-1879',
    'Patterns 1880-1942',
    'Patterns 1943 to Date',
    'Die Trials Hub Trials and Splashers',
    'Privately-issued Patterns'
  ]
};

export const ColonialsSection: React.FC<ColonialsSectionProps> = ({
  ownerId,
  userId,
  isReadOnly = false,
  onCollectionUpdated
}) => {
  const effectiveOwnerId = ownerId || userId || '';
  const [activeCategory, setActiveCategory] = useState<'Colonials' | 'Territorial' | 'Patterns'>('Colonials');
  const [activeSubcategory, setActiveSubcategory] = useState<string>('All Colonials');
  const [items, setItems] = useState<ColonialPatternItem[]>([]);
  const [loading, setLoading] = useState(true);

  // Modals
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<ColonialPatternItem | null>(null);
  const [inspectingItem, setInspectingItem] = useState<ColonialPatternItem | null>(null);

  // Form State
  const [name, setName] = useState('');
  const [year, setYear] = useState('');
  const [formSubcategory, setFormSubcategory] = useState('');
  const [customSubcategory, setCustomSubcategory] = useState('');
  const [gradeType, setGradeType] = useState<'raw' | 'graded'>('graded');
  const [tpg, setTpg] = useState('PCGS');
  const [grade, setGrade] = useState('MS-62');
  const [notes, setNotes] = useState('');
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
      const sub = activeSubcategory.startsWith('All') ? undefined : activeSubcategory;
      const data = await fetchColonials(effectiveOwnerId, activeCategory, sub);
      setItems(data);
    } catch (err) {
      console.error('Failed to load colonials:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    // Reset subcategory when main category changes
    setActiveSubcategory(`All ${activeCategory}`);
  }, [activeCategory]);

  useEffect(() => {
    loadData();
  }, [effectiveOwnerId, activeCategory, activeSubcategory]);

  const openAddModal = () => {
    pushInventoryOverlay('colonials', { type: 'add', group: activeCategory });
    initializeAdd();
  };

  const initializeAdd = () => {
    setEditingItem(null);
    setName('');
    setYear('1787');
    const availableSubs = SUBCATEGORIES[activeCategory].filter(s => !s.startsWith('All'));
    setFormSubcategory(availableSubs[0] || activeCategory);
    setCustomSubcategory('');
    setGradeType('graded');
    setTpg('PCGS');
    setGrade('MS-62');
    setNotes('');
    setPhotos([]);
    setMainPhoto('');
    setFormError(null);
    setIsModalOpen(true);
  };

  const openEditModal = (item: ColonialPatternItem, record = true, parentDetail = false) => {
    if (record) pushInventoryOverlay('colonials', { type: 'edit', itemId: item.id, group: item.category, parentDetail });
    setEditingItem(item);
    setName(item.name);
    setYear(item.year || '');
    const known = SUBCATEGORIES[activeCategory].includes(item.subcategory);
    setFormSubcategory(known ? item.subcategory : 'Other');
    setCustomSubcategory(known ? '' : item.subcategory);
    setGradeType(item.grade_type);
    setTpg(item.tpg || 'PCGS');
    setGrade(item.grade || '');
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
    if (!name.trim()) {
      setFormError('Name / Description is required');
      return;
    }
    if (formSubcategory === 'Other' && !customSubcategory.trim()) {
      setFormError('Enter a subcategory name.');
      return;
    }

    setIsSaving(true);
    setFormError(null);

    try {
      const primaryPhoto = mainPhoto || (photos.length > 0 ? photos[0] : '');
      const payload = {
        owner_id: effectiveOwnerId,
        category: activeCategory,
        subcategory: formSubcategory === 'Other' ? customSubcategory.trim() : formSubcategory,
        name: name.trim(),
        year: year.trim() || undefined,
        grade_type: gradeType,
        tpg: gradeType === 'graded' ? tpg : undefined,
        grade: gradeType === 'graded' ? grade.trim() : undefined,
        notes: notes.trim() || undefined,
        main_photo: primaryPhoto,
        photos: photos.length > 0 ? photos : (primaryPhoto ? [primaryPhoto] : [])
      };

      if (editingItem) {
        const updated = await updateColonial(editingItem.id, payload);
        setItems(prev => prev.map(item => (item.id === updated.id ? updated : item)));
        if (inspectingItem?.id === updated.id) setInspectingItem(updated);
      } else {
        const created = await addColonial(payload);
        setItems(prev => [created, ...prev]);
      }

      onCollectionUpdated?.();
      if (!returnFromInventoryOverlay('colonials', editingItem ? 'edit' : 'add')) setIsModalOpen(false);
    } catch (err: any) {
      setFormError(err.message || 'Failed to save item');
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!confirm('Are you sure you want to delete this historical piece?')) return;
    try {
      await deleteColonial(id);
      setItems(prev => prev.filter(i => i.id !== id));
      if (inspectingItem?.id === id) setInspectingItem(null);
      onCollectionUpdated?.();
    } catch (err) {
      console.error('Failed to delete item:', err);
    }
  };

  useEffect(() => {
    function restore(force = false) {
      const route = albumRoute();
      const inventory = route?.page === 'catalog' && route.category === 'colonials' ? route.inventory : undefined;
      if (!force && isModalOpen && (inventory?.type === 'add' && !editingItem
        || inventory?.type === 'edit' && editingItem?.id === inventory.itemId)) return;
      setIsModalOpen(false);
      setInspectingItem(null);
      if (!inventory) return;
      if (inventory.group && CATEGORIES.includes(inventory.group as typeof CATEGORIES[number])
        && inventory.group !== activeCategory) {
        setActiveCategory(inventory.group as typeof CATEGORIES[number]);
        return;
      }
      if (inventory.type === 'add') { initializeAdd(); return; }
      const item = items.find(i => i.id === inventory.itemId);
      if (!item) return;
      if (inventory.type === 'detail' || inventory.parentDetail) setInspectingItem(item);
      if (inventory.type === 'edit') openEditModal(item, false);
    }
    const onPop = () => restore(true);
    restore();
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, [items, activeCategory]);

  const closeEditor = () => {
    if (!returnFromInventoryOverlay('colonials', editingItem ? 'edit' : 'add')) setIsModalOpen(false);
  };
  const closeInspection = () => {
    if (!returnFromInventoryOverlay('colonials', 'detail')) setInspectingItem(null);
  };

  useEffect(() => {
    if (!isModalOpen && !inspectingItem) return;
    function escape(event: KeyboardEvent) {
      if (event.key !== 'Escape') return;
      if (isModalOpen) closeEditor();
      else closeInspection();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [isModalOpen, inspectingItem]);

  return (
    <div className="space-y-6">
      {/* Top Banner */}
      <div className="flex flex-wrap items-center justify-between gap-4 bg-paper border border-rule/45 p-5 sm:p-6 rounded-3xl shadow-xl shadow-ink/10">
        <div>
          <h2 className="text-xl sm:text-2xl font-serif font-bold text-ink flex items-center gap-2">
            <Compass className="w-5 h-5 text-pine" />
            Colonials, Patterns & Territorial Coinage
          </h2>
          <p className="text-xs text-secondary mt-1">
            Early American colonial issues, Territorial gold strikes, and official U.S. Mint trial patterns
          </p>
        </div>

        {!isReadOnly && (
          <button
            onClick={openAddModal}
            className="px-4 py-2.5 text-xs font-serif font-bold text-sheet bg-pine hover:bg-fir rounded-xl shadow-md border border-fir/70 transition-all flex items-center gap-2 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Add {activeCategory} Piece
          </button>
        )}
      </div>

      {/* Main Category Tabs */}
      <div className="grid grid-cols-3 gap-2 sm:gap-3 bg-sheet p-1.5 rounded-2xl border border-rule/40">
        {CATEGORIES.map(cat => (
          <button
            key={cat}
            onClick={() => setActiveCategory(cat)}
            className={`py-2.5 px-3 sm:px-4 rounded-xl text-xs sm:text-sm font-serif font-bold transition-all text-center cursor-pointer ${
              activeCategory === cat
                ? 'bg-pine text-sheet shadow-md border border-fir/80'
                : 'text-secondary hover:text-ink hover:bg-wash'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Subcategory Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {SUBCATEGORIES[activeCategory].map(sub => (
          <button
            key={sub}
            onClick={() => setActiveSubcategory(sub)}
            className={`px-3 py-1.5 rounded-xl text-xs font-serif font-semibold whitespace-nowrap border transition-all cursor-pointer shrink-0 ${
              activeSubcategory === sub
                ? 'bg-pine/10 border-pine text-fir'
                : 'bg-sheet border-rule/40 text-secondary hover:text-ink hover:bg-wash'
            }`}
          >
            {sub}
          </button>
        ))}
      </div>

      {/* Items Gallery */}
      {loading ? (
        <div className="py-20 text-center text-xs text-secondary">Loading historical registry...</div>
      ) : items.length === 0 ? (
        <div className="py-20 text-center bg-sheet/70 border border-rule/40 rounded-3xl p-8">
          <Compass className="w-12 h-12 text-secondary mx-auto mb-3" />
          <h3 className="text-base font-serif font-bold text-ink">No {activeCategory} Found</h3>
          <p className="text-xs text-secondary max-w-sm mx-auto mt-1 mb-4">
            No pieces cataloged under {activeSubcategory}. Add your first colonial or pattern specimen!
          </p>
          {!isReadOnly && (
            <button
              onClick={openAddModal}
              className="px-4 py-2 text-xs font-semibold text-pine bg-linen hover:bg-wash border border-rule/60 rounded-xl cursor-pointer"
            >
              Add {activeCategory} Item
            </button>
          )}
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-5">
          {items.map(item => (
            <div
              key={item.id}
              onClick={() => {
                pushInventoryOverlay('colonials', { type: 'detail', itemId: item.id, group: item.category });
                setInspectingItem(item);
              }}
              className="group bg-sheet border border-rule/40 hover:border-pine/70 rounded-2xl overflow-hidden shadow-lg shadow-ink/10 transition-all duration-200 cursor-pointer flex flex-col justify-between"
            >
              <div>
                <div className="relative aspect-square w-full overflow-hidden bg-black/60">
                  <img
                    src={item.main_photo}
                    alt={item.name}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                  />
                  <div className="absolute top-2 left-2 bg-sheet/90 backdrop-blur-sm border border-rule/60 px-2 py-0.5 rounded text-[11px] font-serif font-bold text-pine">
                    {item.subcategory}
                  </div>
                </div>

                <div className="p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-serif font-bold text-pine">{item.year || 'Undated'}</span>
                    {item.grade_type === 'graded' ? (
                      <span className="inline-flex items-center gap-1 text-[11px] font-serif font-bold px-2 py-0.5 rounded bg-pine/15 text-fir border border-pine/30">
                        <Award className="w-3 h-3" />
                        {item.tpg} {item.grade}
                      </span>
                    ) : (
                      <span className="text-[11px] font-medium px-2 py-0.5 rounded bg-sheet text-secondary border border-rule/30">
                        Raw
                      </span>
                    )}
                  </div>

                  <h3 className="text-sm font-serif font-bold text-ink group-hover:text-fir transition-colors line-clamp-2">
                    {item.name}
                  </h3>

                  {item.notes && (
                    <p className="text-xs text-secondary line-clamp-2 italic">
                      "{item.notes}"
                    </p>
                  )}
                </div>
              </div>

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

      {/* Add / Edit Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/55 backdrop-blur-sm p-4 overflow-y-auto">
          <div role="dialog" aria-modal="true" aria-label="Colonial piece editor" className="bg-paper border border-rule/60 rounded-2xl max-w-lg w-full shadow-2xl overflow-hidden max-h-[calc(100dvh-2rem)] flex flex-col">
            <div className="shrink-0 bg-paper border-b border-rule/40 px-4 sm:px-6 py-3 flex items-center justify-between">
              <h3 className="text-lg font-serif font-bold text-ink flex items-center gap-2">
                <Compass className="w-5 h-5 text-pine" />
                {editingItem ? `Edit ${activeCategory} Item` : `Add ${activeCategory} Item`}
              </h3>
              <button
                onClick={closeEditor} aria-label="Close colonial editor"
                className="text-secondary hover:text-ink p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {formError && (
              <div className="mx-6 mt-4 p-3 bg-red-100/50 border border-red-400 rounded-xl text-xs text-red-800">
                {formError}
              </div>
            )}

            <form onSubmit={handleSave} className="overflow-y-auto overscroll-contain min-h-0 p-4 sm:p-6 space-y-4">
              {/* Subcategory */}
              <div>
                <label className="block text-xs font-serif font-semibold text-ink mb-1">
                  Subcategory
                </label>
                <select
                  value={formSubcategory}
                  onChange={e => setFormSubcategory(e.target.value)}
                  className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink focus:outline-none focus:border-pine"
                >
                  {SUBCATEGORIES[activeCategory]
                    .filter(s => !s.startsWith('All'))
                    .map(sub => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  <option value="Other">Other</option>
                </select>
                {formSubcategory === 'Other' && <input aria-label="Custom subcategory" value={customSubcategory}
                  onChange={e => setCustomSubcategory(e.target.value)} placeholder="Enter subcategory name"
                  className="mt-2 w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink" />}
              </div>

              {/* Name and Year */}
              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-xs font-serif font-semibold text-ink mb-1">
                    Piece Name / Description
                  </label>
                  <input
                    type="text"
                    value={name}
                    onChange={e => setName(e.target.value)}
                    placeholder="e.g. Connecticut Cent Mailed Bust Left"
                    required
                    className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink focus:outline-none focus:border-pine"
                  />
                </div>
                <div>
                  <label className="block text-xs font-serif font-semibold text-ink mb-1">
                    Year
                  </label>
                  <input
                    type="text"
                    value={year}
                    onChange={e => setYear(e.target.value)}
                    placeholder="e.g. 1787"
                    className="w-full px-3 py-2 bg-sheet border border-rule/50 rounded-xl text-sm text-ink focus:outline-none focus:border-pine"
                  />
                </div>
              </div>

              {/* Condition: Raw vs Graded */}
              <div>
                <label className="block text-xs font-serif font-semibold text-ink mb-1">Condition</label>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setGradeType('raw')}
                    className={`py-2 px-3 rounded-xl border text-xs font-serif font-semibold transition-all cursor-pointer ${
                      gradeType === 'raw'
                        ? 'bg-pine text-sheet border-fir'
                        : 'bg-sheet border-rule/40 text-secondary'
                    }`}
                  >
                    Raw
                  </button>
                  <button
                    type="button"
                    onClick={() => setGradeType('graded')}
                    className={`py-2 px-3 rounded-xl border text-xs font-serif font-semibold transition-all cursor-pointer ${
                      gradeType === 'graded'
                        ? 'bg-pine text-sheet border-fir'
                        : 'bg-sheet border-rule/40 text-secondary'
                    }`}
                  >
                    Graded (Certified)
                  </button>
                </div>
              </div>

              {/* Graded Details */}
              {gradeType === 'graded' && (
                <div className="grid grid-cols-2 gap-3 p-3 bg-sheet rounded-xl border border-rule/40">
                  <div>
                    <label className="block text-xs text-secondary mb-1">TPG Service</label>
                    <select
                      value={tpg}
                      onChange={e => setTpg(e.target.value)}
                      className="w-full px-3 py-1.5 bg-paper border border-rule/50 rounded-lg text-xs text-ink"
                    >
                      <option value="PCGS">PCGS</option>
                      <option value="NGC">NGC</option>
                      <option value="ANACS">ANACS</option>
                      <option value="CAC">CAC</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs text-secondary mb-1">Grade</label>
                    <input
                      type="text"
                      value={grade}
                      onChange={e => setGrade(e.target.value)}
                      placeholder="e.g. AU-55, MS-63"
                      className="w-full px-3 py-1.5 bg-paper border border-rule/50 rounded-lg text-xs text-ink"
                    />
                  </div>
                </div>
              )}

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
                  Provenance / Notes
                </label>
                <textarea
                  value={notes}
                  onChange={e => setNotes(e.target.value)}
                  placeholder="e.g. Ex-Norweb collection, rich mahogany patina..."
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
                  {isSaving ? 'Saving...' : (editingItem ? 'Save Changes' : 'Save Piece')}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Inspect Specimen Modal */}
      {inspectingItem && !isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-scrim/55 backdrop-blur-sm p-4">
          <div role="dialog" aria-modal="true" aria-label="Colonial specimen details" className="bg-paper border border-rule/60 rounded-2xl max-w-xl w-full shadow-2xl overflow-hidden max-h-[calc(100dvh-2rem)] flex flex-col">
            <div className="shrink-0 bg-paper border-b border-rule/40 px-4 sm:px-6 py-3 flex items-center justify-between">
              <div>
                <span className="text-xs font-serif font-semibold text-pine uppercase">{inspectingItem.category} &bull; {inspectingItem.subcategory}</span>
                <h3 className="text-lg font-serif font-bold text-ink">{inspectingItem.name}</h3>
                {isReadOnly && <ReportContent kind="colonial" id={inspectingItem.id} label="Report item or photo" />}
              </div>
              <button
                onClick={closeInspection} aria-label="Close specimen details"
                className="text-secondary hover:text-ink p-1.5 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="overflow-y-auto overscroll-contain min-h-0 p-4 sm:p-6 space-y-4">
              <div className="w-full aspect-square max-w-[min(20rem,50dvh)] mx-auto rounded-full overflow-hidden bg-black border-2 border-rule/60 shadow-xl">
                <img
                  src={inspectingItem.main_photo}
                  alt={inspectingItem.name}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>

              <div className="grid grid-cols-2 gap-3 bg-sheet/80 p-4 rounded-xl border border-rule/40 text-xs">
                <div>
                  <span className="text-secondary block">Year:</span>
                  <span className="text-sm font-serif font-bold text-ink">{inspectingItem.year || 'Undated'}</span>
                </div>
                <div>
                  <span className="text-secondary block">Condition:</span>
                  <span className="text-sm font-serif font-bold text-pine">
                    {inspectingItem.grade_type === 'graded' ? `${inspectingItem.tpg} ${inspectingItem.grade}` : 'Raw'}
                  </span>
                </div>
              </div>

              {inspectingItem.notes && (
                <div className="p-3 bg-sheet/80 rounded-xl border border-rule/40 text-xs">
                  <span className="text-pine font-semibold block mb-1">Notes & Provenance:</span>
                  <p className="text-ink italic">"{inspectingItem.notes}"</p>
                </div>
              )}
            </div>

            <div className="shrink-0 bg-paper px-4 sm:px-6 py-3 border-t border-rule/40 flex items-center justify-between">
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
