import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { buildSync } from 'esbuild';
import React from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const require = createRequire(import.meta.url);
const bundle = buildSync({
  entryPoints: ['src/components/CoinAlbum.tsx'],
  bundle: true, write: false, platform: 'node', format: 'cjs', packages: 'external',
}).outputFiles[0].text;
const component = { exports: {} };
new Function('require', 'module', 'exports', bundle)(require, component, component.exports);
const { CoinAlbum } = component.exports;

test('Every saved layout opens on the dated album page', () => {
  for (const layout of ['all', 'stack', 'series']) {
    const html = renderToStaticMarkup(React.createElement(CoinAlbum, {
      layout, series: { id: 'fugio-cents', name: 'Fugio Cent', start_year: 1787, end_year: 1787 },
      denomination: { id: 'denom_cent', name: 'One Cent' }, ownerId: 'user_devin',
      onBackToSeriesList() {},
    }));
    assert.match(html, /Official album/);
    assert.match(html, /Page 1 of 1/);
    assert.match(html, /One Cent/);
    assert.doesNotMatch(html, /Back to album|No coins in this stack yet|aria-label="Add coin"/);
  }
});
