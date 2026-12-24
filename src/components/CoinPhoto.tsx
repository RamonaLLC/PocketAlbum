import React, { useState } from 'react';
import type { CollectionItem } from '../types';

export const mintNames: Record<string, string> = {
  P: 'Philadelphia', D: 'Denver', S: 'San Francisco', O: 'New Orleans',
  CC: 'Carson City', W: 'West Point', C: 'Charlotte',
};

type Specimen = Pick<CollectionItem, 'id' | 'main_photo' | 'year' | 'mint' | 'photos'>;

// Only the original sample records use illustrative photos. A replacement
// uploaded by the collector always takes precedence over the sample.
const references: Record<string, { name: string; placeholder: string }> = {
  cmp_lincoln_1909s_ms67: { name: 'lincoln', placeholder: '1544716278-ca5e3f4abd8c' },
  cmp_morgan_1893s_ms65: { name: 'morgan', placeholder: '1589829545856-d10d557cf95f' },
  cmp_buffalo_1937d_ms65: { name: 'buffalo', placeholder: '1607604276583-eef5d076aa5f' },
  coin_sample_1877_key: { name: 'indian', placeholder: '1589829545856-d10d557cf95f' },
};

export function coinPhotos(coin: Specimen) {
  const sample = references[coin.id];
  const original = coin.main_photo || coin.photos?.[0]?.photo_url || '';
  const isSeedImage = (url: string) => /^(cmp_|coin_sample_)/.test(coin.id)
    && url.startsWith('https://images.unsplash.com/photo-');
  const extra = (coin.photos ?? []).map(p => p.photo_url)
    .filter(url => url && url !== original && !isSeedImage(url));
  if (sample && original.startsWith('https://images.unsplash.com/photo-' + sample.placeholder)) {
    // The nickel scan contains both sides in a single image.
    const pair = sample.name === 'buffalo'
      ? ['/specimens/buffalo.png', '/specimens/buffalo.png#reverse']
      : ['/specimens/' + sample.name + '.jpg', '/specimens/' + sample.name + '-reverse.jpg'];
    return [...pair, ...extra];
  }
  return original && !isSeedImage(original) ? [original, ...extra] : extra;
}

export function seriesTitle(coin: CollectionItem) {
  const name = coin.series_name || coin.series?.name || coin.denomination_name || 'Coin';
  if (name === 'Indian Cent') return 'Indian Head Cent';
  return name === 'Lincoln Cent (Wheat Reverse)' ? 'Lincoln Cent' : name;
}

export function CoinPhoto({ coin, src, alt = '', className = '' }: {
  coin: Specimen;
  src?: string;
  alt?: string;
  className?: string;
}) {
  const [failed, setFailed] = useState('');
  const image = src ?? coinPhotos(coin)[0];
  if (!image || image === failed) {
    return (
      <span className={'date-imprint ' + className} aria-label={alt || 'No photo'}>
        {coin.year || 'US'}{coin.mint && coin.mint !== 'P' && ' · ' + coin.mint}
      </span>
    );
  }
  if (image.startsWith('/specimens/')) {
    const name = references[coin.id]?.name;
    const side = image.includes('reverse') ? ' reverse' : '';
    return (
      <span key={image} role="img" aria-label={alt || 'Reference photo'}
        className={'reference-photo ' + name + side + ' ' + className}
        style={{ backgroundImage: 'url(' + image.split('#')[0] + ')' }} />
    );
  }
  return <img key={image} src={image} alt={alt} referrerPolicy="no-referrer" className={className}
    onError={() => setFailed(image)} />;
}
