import { test } from 'node:test';
import assert from 'node:assert/strict';
import { groupCommemorativeSeries } from '../src/commemorativeGroups.ts';

test('Commemorative banners stay grouped without dropping any series', () => {
  const series = ['Silver Commemorative', 'Gold Commemorative', 'Norse Medal',
    'Modern Silver and Clad Commemoratives', 'Modern Gold Commemorative',
    'Modern Commemorative Medals', '2016 Centennial Series'].map((name, id) => ({ id, name }));
  const groups = groupCommemorativeSeries(series);
  assert.deepEqual(groups.map(g => g.series.map(s => s.id)), [[0, 3], [1, 4], [2, 5], [6]]);
  assert.equal(new Set(groups.flatMap(g => g.series)).size, series.length);
});
