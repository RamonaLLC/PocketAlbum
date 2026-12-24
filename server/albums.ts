import type { DatabaseSync } from 'node:sqlite';
import { albumSeriesId, seriesAliases } from '../src/seriesAliases.ts';

// Dates missing from the original sample albums. Both views use these same slots.
const additionalDates: Record<string, string> = {
  'barber-dime': '1907-D 1908-D 1908-O 1908-P 1912-D',
  'barber-quarter': '1909-S',
  'classic-head-5': '1838-D',
  'gobrecht-dollar': '1836-P 1838-P 1839-P',
  'gold-commemorative': '1915-S',
  'gold-dollar': '1862-P',
  'indian-10': '1908-D',
  'indian-2-5': '1911-D',
  'indian-5': '1912-S 1913-S',
  'jefferson-nickel': '1979-S 1981-S',
  'kennedy-half-dollar': '1981-S',
  'liberty-head-10': '1839-P 1842-P 1846-O 1854-O 1865-S 1866-P 1866-S 1873-P',
  'liberty-head-2-5': '1843-C 1843-D 1843-O 1846-D 1848-P 1859-P 1860-P 1862-P',
  'liberty-head-20': '1854-P 1861-S 1866-P 1866-S 1873-S 1906-D',
  'liberty-head-5': '1840-D 1840-P 1841-D 1842-C 1842-D 1843-D 1843-O 1846-D 1846-P 1847-P 1848-D 1853-D 1854-D 1855-D 1857-S 1859-D 1860-D 1866-S 1873-P 1901-S',
  'liberty-seated-dime': '1838-P 1839-O 1840-O 1840-P 1853-O 1854-O 1854-P 1856-P 1873-CC 1873-S 1874-CC 1874-P 1874-S 1875-CC 1875-S',
  'liberty-seated-dollar': '1873-CC 1873-S',
  'liberty-seated-half-dime': '1840-O 1853-O 1854-O 1855-O 1863-S 1872-S',
  'liberty-seated-half-dollar': '1840-P 1842-O 1842-P 1844-O 1845-O 1846-O 1846-P 1853-O 1854-O 1854-P 1855-O 1855-S 1861-O 1866-P 1866-S 1873-CC 1873-S 1874-CC 1874-P 1874-S 1876-P',
  'liberty-seated-quarter': '1839-P 1840-O 1842-O 1853-O 1853-P 1854-O 1855-O 1855-P 1855-S 1856-S 1857-O 1861-P 1863-P 1873-CC 1873-P 1873-S 1874-S 1876-CC 1877-S',
  'lincoln-cent-memorial': '1979-S 1981-S 1990-S 1999-S',
  'presidential-dollar': '2007-D',
  'roosevelt-dime': '1953-S 1968-S 1975-S 1981-S 1983-S',
  'sacagawea-dollar': '2000-D 2000-W 2007-D',
  'silver-commemorative': '1922-P 1928-P',
  'susan-b-anthony-dollar': '1979-S 1981-S',
  'trade-dollar': '1875-S 1876-CC',
  'washington-quarter': '1970-S 1979-S 1981-S',
};

function mintKey(mint: string) {
  return mint || 'P';
}

