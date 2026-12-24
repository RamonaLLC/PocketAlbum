import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import express from 'express';
import { imagePayload } from '../src/coinPhotoSlots.ts';
import { coinPhotoEntries } from '../src/coinPhotoView.ts';
import { defaultCoinPhotos } from '../src/coinDefaultPhotos.ts';

test('Only obverse or reverse photos can be the main photo', () => {
  assert.equal(imagePayload([{ kind: 'additional', url: 'detail' }]).main_photo, '');
  assert.equal(imagePayload([{ kind: 'reverse', url: 'back' }]).main_photo, 'back');
  assert.equal(imagePayload([{ kind: 'reverse', url: 'back' }, { kind: 'obverse', url: 'front' }]).main_photo, 'front');
});

test('Photo slots survive saving and editing a coin', async t => {
  const cwd = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), 'pocketalbum-photos-'));
  process.chdir(dir);
  const { db, initDatabase } = await import('../server/db.ts');
  const { default: router } = await import('../server/routes.ts');
  const app = express();
  app.use(express.json());
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => { server.close(); db.close(); process.chdir(cwd); rmSync(dir, { recursive: true }); });
  await once(server, 'listening');
  db.exec('BEGIN');
  initDatabase();
  db.exec('COMMIT');
  const issue = db.prepare('SELECT id FROM album_issues LIMIT 1').get();
  const base = 'http://127.0.0.1:' + server.address().port + '/collection/item';
  async function send(method, url, body) {
    return fetch(url, { method, headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  }
  const response = await send('POST', base, {
    owner_id: 'user_devin', issue_id: issue.id, condition_type: 'graded',
    ...imagePayload([{ kind: 'reverse', url: 'back' }, { kind: 'additional', url: 'detail' }, { kind: 'obverse', url: 'front' }]),
  });
  assert.equal(response.status, 201);
  const coin = await response.json();
  assert.equal(coin.main_photo, 'front');
  assert.deepEqual(coin.photos.map(p => p.photo_kind), ['obverse', 'reverse', 'additional']);
  const invalid = await send('PUT', base + '/' + coin.id, { photos: ['a', 'b'], photo_kinds: ['obverse', 'obverse'] });
  assert.equal(invalid.status, 400);
  const edited = await send('PUT', base + '/' + coin.id, {
    condition_type: 'graded', ...imagePayload([{ kind: 'additional', url: 'detail' }]),
  });
  assert.equal(edited.status, 200);
  const updated = await edited.json();
  assert.equal(updated.main_photo, '');
  assert.equal(updated.photos[0].is_main, 0);
  assert.equal(updated.photos[0].photo_kind, 'additional');

  const vdb = db.prepare("SELECT id FROM album_issues WHERE series_id = 'lincoln-cent-wheat' AND year = 1909 AND issue_name LIKE '%VDB%' LIMIT 1").get();
  assert.ok(vdb);
  const created = await send('POST', base, {
    owner_id: 'user_devin', issue_id: vdb.id, condition_type: 'graded', tpg: 'PCGS', grade: 'MS-63',
    certification_number: '12345678', ...imagePayload([]),
  });
  assert.equal(created.status, 201);
  const referenceCoin = await created.json();
  assert.equal(referenceCoin.series_id, 'lincoln-cent-wheat');
  assert.ok(referenceCoin.composition);
  assert.deepEqual(referenceCoin.photos, []);
  assert.deepEqual(coinPhotoEntries(referenceCoin).map(p => p.url), Object.values(defaultCoinPhotos(referenceCoin)));
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM coin_photos WHERE collection_item_id = ?').get(referenceCoin.id).n, 0);
  const custom = await send('PUT', base + '/' + referenceCoin.id, {
    condition_type: 'graded', tpg: 'PCGS', grade: 'MS-63', certification_number: '12345678',
    ...imagePayload([{ kind: 'obverse', url: 'custom-front' }, { kind: 'reverse', url: 'custom-back' }]),
  });
  assert.equal(custom.status, 200);
  const restored = await send('PUT', base + '/' + referenceCoin.id, {
    condition_type: 'graded', tpg: 'PCGS', grade: 'MS-63', certification_number: '12345678',
    ...imagePayload([{ kind: 'reverse', url: 'custom-back' }]),
  });
  const restoredCoin = await restored.json();
  assert.equal(restored.status, 200);
  assert.equal(coinPhotoEntries(restoredCoin)[0].reference, true);
  assert.equal(coinPhotoEntries(restoredCoin)[1].url, 'custom-back');
  assert.equal(restoredCoin.grade, 'MS-63');
  assert.equal(restoredCoin.certification_number, '12345678');
});
