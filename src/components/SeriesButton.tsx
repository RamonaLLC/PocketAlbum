import React, { useState } from 'react';
import { ChevronRight } from 'lucide-react';
import type { CoinSeries } from '../types';
import { seriesAliases, seriesPhotos, canDisplaySeriesPhoto, type SeriesPhoto } from '../seriesPhotos';
import { seriesNotes } from '../seriesNotes';

function Specimen({ photo, year, octagonal }: { photo?: SeriesPhoto; year: number; octagonal: boolean }) {
  const [failed, setFailed] = useState(false);
  const [width = 105, height = width, x = 50, y = 50] = photo?.crop || [];
  if (failed || !photo || !canDisplaySeriesPhoto(photo,import.meta.env.PROD) || photo.year !== year) {
    return <span className="series-coin date-imprint" title="Reference photo unavailable">{year}</span>;
  }
  return (
    <span className={octagonal ? 'series-coin octagonal' : 'series-coin'}>
      <img alt="" src={photo.src} loading="lazy" decoding="async" referrerPolicy="no-referrer"
        onError={() => setFailed(true)}
        style={{ width: width + '%', height: height + '%', transform: `translate(-${x}%, -${y}%)` }} />
    </span>
  );
}

interface SeriesButtonProps {
  series: CoinSeries;
  photoMode: boolean;
  onOpen: () => void;
}

export const SeriesButton: React.FC<SeriesButtonProps> = ({ series, photoMode, onOpen }) => {
  const key = seriesAliases[series.id] || series.id;
  const photo = seriesPhotos[key];
  const notes = photo?.year === series.start_year ? seriesNotes[key] : undefined;
  const range = series.start_year === series.end_year
    ? String(series.start_year) : `${series.start_year}–${series.end_year}`;
  const coin = <Specimen photo={photo} year={series.start_year} octagonal={key === 'norse-medal'} />;

  return (
    <button type="button" className={photoMode ? 'series-study' : 'series-banner'} onClick={onOpen}>
      {photoMode ? (
        <>
          {coin}
          <span className="series-facts">
            <span className="sr-only">Open album for </span>
            <span className="issue-title">{series.start_year} {notes?.title || series.name}</span>
            {notes && (
              <>
                <span>{notes.metal} <span className="mint-weight" title="Mint weight">· <span className="sr-only">Mint weight </span>{notes.grams} g</span></span>
                <span className="designer">Designer · {notes.designer}</span>
                <span className="issue-note">{notes.detail}</span>
              </>
            )}
          </span>
        </>
      ) : (
        <>
          <span className="series-label">
            <span className="issue-years">{range}</span>
            <span className="issue-title">{series.name}</span>
            <span className="issue-reference">{series.pcgs_reference_name}</span>
          </span>
          {coin}
          <span className="album-link">Open album <ChevronRight size={15} /></span>
        </>
      )}
    </button>
  );
};
