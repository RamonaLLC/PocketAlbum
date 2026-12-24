import type { CoinPhotoKind, CollectionItem } from './types';

export interface CoinImage {
  url: string;
  kind: CoinPhotoKind;
}

// Only stored photos belong in an edit payload. Shared references are resolved
// for display and never copied into coin_photos.
export function storedCoinImages(coin: Pick<CollectionItem, 'id' | 'main_photo' | 'photos'>): CoinImage[] {
  if (coin.photos?.some(photo => photo.photo_kind)) {
    return [...coin.photos].sort((a, b) => a.display_order - b.display_order)
      .map(photo => ({ url: photo.photo_url, kind: photo.photo_kind ?? 'additional' }));
  }
  const seedIds = ['1544716278-ca5e3f4abd8c', '1610375461246-83df859d849d',
    '1621981386829-9b458a21ddde', '1589829545856-d10d557cf95f',
    '1618005182384-a83a8bd57fbe', '1607604276583-eef5d076aa5f'];
  const urls = [...new Set([coin.main_photo, ...(coin.photos ?? []).map(photo => photo.photo_url)].filter(Boolean))]
    .filter(url => !(/^(cmp_|coin_sample_)/.test(coin.id)
      && seedIds.some(id => url.startsWith('https://images.unsplash.com/photo-' + id))));
  return urls.map((url, index) => ({
    url, kind: index === 0 ? 'obverse' : index === 1 && /reverse/i.test(url) ? 'reverse' : 'additional',
  }));
}

export function imageSlots(coin: CollectionItem, legacyPhotos: string[]): CoinImage[] {
  if (coin.photos?.some(photo => photo.photo_kind)) {
    return [...coin.photos].sort((a, b) => a.display_order - b.display_order)
      .map(photo => ({ url: photo.photo_url, kind: photo.photo_kind ?? 'additional' }));
  }
  return legacyPhotos.map((url, index) => ({
    url, kind: index === 0 ? 'obverse' : index === 1 && /reverse/i.test(url) ? 'reverse' : 'additional',
  }));
}

export function imagePayload(images: CoinImage[]) {
  return {
    photos: images.map(image => image.url),
    photo_kinds: images.map(image => image.kind),
    main_photo: images.find(image => image.kind === 'obverse')?.url
      || images.find(image => image.kind === 'reverse')?.url || '',
  };
}
