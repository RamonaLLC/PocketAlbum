import type { CollectionItem } from './types.ts';
import { defaultCoinPhotos, type CoinPhotoIdentity } from './coinDefaultPhotos.ts';
import { storedCoinImages, type CoinImage } from './coinPhotoSlots.ts';

export type PhotoCoin = Pick<CollectionItem, 'id' | 'main_photo' | 'photos'> & CoinPhotoIdentity;

export const legacyReferenceNames: Record<string, { name: string; placeholder: string }> = {
  cmp_lincoln_1909s_ms67: { name: 'lincoln', placeholder: '1544716278-ca5e3f4abd8c' },
  cmp_morgan_1893s_ms65: { name: 'morgan', placeholder: '1589829545856-d10d557cf95f' },
  cmp_buffalo_1937d_ms65: { name: 'buffalo', placeholder: '1607604276583-eef5d076aa5f' },
  coin_sample_1877_key: { name: 'indian', placeholder: '1589829545856-d10d557cf95f' },
};

export function coinPhotoEntries(coin: PhotoCoin): (CoinImage & { reference: boolean })[] {
  const custom = storedCoinImages(coin);
  const defaults = defaultCoinPhotos(coin);
  const entries: (CoinImage & { reference: boolean })[] = [];
  for (const kind of ['obverse', 'reverse'] as const) {
    const upload = custom.find(photo => photo.kind === kind);
    const url = upload?.url || defaults[kind];
    if (url) entries.push({ url, kind, reference: !upload });
  }
  entries.push(...custom.filter(photo => photo.kind === 'additional').map(photo => ({ ...photo, reference: false })));
  if (entries.length) return entries;

  const sample = legacyReferenceNames[coin.id];
  const original = coin.main_photo || coin.photos?.[0]?.photo_url || '';
  if (sample && original.startsWith('https://images.unsplash.com/photo-' + sample.placeholder)) {
    const pair = sample.name === 'buffalo'
      ? ['/specimens/buffalo.png', '/specimens/buffalo.png#reverse']
      : ['/specimens/' + sample.name + '.jpg', '/specimens/' + sample.name + '-reverse.jpg'];
    return pair.map((url, index) => ({ url, kind: index ? 'reverse' : 'obverse', reference: true }));
  }
  return [];
}

export function coinPhotos(coin: PhotoCoin) {
  return coinPhotoEntries(coin).map(photo => photo.url);
}
