import { test } from 'node:test';
import assert from 'node:assert/strict';
import { albumRoute, goToCatalog, goToSection, pushAlbumRoute, pushAlbumOverlay,
  returnFromAlbumRoute, returnFromAlbumOverlay } from '../src/albumNavigation.ts';

function withHistory(run) {
  const previousWindow = globalThis.window;
  const entries = [{ otherState: true }];
  let index = 0;
  globalThis.window = { history: {
    get state() { return entries[index]; },
    pushState(state) { entries.splice(++index, Infinity, state); },
    replaceState(state) { entries[index] = state; },
    back() { if (index > 0) index--; },
    forward() { if (index + 1 < entries.length) index++; },
  } };
  try { run(); } finally {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  }
}

test('Every category returns from editor to album to its own catalog', () => withHistory(() => {
  goToCatalog('coins', 'denom_cent', true);
  for (const [category, seriesId, denominationId] of [
    ['coins', 'lincoln', 'denom_cent'],
    ['commemoratives', 'silver-commemorative', 'denom_commem'],
  ]) {
    goToCatalog(category, denominationId);
    pushAlbumRoute({ page: 'album', category, seriesId, denominationId });
    pushAlbumRoute({ page: 'add', seriesId, issueId: '1909', kind: 'date' });
    assert.equal(returnFromAlbumRoute('album', seriesId), false);
    assert.equal(returnFromAlbumRoute('add', 'wrong'), false);
    assert.equal(returnFromAlbumRoute('add', seriesId), true);
    assert.equal(albumRoute().page, 'album');
    assert.equal(returnFromAlbumRoute('album', seriesId, category), true);
    assert.equal(albumRoute().page, 'catalog');
    assert.equal(albumRoute().category, category);
    assert.equal(albumRoute().denominationId, denominationId);
  }
  assert.equal(window.history.state.otherState, true);
}));

test('Details, editing, stack and date choices return to their immediate parent', () => withHistory(() => {
  goToCatalog('coins', 'denom_cent', true);
  pushAlbumRoute({ page: 'album', category: 'coins', seriesId: 'lincoln' });
  pushAlbumOverlay({ type: 'stack', stackId: '1909' });
  pushAlbumOverlay({ type: 'detail', stackId: '1909', coinId: 'copy1' });
  pushAlbumOverlay({ type: 'edit', stackId: '1909', coinId: 'copy1' });
  assert.equal(returnFromAlbumOverlay('edit', 'lincoln'), true);
  assert.equal(albumRoute().overlay.type, 'detail');
  assert.equal(returnFromAlbumOverlay('detail', 'lincoln'), true);
  assert.equal(albumRoute().overlay.type, 'stack');
  pushAlbumOverlay({ type: 'choice', issueId: '1909', stackId: '1909' });
  pushAlbumRoute({ page: 'add', seriesId: 'lincoln', issueId: '1909', kind: 'variety' }, true);
  assert.equal(returnFromAlbumRoute('add', 'lincoln'), true);
  assert.equal(albumRoute().overlay.type, 'stack');
  assert.equal(returnFromAlbumOverlay('stack', 'lincoln'), true);
  assert.equal(albumRoute().overlay, undefined);
}));

test('Section and category history does not reopen a different album', () => withHistory(() => {
  goToCatalog('coins', 'denom_cent', true);
  pushAlbumRoute({ page: 'album', category: 'coins', seriesId: 'lincoln' });
  goToSection('news', 'coins');
  goToCatalog('commemoratives');
  pushAlbumRoute({ page: 'album', category: 'commemoratives', seriesId: 'silver' });
  returnFromAlbumRoute('album', 'silver', 'commemoratives');
  assert.equal(albumRoute().category, 'commemoratives');
  window.history.back();
  assert.equal(albumRoute().page, 'section');
  assert.equal(albumRoute().tab, 'news');
}));
