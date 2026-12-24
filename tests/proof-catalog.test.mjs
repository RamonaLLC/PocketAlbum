import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { prepareProofAlbums, proofDatesForSeries } from '../server/proofCatalog.ts';
import { FACEBOOK_PAGE_ID, FACEBOOK_PAGE_URL } from '../src/facebookPage.ts';

test('Proof dates retain mint marks and exclude non-proof issues', () => {
  const wheat = proofDatesForSeries('lincoln-cent-wheat');
  assert.ok(wheat.includes('1909-P'));
  assert.ok(wheat.includes('1936-P'));
  assert.ok(!wheat.includes('1909-S'));
  assert.ok(!wheat.includes('1917-P'));
  const memorial = proofDatesForSeries('lincoln-cent-memorial');
  for (const year of [1965, 1966, 1967]) assert.ok(!memorial.some(d => d.startsWith(year + '-')));
  assert.ok(proofDatesForSeries('lincoln-cent-shield').includes('2019-W'));
  assert.deepEqual(proofDatesForSeries('twenty-cent'), ['1875-P','1876-P','1877-P','1878-P']);
});

test('Preparing proofs is repeatable and preserves existing issue IDs', () => {
  const db = new DatabaseSync(':memory:');
  try {
    db.exec(`
      CREATE TABLE album_series(id TEXT, start_year INTEGER, end_year INTEGER, denomination_id TEXT);
      INSERT INTO album_series VALUES ('indian-cent',1859,1909,'denom_cent'),('silver-commemorative',1892,1954,'denom_commem');
      CREATE TABLE coin_issues(id TEXT PRIMARY KEY, series_id TEXT, year INTEGER, mint TEXT, mint_id TEXT,
        mint_mark TEXT, has_mint_mark INTEGER, issue_name TEXT, issue_type TEXT, finish TEXT,
        display_order INTEGER, active INTEGER);
      INSERT INTO coin_issues VALUES ('old-proof','indian-cent',1909,'P',NULL,'',0,'1909 Proof','Proof','Proof',1,1);
      INSERT INTO coin_issues VALUES ('import-alias','indian-cent',1909,'P',NULL,'',0,'1909','Business Strike','Circulating',1,1);
      INSERT INTO coin_issues VALUES ('business','indian-cent',1909,'P',NULL,'',0,'1909','Business Strike','Circulating',1,1);
      CREATE TEMP TABLE album_issues AS SELECT *, id AS slot_id FROM coin_issues;
      CREATE UNIQUE INDEX album_id ON album_issues(id);
      UPDATE album_issues SET slot_id='old-proof' WHERE id='import-alias';
    `);
    prepareProofAlbums(db);
    prepareProofAlbums(db);
    const slots = db.prepare('SELECT id,slot_id FROM album_issues WHERE id IN (?,?,?)').all('old-proof','business','proof:indian-cent:1909-P');
    const byId = Object.fromEntries(slots.map(row => [row.id,row.slot_id]));
    assert.equal(byId['old-proof'], 'proof:indian-cent:1909-P');
    assert.equal(byId.business, 'business');
    assert.equal(db.prepare("SELECT slot_id FROM album_issues WHERE id='import-alias'").get().slot_id, 'proof:indian-cent:1909-P');
    assert.equal(db.prepare("SELECT COUNT(*) n FROM coin_issues WHERE id LIKE 'proof:indian-cent:%'").get().n, 51);
    assert.equal(db.prepare("SELECT COUNT(*) n FROM coin_issues WHERE id LIKE 'proof:silver-commemorative:%'").get().n, 0);
    assert.equal(db.prepare("SELECT id FROM coin_issues WHERE id='old-proof'").get().id, 'old-proof');
  } finally { db.close(); }
});

test('Facebook links target the corrected Page', () => {
  assert.equal(FACEBOOK_PAGE_ID, '61594485504411');
  assert.equal(FACEBOOK_PAGE_URL, 'https://www.facebook.com/profile.php?id=61594485504411');
});
