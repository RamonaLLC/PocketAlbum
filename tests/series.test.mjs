import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync, statSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { once } from 'node:events';
import express from 'express';
import { seriesAliases, seriesPhotos } from '../src/seriesPhotos.ts';
import { seriesNotes } from '../src/seriesNotes.ts';
import { groupBySlot, orderedAlbumCoins, slotContents } from '../src/albumSlots.ts';
import { prepareAlbums } from '../server/albums.ts';
import { attributionPayload, editAttribution, errorTypes, varietyLabel, varietyTypes } from '../src/varietyTypes.ts';

test('Both pickers reopen listed and custom attributions without saving the Other placeholder', () => {
  assert.equal(new Set(varietyTypes.map(([id]) => id)).size, 24);
  assert.equal(new Set(errorTypes).size, 14);
  for (const [choice] of varietyTypes) {
    const entry = { entry_kind: 'variety', choice, detail: 'FS-101' };
    assert.deepEqual(editAttribution(attributionPayload(entry)), entry);
  }
  for (const choice of errorTypes) {
    const entry = { entry_kind: 'error', choice };
    assert.deepEqual(editAttribution(attributionPayload(entry)), entry);
  }
  for (const entry_kind of ['error', 'variety']) {
    const custom = { entry_kind, choice: 'Other', detail: 'Collector label' };
    assert.deepEqual(editAttribution(attributionPayload(custom)), custom);
  }
  assert.deepEqual(editAttribution({ entry_kind: 'variety', variety_id: 'Overdate', variety_name: '1817/4' }),
    { entry_kind: 'variety', choice: 'Other', detail: 'Overdate · 1817/4' });
  assert.equal(editAttribution({ entry_kind: 'variety', variety_id: 'Wide AM' }).choice, 'WAM');
});

test('Every active album maps to its first issue with a credited photo and a coin description', t => {
  const db = new DatabaseSync('data/coin_collector.db', { readOnly: true });
  t.after(() => db.close());
  const credits = readFileSync('public/specimens/series/credits.txt', 'utf8');
  const rows = db.prepare('SELECT id, start_year FROM coin_series WHERE active = 1').all();
  assert.ok(rows.length);
  for (const row of rows) {
    const key = seriesAliases[row.id] || row.id;
    const notes = seriesNotes[key];
    const photo = seriesPhotos[key];
    assert.equal(photo?.year, row.start_year, row.id);
    assert.ok(notes?.metal && notes.grams > 0 && notes.designer && notes.detail, row.id);
    if (photo.src.startsWith('/specimens/series/')) {
      assert.ok(statSync('public' + photo.src).size > 0);
      assert.ok(credits.includes(photo.src.split('/').pop()), row.id);
    } else {
      assert.equal(new URL(photo.src).protocol, 'https:');
      assert.ok(credits.includes(photo.src), row.id);
    }
  }
});

