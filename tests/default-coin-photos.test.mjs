import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { defaultCoinPhotos, defaultPhotoKey, defaultPhotoSets } from '../src/coinDefaultPhotos.ts';
import { coinPhotoEntries } from '../src/coinPhotoView.ts';
import { imagePayload, storedCoinImages } from '../src/coinPhotoSlots.ts';
import { groupBySlot, slotContents } from '../src/albumSlots.ts';

const wheat = { id: 'test-1', series_id: 'lincoln-cent-wheat', year: 1909, mint: 'P', issue_name: '1909 VDB' };
const uploaded = (url, kind, order) => ({ photo_url: url, photo_kind: kind, display_order: order });

test('Every registered reference has two local JPEGs', () => {
  for (const { folder } of Object.values(defaultPhotoSets)) {
    for (const side of ['obverse', 'reverse']) {
      const bytes = readFileSync(new URL(`../public/assets/coin-defaults/${folder}/${side}.jpg`, import.meta.url));
      assert.equal(bytes[0], 0xff, `${folder} ${side}`);
      assert.equal(bytes[1], 0xd8, `${folder} ${side}`);
    }
  }
});

test('Design, composition and variety choose the correct shared reference', () => {
  const key = (series_id, year, composition, issue_name, variety_name) =>
    defaultPhotoKey({ series_id, year, composition, issue_name, variety_name });
  assert.equal(defaultPhotoKey(wheat), 'lincoln-vdb');
  assert.equal(key('lincoln-cent-wheat', 1909, '95% Copper', '1909'), 'lincoln-wheat');
  assert.equal(key('lincoln-cent-wheat', 1943, 'Zinc-Coated Steel'), 'lincoln-steel');
  assert.equal(key('lincoln-cent-wheat', 1943, 'Zinc-Coated Steel', '', 'Copper planchet'), 'lincoln-wheat');
  assert.equal(key('lincoln-cent-modern', 1966, '95% Copper, 5% Zinc'), 'lincoln-memorial-copper');
  assert.equal(key('lincoln-cent-memorial', 1982, '95% Copper'), 'lincoln-memorial-copper');
  assert.equal(key('lincoln-cent-memorial', 1982, 'Copper-Plated Zinc'), 'lincoln-memorial-zinc');
  assert.equal(key('lincoln-cent-memorial', 1982), 'lincoln-memorial-zinc');
  assert.equal(key('lincoln-cent-modern', 2010, 'Copper-Plated Zinc'), 'lincoln-shield');
  assert.equal(key('jefferson-nickel', 1944, '35% Silver'), 'jefferson-wartime');
  assert.equal(key('roosevelt-dime', 1964, '90% Silver'), 'roosevelt-silver');
  assert.equal(key('roosevelt-dime', 1965, 'Cu-Ni Clad'), 'roosevelt-dime');
  assert.equal(key('kennedy-half-dollar', 1964, '90% Silver'), 'kennedy-1964');
  assert.equal(key('kennedy-half-dollar', 1967, '40% Silver'), 'kennedy-40-silver');
  assert.equal(key('kennedy-half-dollar', 2005, 'Cu-Ni Clad'), 'kennedy-clad');
  assert.equal(key('kennedy-half-dollar', 1976, 'Cu-Ni Clad'), 'kennedy-bicentennial');
  assert.equal(key('kennedy-half-dollar', 1976, '40% Silver'), undefined);
  assert.equal(key('washington-quarter-classic', 1976, 'Cu-Ni Clad'), 'washington-bicentennial');
  assert.equal(key('standing-liberty-quarter', 1916), 'standing-liberty-quarter');
  assert.equal(key('standing-liberty-quarter', 1920), 'standing-liberty-type2');
  assert.equal(key('standing-liberty-quarter', 1926), 'standing-liberty-type3');
  assert.deepEqual(defaultCoinPhotos({ series_id: 'unavailable-series' }), {});
});

test('Uploads override each side independently and removal restores that side', () => {
  const defaults = defaultCoinPhotos(wheat);
  const coin = { ...wheat, photos: [uploaded('front-a', 'obverse', 0), uploaded('back-a', 'reverse', 1), uploaded('detail-a', 'additional', 2)] };
  const original = structuredClone(coin);
  const entries = coinPhotoEntries(coin);
  assert.deepEqual(entries.map(p => [p.url, p.reference]), [['front-a', false], ['back-a', false], ['detail-a', false]]);
  const noFront = { ...coin, photos: coin.photos.slice(1) };
  assert.deepEqual(coinPhotoEntries(noFront).map(p => [p.url, p.reference]), [[defaults.obverse, true], ['back-a', false], ['detail-a', false]]);
  const noBack = { ...coin, photos: [coin.photos[0], coin.photos[2]] };
  assert.equal(coinPhotoEntries(noBack)[1].url, defaults.reverse);
  assert.deepEqual(coin, original);
  assert.deepEqual(storedCoinImages({ ...wheat, photos: [] }), []);
  assert.deepEqual(imagePayload(storedCoinImages(coin)).photos, ['front-a', 'back-a', 'detail-a']);
});

test('Both album modes retain individual photos and metadata', () => {
  const coins = [
    { ...wheat, issue_id: 'issue', grade: 'MS-63', certification_number: '123', photos: [uploaded('front-a', 'obverse', 0)] },
    { ...wheat, id: 'test-2', issue_id: 'issue', grade: 'MS-64', certification_number: '456', photos: [uploaded('back-b', 'reverse', 0)] },
  ];
  const original = structuredClone(coins);
  const group = groupBySlot(coins, false).get('issue');
  assert.equal(slotContents(group, false, false).displayed.length, 2);
  assert.equal(slotContents(group, true, false).displayed.length, 1);
  assert.equal(coinPhotoEntries(group[0])[0].url, 'front-a');
  assert.equal(coinPhotoEntries(group[1])[1].url, 'back-b');
  assert.deepEqual(coins, original);
});

test('Legacy uploads remain available without treating default URLs as uploads', () => {
  const coin = { ...wheat, main_photo: '/uploads/front.jpg', photos: [] };
  assert.equal(coinPhotoEntries(coin)[0].url, '/uploads/front.jpg');
  assert.equal(coinPhotoEntries(coin)[1].reference, true);
  assert.deepEqual(storedCoinImages(coin), [{ url: '/uploads/front.jpg', kind: 'obverse' }]);
});
