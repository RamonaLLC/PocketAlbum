import React, { useState } from 'react';
import type { CollectionItem } from '../types';
import { coinPhotos, legacyReferenceNames, type PhotoCoin } from '../coinPhotoView';
export { coinPhotoEntries, coinPhotos } from '../coinPhotoView';

export const mintNames: Record<string, string> = {
  P: 'Philadelphia', D: 'Denver', S: 'San Francisco', O: 'New Orleans',
  CC: 'Carson City', W: 'West Point', C: 'Charlotte',
};

type Specimen = PhotoCoin;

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
    const name = legacyReferenceNames[coin.id]?.name;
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