test('Catalog and collection listings use the earliest mint year first', async t => {
  const original = process.cwd();
  const dir = mkdtempSync(join(tmpdir(), 'pocketalbum-order-'));
  process.chdir(dir);
  const { db, initDatabase } = await import('../server/db.ts');
  const { default: router } = await import('../server/routes.ts');
  const app = express();
  app.use(express.json());
  app.use(router);
  const server = app.listen(0, '127.0.0.1');
  t.after(() => {
    server.close();
    db.close();
    process.chdir(original);
    rmSync(dir, { recursive: true });
  });
  await once(server, 'listening');
  db.exec('BEGIN');
  initDatabase();
  const get = async path => {
    const response = await fetch('http://127.0.0.1:' + server.address().port + path);
    assert.equal(response.status, 200, path);
    return response.json();
  };
  function oldestFirst(rows, key, label) {
    const years = rows.map(row => row[key]);
    assert.deepEqual(years, [...years].sort((a, b) => a - b), label);
  }
  const series = await get('/series');
  const catalog = db.prepare('SELECT id FROM coin_series WHERE active=1').all();
  const canonical = new Set(catalog.map(row => seriesAliases[row.id] || row.id));
  assert.deepEqual(new Set(series.map(row => row.id)), canonical);
  assert.equal(series.length, canonical.size);
  const cents = series.filter(row => row.denomination_id === series.find(s => s.id === 'fugio-cents').denomination_id);
  assert.equal(cents.filter(s => s.start_year === 1959).length, 1);
  assert.equal(cents.filter(s => s.start_year === 2026).length, 1);
  assert.equal((await get('/series/lincoln-cent-modern')).id, 'lincoln-cent-memorial');
  assert.equal((await get('/series/semiquincentennial-cent')).id, 'lincoln-cent-2026');
  const allSlots = new Set();
  oldestFirst(series, 'start_year', 'all series');
  for (const denomination of new Set(series.map(row => row.denomination_id))) {
    const group = await get('/series?denomination_id=' + denomination);
    assert.deepEqual(group.map(row => row.id), series.filter(row => row.denomination_id === denomination).map(row => row.id));
  }
  let count = 0;
  for (const album of series) {
    const slots = await get('/issues?series_id=' + album.id);
    assert.ok(slots.length, 'Empty album ' + album.id);
    for (const slot of slots) allSlots.add(slot.id);
    oldestFirst(slots, 'year', album.name);
    count += slots.length;
  }
  assert.equal(count, allSlots.size);
  assert.equal(count, db.prepare('SELECT COUNT(*) AS n FROM album_issues WHERE id=slot_id').get().n);
  for (const row of db.prepare('SELECT id,slot_id FROM album_issues').all()) {
    assert.ok(allSlots.has(row.slot_id), 'Lost issue ' + row.id);
  }
  t.diagnostic('Checked ' + series.length + ' albums and ' + count + ' active slots');
  for (const path of ['/issues/search', '/issues/search?q=morgan', '/collection?owner_id=user_devin']) {
    const rows = await get(path);
    assert.ok(rows.length > 1, path);
    oldestFirst(rows, 'year', path);
  }
  const recent = await get('/collection/recently-added?owner_id=user_devin&viewer_id=user_devin&limit=4');
  assert.equal(recent.length, 4);
  assert.ok(recent.every((row, i) => !i || row.created_at <= recent[i - 1].created_at));

  const insert = db.prepare(`INSERT INTO colonial_pattern_items
    (id,owner_id,category,subcategory,name,year,created_at,updated_at)
    VALUES (?, 'user_devin', 'Colonials', 'Order test', 'Test', ?, '2026', '2026')`);
  for (const year of [null, '1787', 'c. 1652', '1722–1724']) insert.run('test-' + year, year);
  const colonials = await get('/colonials?owner_id=user_devin&subcategory=Order%20test');
  assert.deepEqual(colonials.map(row => row.year), ['c. 1652', '1722–1724', '1787', null]);

  await t.test('Album layout saves independently for each account and survives a profile edit', async () => {
    const url = '/users/user_devin';
    const other = (await get('/users')).find(u => u.id !== 'user_devin');
    const save = async (data, status = 200) => {
      const res = await fetch('http://127.0.0.1:' + server.address().port + url, {
        method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
      });
      assert.equal(res.status, status);
    };
    assert.equal((await get(url)).album_layout, 'all');
    for (const layout of ['series', 'stack', 'all']) {
      await save({ album_layout: layout });
      await save({ about_me: 'Collector' });
      assert.equal((await get(url)).album_layout, layout);
      assert.equal((await get('/users/' + other.id)).album_layout, 'all');
    }
    await save({ album_layout: 'invalid' }, 400);
    assert.equal((await get(url)).album_layout, 'all');
  });

  await t.test('Date slots stay separate from multiple errors, named types and custom varieties', async () => {
    const slots = await get('/issues?series_id=lincoln-cent-memorial');
    const issue = slots.find(s => s.year === 1988 && s.mint === 'P');
    const denver = slots.find(s => s.year === 1988 && s.mint === 'D');
    const list = await get('/varieties?issue_id=' + issue.id);
    assert.deepEqual(list.map(v => [v.id, v.name]), varietyTypes);
    assert.deepEqual((await get('/varieties?issue_id=' + denver.id)).map(v => v.id), list.map(v => v.id));
    const edit = async (method, data, status, id = '') => {
      const response = await fetch('http://127.0.0.1:' + server.address().port + '/collection/item' + (id ? '/' + id : ''), {
        method, headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ owner_id: 'user_devin', issue_id: issue.id, condition_type: 'raw', ...data }),
      });
      const result = await response.json();
      assert.equal(response.status, status, result.error || method);
      return result;
    };
    const choice = { entry_kind: 'variety', variety_id: 'DDO', variety_name: 'FS-101' };
    await edit('POST', { ...choice, variety_id: 'unknown' }, 400);
    await edit('POST', { entry_kind: 'error', error_name: ' ' }, 400);
    await edit('POST', { entry_kind: 'variety' }, 400);
    const generic = await edit('POST', {}, 201);
    const variety = await edit('POST', choice, 201);
    assert.equal(varietyLabel(variety), 'DDO · FS-101');
    const typeOnly = await edit('POST', { entry_kind: 'variety', issue_id: denver.id, variety_id: 'RPD' }, 201);
    assert.equal(varietyLabel(typeOnly), 'RPD');
    const updated = await edit('PUT', { variety_id: 'DDR', variety_name: 'FS-802' }, 200, typeOnly.id);
    assert.equal(varietyLabel(updated), 'DDR · FS-802');
    const error = await edit('POST', { entry_kind: 'error', error_name: ' Off-center ' }, 201);
    const typed = await edit('POST', { entry_kind: 'variety', variety_name: 'My variety' }, 201);
    const clip = await edit('POST', attributionPayload({ entry_kind: 'error', choice: 'Clipped Planchet' }), 201);
    assert.equal(editAttribution(clip).choice, 'Clipped Planchet');
    assert.equal(error.error_name, 'Off-center');
    assert.equal(error.variety_name, null);
    assert.equal(typed.variety_id, null);
    const old = await edit('POST', { issue_id: 'lincoln-cent-modern_1959_P_1' }, 201);
    assert.equal(old.slot_id, slots.find(s => s.year === 1959 && s.mint === 'P').id);
    prepareAlbums(db);
    const coins = await get('/collection?owner_id=user_devin&series_id=lincoln-cent-memorial');
    const regular = groupBySlot(coins, false);
    assert.deepEqual(regular.get(issue.id).map(c => c.id), [generic.id]);
    assert.ok(regular.get(old.slot_id).some(c => c.id === old.id));
    assert.deepEqual(groupBySlot(coins, true).get(issue.id).map(c => c.id), [clip.id, error.id, variety.id, typed.id]);
    await edit('PUT', { entry_kind: 'date' }, 400, variety.id);
    const renamed = await edit('PUT', { entry_kind: 'variety', variety_id: null, variety_name: 'Collector label' }, 200, variety.id);
    assert.equal(renamed.variety_id, null);
    assert.equal(renamed.variety_name, 'Collector label');
    assert.equal((await edit('PUT', { error_name: 'Broadstrike' }, 200, error.id)).error_name, 'Broadstrike');
    const manual = await edit('PUT', attributionPayload({ entry_kind: 'error', choice: 'Other', detail: '  Foldover  ' }), 200, error.id);
    assert.equal(manual.error_name, 'Foldover');
    assert.equal(editAttribution(manual).choice, 'Other');
    const tripled = await edit('PUT', attributionPayload({ entry_kind: 'variety', choice: 'TDR' }), 200, typed.id);
    assert.equal(varietyLabel(tripled), 'TDR');
    await edit('DELETE', {}, 200, clip.id);
    const after = await get('/collection?owner_id=user_devin&series_id=lincoln-cent-memorial');
    assert.equal(groupBySlot(after, true).get(issue.id).length, 3);
    assert.equal(groupBySlot(after, false).get(issue.id).length, 1);

    const duplicate = await edit('POST', { grade: 'MS-65', condition_type: 'graded' }, 201);
    const differentMint = await edit('POST', { issue_id: denver.id }, 201);
    const saved = await get('/collection?owner_id=user_devin&series_id=lincoln-cent-memorial');
    const dateSlots = groupBySlot(saved, false);
    assert.equal(dateSlots.size, regular.size + 1, 'Only the new mint increases completion');
    const duplicates = dateSlots.get(issue.id);
    assert.deepEqual(duplicates.map(c => c.id), [generic.id, duplicate.id]);
    assert.equal(dateSlots.get(denver.id)[0].id, differentMint.id);
    const all = slotContents(duplicates, false, false);
    assert.equal(all.displayed.length, 2);
    assert.ok(all.showAddSlot && !all.isStack);
    const stack = slotContents(duplicates, true, false);
    assert.ok(stack.isStack && stack.showAddButton && !stack.showAddSlot);
    assert.equal(stack.displayed.length, 1);
    assert.ok(slotContents([generic], true, false).showAddButton);
    for (const stacked of [true, false]) {
      const visitor = slotContents(duplicates, stacked, true);
      assert.ok(!visitor.showAddButton && !visitor.showAddSlot);
    }
    const seriesCoins = orderedAlbumCoins(slots, dateSlots);
    oldestFirst(seriesCoins, 'year', 'stacked series');
    assert.deepEqual(new Set(seriesCoins.map(c => c.id)), new Set([generic.id, duplicate.id, differentMint.id, old.id]));
    assert.ok(orderedAlbumCoins(slots, groupBySlot(saved, true)).every(c => c.entry_kind !== 'date'));
    await edit('DELETE', {}, 200, duplicate.id);
    const remaining = await get('/collection?owner_id=user_devin&series_id=lincoln-cent-memorial');
    assert.equal(groupBySlot(remaining, false).get(issue.id)[0].id, generic.id);
  });
});
