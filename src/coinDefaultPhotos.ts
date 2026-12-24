import { albumSeriesId } from './seriesAliases.ts';

// The library is shared by every record. Add a folder with obverse.jpg and
// reverse.jpg, then register its name here. Missing sides can be set to false.
type PhotoSet = { folder: string; obverse?: boolean; reverse?: boolean };
const folders = `4-stella barber-dime buffalo-nickel capped-bust-2-5 capped-bust-5 capped-bust-half-dime
braided-hair-cent braided-hair-half-cent classic-head-2-5 classic-head-5 classic-head-cent classic-head-half-cent
coronet-head-cent draped-bust-10 draped-bust-2-5 draped-bust-5 draped-bust-cent
draped-bust-dime draped-bust-dollar draped-bust-half-cent draped-bust-half-dime draped-bust-half-dollar
eisenhower-dollar flying-eagle-cent flowing-hair-dollar flowing-hair-half-dime flowing-hair-large-cent
barber-half-dollar barber-quarter franklin-half-dollar fugio-cents standing-liberty-quarter standing-liberty-type2 standing-liberty-type3
gold-dollar gobrecht-dollar half-dime-1792 indian-5 indian-10 indian-cent jefferson-nickel
eisenhower-clad jefferson-wartime kennedy-1964 kennedy-40-silver kennedy-bicentennial kennedy-clad
liberty-cap-half-cent liberty-head-10 liberty-head-20 liberty-nickel liberty-seated-dime
liberty-seated-half-dime liberty-seated-half-dollar liberty-seated-quarter lincoln-memorial-copper
lincoln-memorial-zinc lincoln-shield lincoln-steel lincoln-vdb lincoln-wheat mercury-dime morgan-dollar
peace-dollar roosevelt-dime roosevelt-silver shield-nickel st-gaudens-20 susan-b-anthony-dollar
three-cent-nickel three-cent-silver three-dollar trade-dollar twenty-cent two-cent walking-liberty-half-dollar
washington-bicentennial washington-quarter washington-quarter-clad`.split(/\s+/);
export const defaultPhotoSets: Record<string, PhotoSet> = Object.fromEntries(
  folders.map(folder => [folder, { folder }]),
);

// More specific designs take precedence over the series. Use a key of
// series|year|mint|variety for a separately photographed variety.
export const defaultPhotoOverrides: Record<string, string> = {};

export interface CoinPhotoIdentity {
  series_id?: string;
  series?: { id: string } | null;
  issue?: { series_id: string } | null;
  year?: number;
  mint?: string;
  issue_name?: string;
  composition?: string;
  variety_id?: string | null;
  variety_name?: string | null;
  error_name?: string | null;
}

export function defaultPhotoKey(coin: CoinPhotoIdentity): string | undefined {
  const rawId = coin.series_id || coin.series?.id || coin.issue?.series_id;
  if (!rawId) return undefined;
  const series = albumSeriesId(rawId, coin.year);
  const variety = [coin.variety_id, coin.variety_name, coin.error_name].filter(Boolean).join(' ').trim();
  const exact = [series, coin.year ?? '', coin.mint ?? '', variety].join('|').toLowerCase();
  const override = defaultPhotoOverrides[exact];
  if (override && defaultPhotoSets[override]) return override;
  const text = [coin.composition, coin.issue_name, variety].filter(Boolean).join(' ').toLowerCase();
  if (series === 'lincoln-cent-wheat') {
    if (coin.year === 1943 && /bronze|copper/.test(variety.toLowerCase())) return 'lincoln-wheat';
    if (/\bsteel\b|zinc[ -]?plated steel/.test(text)) return 'lincoln-steel';
    if (coin.year === 1943 && !/copper|bronze/.test(text)) return 'lincoln-steel';
    if (coin.year === 1909 && /\bv\.?d\.?b\.?\b|brenner initials/.test(text)) return 'lincoln-vdb';
    return 'lincoln-wheat';
  }
  if (series === 'lincoln-cent-memorial') {
    const zincCore = /copper[ -]?plated zinc|zinc core|97[.,]5% zinc/.test(text);
    const copper1982 = /95% copper|bronze|copper planchet/.test(text);
    if (coin.year && (coin.year < 1982 || (coin.year === 1982 && copper1982)) && !zincCore) {
      return 'lincoln-memorial-copper';
    }
    if (coin.year === 2009) return undefined;
    return 'lincoln-memorial-zinc';
  }
  if (series === 'jefferson-nickel' && (/silver/.test(text) || (coin.year && coin.year >= 1943 && coin.year <= 1945))) return 'jefferson-wartime';
  if (series === 'roosevelt-dime' && ((coin.year && coin.year <= 1964) || /silver/.test(text))) return 'roosevelt-silver';
  if (series === 'kennedy-half-dollar') {
    if (coin.year === 1976 || /bicentennial/.test(text)) return /silver/.test(text) ? undefined : 'kennedy-bicentennial';
    if (/90% silver/.test(text) || coin.year === 1964) return 'kennedy-1964';
    if (/40% silver/.test(text) || (coin.year && coin.year >= 1965 && coin.year <= 1970)) return 'kennedy-40-silver';
    if (/silver/.test(text)) return undefined;
    return 'kennedy-clad';
  }
  // The bundled Eisenhower reference is the 1971 silver issue.
  if (series === 'eisenhower-dollar') return /silver|40%/.test(text) ? 'eisenhower-dollar' : 'eisenhower-clad';
  // The existing Washington reference is the 1932 silver issue.
  if (series === 'washington-quarter' && coin.year && coin.year >= 1965 && !/silver/.test(text)) {
    return coin.year === 1976 ? 'washington-bicentennial' : 'washington-quarter-clad';
  }
  if (series === 'standing-liberty-quarter') {
    if (coin.year === 1916 || /type\s*(?:i|1)\b/.test(text)) return 'standing-liberty-quarter';
    return coin.year && coin.year >= 1925 ? 'standing-liberty-type3' : 'standing-liberty-type2';
  }
  if (series === 'lincoln-cent-shield') return 'lincoln-shield';
  return defaultPhotoSets[series] ? series : undefined;
}

export function defaultCoinPhotos(coin: CoinPhotoIdentity): { obverse?: string; reverse?: string } {
  const key = defaultPhotoKey(coin);
  const set = key ? defaultPhotoSets[key] : undefined;
  if (!set) return {};
  const base = '/assets/coin-defaults/' + set.folder + '/';
  return {
    obverse: set.obverse === false ? undefined : base + 'obverse.jpg',
    reverse: set.reverse === false ? undefined : base + 'reverse.jpg',
  };
}
