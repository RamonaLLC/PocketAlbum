import React, { useRef, useState } from 'react';
import { Camera, Image as ImageIcon, Plus, Trash2, Upload } from 'lucide-react';
import type { CoinPhotoKind } from '../types';
import type { CoinImage } from '../coinPhotoSlots';
import { fileToBase64 } from '../utils/photoPresets';
import { defaultCoinPhotos, type CoinPhotoIdentity } from '../coinDefaultPhotos';

export function CoinPhotoFields({ images, setImages, onError, identity }: {
  images: CoinImage[];
  setImages: React.Dispatch<React.SetStateAction<CoinImage[]>>;
  onError: (message: string) => void;
  identity: CoinPhotoIdentity;
}) {
  const upload = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const target = useRef<CoinPhotoKind>('additional');
  const [showDefaults, setShowDefaults] = useState(false);
  const defaults = defaultCoinPhotos(identity);
  const restore = (kind: 'obverse' | 'reverse') => {
    setImages(previous => previous.filter(image => image.kind !== kind));
    setShowDefaults(false);
  };
  const nextKind = (): CoinPhotoKind => images.some(i => i.kind === 'obverse')
    ? images.some(i => i.kind === 'reverse') ? 'additional' : 'reverse' : 'obverse';

  function choose(kind: CoinPhotoKind, useCamera = false) {
    target.current = kind;
    (useCamera ? camera : upload).current?.click();
  }

  async function receive(event: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(event.currentTarget.files ?? []);
    const kind = target.current;
    event.currentTarget.value = '';
    if (!files.length) return;
    try {
      const urls = await Promise.all((kind === 'additional' ? files : files.slice(0, 1)).map(fileToBase64));
      setImages(previous => [
        ...previous.filter(image => kind === 'additional' || image.kind !== kind),
        ...urls.map(url => ({ url, kind })),
      ]);
    } catch {
      onError('Could not process the selected photo.');
    }
  }

  const buttonClass = 'inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-semibold text-ink bg-sheet border border-brass/70 rounded-xl shadow-md';
  const slotClass = 'aspect-square rounded-xl border border-dashed border-rule/70 hover:border-pine bg-paper/60 hover:bg-wash flex flex-col items-center justify-center gap-1 text-secondary hover:text-pine transition-all min-w-0';
  return (
    <section aria-label="Coin photos">
      <div className="flex flex-wrap items-center gap-2 justify-between mb-2">
        <span className="block text-sm font-semibold text-ink">Coin Photos ({images.length})</span>
        <div className="flex flex-wrap items-center gap-2">
          <input ref={camera} type="file" accept="image/*" capture="environment" onChange={receive} className="hidden" />
          <button type="button" className={buttonClass} onClick={() => choose(nextKind(), true)}>
            <Camera size={14} className="text-pine" />Take Photo
          </button>
          <input ref={upload} type="file" accept="image/*" multiple onChange={receive} className="hidden" />
          <button type="button" className={buttonClass} onClick={() => choose(nextKind())}>
            <Upload size={14} className="text-pine" />Upload photo
          </button>
          <button type="button" aria-expanded={showDefaults} disabled={!defaults.obverse && !defaults.reverse}
            className={buttonClass + ' disabled:opacity-50'} onClick={() => setShowDefaults(!showDefaults)}>
            <ImageIcon size={14} className="text-pine" />Use Default Photo
          </button>
        </div>
      </div>
      {showDefaults && <div className="mb-2 flex flex-wrap gap-2" aria-label="Restore default photo">
        {(['obverse', 'reverse'] as const).map(kind => <button key={kind} type="button" className={buttonClass}
          disabled={!defaults[kind] || !images.some(image => image.kind === kind)}
          onClick={() => restore(kind)}>Restore {kind}</button>)}
      </div>}
      <div className="grid grid-cols-3 gap-3 p-3.5 bg-sheet border border-rule/40 rounded-2xl">
        {(['obverse', 'reverse'] as const).map(kind => {
          const image = images.find(item => item.kind === kind);
          const label = kind === 'obverse' ? 'Obverse' : 'Reverse';
          return image ? (
            <div key={kind} className="min-w-0 space-y-1">
              <button type="button" className="w-full" onClick={() => choose(kind)} aria-label={'Replace ' + label + ' Photo'}>
                <img src={image.url} alt={label + ' photo'} className="w-full aspect-square object-cover rounded-xl border-2 border-pine" />
              </button>
              <div className="flex items-center justify-between gap-1 text-xs font-semibold text-pine">
                <span>{label} · Main</span>
                <button type="button" aria-label={'Remove ' + label + ' Photo'}
                  onClick={() => restore(kind)} title={defaults[kind] ? 'Restore default ' + kind : 'Remove photo'}><Trash2 size={15} /></button>
              </div>
            </div>
          ) : (
            defaults[kind] ? <div key={kind} className="min-w-0">
              <button type="button" className="w-full text-left space-y-1" onClick={() => choose(kind)} aria-label={'Click to replace ' + label + ' Photo'}>
                <img src={defaults[kind]} alt={'Reference ' + label} className="w-full aspect-square object-contain rounded-xl border border-rule" />
                <span className="block text-xs font-semibold text-secondary">{label} · Default</span>
                <span className="block text-xs text-pine">Click to replace</span>
              </button>
            </div> : <button key={kind} type="button" className={slotClass} onClick={() => choose(kind)}>
              <Plus size={20} /><span className="text-[11px] font-medium">Add {label} Photo</span>
            </button>
          );
        })}
        <button type="button" className={slotClass} onClick={() => choose('additional')}>
          <Plus size={20} /><span className="text-[11px] font-medium">Add More Photos</span>
        </button>
        {images.map((image, index) => image.kind === 'additional' && (
          <div key={index} className="min-w-0 space-y-1">
            <img src={image.url} alt="Additional photo" className="w-full aspect-square object-cover rounded-xl border border-rule" />
            <div className="flex items-center justify-between text-xs text-secondary">
              <span>Additional</span>
              <button type="button" aria-label="Remove additional photo"
                onClick={() => setImages(prev => prev.filter((_, i) => i !== index))}><Trash2 size={15} /></button>
            </div>
          </div>
        ))}
      </div>
      <p className="text-[11px] text-secondary mt-1.5">Default photos illustrate the design. Select either side to upload your own. Additional photos are secondary.</p>
    </section>
  );
}