// Two catalog imports use different series and issue IDs. Build a single
// read model per server session without rewriting anyone's collection.
export function prepareAlbums(db: DatabaseSync) {
  db.exec(`
    DROP TABLE IF EXISTS temp.album_series;
    DROP TABLE IF EXISTS temp.album_issues;
    CREATE TEMP TABLE album_series AS SELECT * FROM coin_series WHERE active=1;
    CREATE UNIQUE INDEX album_series_id ON album_series(id);
    UPDATE album_series SET denomination_id='denom_two_cent' WHERE id='two-cent';
    UPDATE album_series SET denomination_id='denom_three_cent' WHERE id IN ('three-cent-silver','three-cent-nickel');
    CREATE TEMP TABLE album_issues AS SELECT *, id AS slot_id FROM coin_issues WHERE active=1;
    CREATE UNIQUE INDEX album_issue_id ON album_issues(id);
    CREATE INDEX album_issue_dates ON album_issues(series_id,year,mint);
  `);
  const aliases = Object.keys(seriesAliases);
  const hide = db.prepare('DELETE FROM album_series WHERE id=?');
  const canonicalSlot = db.prepare(`
    SELECT id FROM album_issues WHERE series_id=? AND year=? AND COALESCE(NULLIF(mint,''),'P')=? AND id=slot_id
      AND id NOT LIKE 'proof:%' AND lower(COALESCE(issue_type,'')) != 'proof'
      AND lower(issue_name) NOT LIKE '%proof%'
    ORDER BY display_order, id LIMIT 1
  `);
  const rows = db.prepare('SELECT id,year,mint FROM album_issues WHERE series_id=?');
  const assign = db.prepare('UPDATE album_issues SET series_id=?, slot_id=? WHERE id=?');
  // Inside a single series the two imports sometimes differ only by the
  // spelled-out mint, "Key Date", etc. Keep genuinely distinct designs
  // (for example the three 2016-W centennial coins) in independent slots.
  const imported = db.prepare(`
    SELECT a.id, a.series_id, a.issue_name, b.id AS other, b.issue_name AS label
    FROM album_issues a JOIN album_issues b
      ON a.series_id=b.series_id AND a.year=b.year
      AND COALESCE(NULLIF(a.mint,''),'P')=COALESCE(NULLIF(b.mint,''),'P')
    WHERE a.id LIKE 'US-%' AND b.id NOT LIKE 'US-%' AND b.id NOT LIKE 'catalog-%'
  `).all();
  for (const { id, series_id, issue_name, other, label } of imported) {
    const name = String(label);
    if (name === issue_name || /^\d{4}(-[A-Z]+)?( Key Date| Steel| King of Morgans| Flying Eagle| Liberty Cap)?$/.test(name)
      || (name.endsWith('Small Letters') && String(issue_name).includes('Small Letters'))
      || (name.endsWith('Type 2') && String(issue_name).includes('Variety 2'))
      || (name.endsWith('-L on Ribbon') && String(issue_name).includes('on Ribbon'))) {
      assign.run(series_id, id, other);
    }
  }
  for (const alias of aliases) {
    hide.run(alias);
    for (const row of rows.all(alias)) {
      const id = albumSeriesId(alias, Number(row.year));
      const slot = canonicalSlot.get(id, row.year, mintKey(String(row.mint)));
      assign.run(id, slot?.id ?? row.id, row.id);
    }
  }

  // Older imported slots often omit composition. Fill the read model from a
  // matching catalog issue when the name matches or the composition is unique.
  // Keep ambiguous dates empty so a different metal is never inferred here.
  db.exec(`
    UPDATE album_issues AS a SET composition = COALESCE(
      (SELECT b.composition FROM album_issues b
       WHERE b.series_id=a.series_id AND b.year=a.year
         AND COALESCE(NULLIF(b.mint,''),'P')=COALESCE(NULLIF(a.mint,''),'P')
         AND b.issue_name=a.issue_name AND NULLIF(b.composition,'') IS NOT NULL LIMIT 1),
      (SELECT CASE WHEN COUNT(DISTINCT b.composition)=1 THEN MIN(b.composition) END
       FROM album_issues b WHERE b.series_id=a.series_id AND b.year=a.year
         AND COALESCE(NULLIF(b.mint,''),'P')=COALESCE(NULLIF(a.mint,''),'P')
         AND NULLIF(b.composition,'') IS NOT NULL)
    ) WHERE NULLIF(a.composition,'') IS NULL;
  `);

  const addIssue = db.prepare(`
    INSERT OR IGNORE INTO coin_issues (id, series_id, year, mint, mint_mark, has_mint_mark, issue_name, display_order)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  const addSlot = db.prepare('INSERT INTO album_issues SELECT *, id FROM coin_issues WHERE id=? AND active=1');
  const albums = db.prepare('SELECT id, start_year, end_year FROM album_series').all();
  for (const album of albums) {
    const series = String(album.id);
    for (const date of additionalDates[series]?.split(' ') ?? []) {
      const [year, mint] = date.split('-');
      if (+year < Number(album.start_year) || +year > Number(album.end_year)) continue;
      if (canonicalSlot.get(series, +year, mint)) continue;
      const id = 'catalog-' + series + '-' + date;
      const mark = mint === 'P' ? '' : mint;
      if (addIssue.run(id, series, +year, mint, mark, mark ? 1 : 0, mark ? date : year, 10000).changes) addSlot.run(id);
    }
  }
}
