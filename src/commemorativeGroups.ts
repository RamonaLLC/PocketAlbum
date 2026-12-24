import type { CoinSeries } from './types';

// Some modern series contain both silver and clad issues under one album.
export function groupCommemorativeSeries(series: CoinSeries[]) {
  const groups = [
    { name: 'Silver & clad', series: [] as CoinSeries[] },
    { name: 'Gold', series: [] as CoinSeries[] },
    { name: 'Medals', series: [] as CoinSeries[] },
    { name: 'Other commemoratives', series: [] as CoinSeries[] },
  ];
  for (const item of series) {
    const name = item.name.toLowerCase();
    const index = /medal/.test(name) ? 2 : /gold/.test(name) ? 1 : /silver|clad/.test(name) ? 0 : 3;
    groups[index].series.push(item);
  }
  return groups.filter(group => group.series.length > 0);
}
