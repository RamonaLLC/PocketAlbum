import type { DatabaseSync } from 'node:sqlite';
import referenceDates from './proofDates.json';

// Date ranges confirmed by the cited proof-set references. These supplement
// the mintage tables where proof dates are published separately.
const programs: Record<string, { first: number; last: number; mint: string; source: string }> = {
  'capped-bust-half-dollar': { first: 1817, last: 1839, mint: 'P', source: 'https://www.pcgs.com/setregistry/composite/1632' },
  'twenty-cent': { first: 1875, last: 1878, mint: 'P', source: 'https://www.pcgs.com/setregistry/composite/116' },
  'two-cent': { first: 1864, last: 1873, mint: 'P', source: 'https://www.pcgs.com/news/Collecting-Two-cent-Pieces-1864-1873' },
  'three-cent-silver': { first: 1851, last: 1873, mint: 'P', source: 'https://www.pcgs.com/coinfacts/coin/3696' },
  'three-cent-nickel': { first: 1865, last: 1889, mint: 'P', source: 'https://www.pcgs.com/setregistry/composite/54' },
  'liberty-seated-half-dime': { first: 1858, last: 1873, mint: 'P', source: 'https://www.pcgs.com/setregistry/half-dimes/liberty-seated-half-dimes-major-sets/liberty-seated-half-dimes-proof-1858-1873/alltimeset/150943' },
  'liberty-seated-dime': { first: 1858, last: 1891, mint: 'P', source: 'https://www.pcgs.com/setregistry/composite/183' },
  'gold-dollar': { first: 1849, last: 1889, mint: 'P', source: 'https://www.ngccoin.com/coin-explorer/united-states/gold-dollars/gold-dollars-1849-1889/' },
  'three-dollar': { first: 1854, last: 1889, mint: 'P', source: 'https://www.pcgs.com/setregistry/composite/99' },
  'liberty-head-2-5': { first: 1859, last: 1907, mint: 'P', source: 'https://www.pcgs.com/setregistry/u-s-coins/liberty-head-2-1-gold-major-sets/liberty-head-2-1-gold-proof-1859-1907/605' },
  'indian-10': { first: 1908, last: 1915, mint: 'P', source: 'https://coinweek.com/eagles-indian-head-eagle-with-motto-1908-1933/' },
  'lincoln-cent-shield': { first: 2010, last: 2025, mint: 'S', source: 'https://www.pcgs.com/setregistry/lincoln-cents-specialty-sets/lincoln-cents-specialty-sets/lincoln-cents-complete-variety-set-proof-1909-present/composition/1946' },
  'washington-50-state-quarters': { first: 1999, last: 2008, mint: 'S', source: 'https://www.usmint.gov/coins/coin-sets/proof-sets-proof_set/' },
  'washington-dc-territories-quarters': { first: 2009, last: 2009, mint: 'S', source: 'https://www.usmint.gov/coins/coin-sets/proof-sets-proof_set/' },
  'america-the-beautiful-quarters': { first: 2010, last: 2021, mint: 'S', source: 'https://www.usmint.gov/coins/coin-sets/proof-sets-proof_set/' },
  'american-women-quarters': { first: 2022, last: 2025, mint: 'S', source: 'https://www.usmint.gov/coins/coin-sets/proof-sets-proof_set/' },
};

type ProofReference = { dates: string[]; source: string };
export function proofDatesForSeries(seriesId: string): string[] {
  const reference = (referenceDates as Record<string, ProofReference>)[seriesId];
  const dates = new Set(reference?.dates ?? []);
  const program = programs[seriesId];
  if (program) {
    for (let year = program.first; year <= program.last; year++) dates.add(year + '-' + program.mint);
  }
  if (seriesId === 'lincoln-cent-wheat') dates.delete('1909-S');
  if (seriesId === 'liberty-seated-half-dime') dates.add('1837-P');
  if (seriesId === 'capped-bust-dime') for (const date of ['1820-P', '1821-P', '1834-P']) dates.add(date);
  if (seriesId === 'eisenhower-dollar' && dates.delete('1976-P')) dates.add('1976-S');
  if (seriesId === 'lincoln-cent-shield') dates.add('2019-W');
  if (seriesId === 'jefferson-nickel') { dates.add('2024-S'); dates.add('2025-S'); }
  if (seriesId === 'american-innovation-dollar') { dates.add('2024-S'); dates.add('2025-S'); }
  return [...dates].sort();
}

// Add stable, selectable proof issues to the catalog and the album read model.
// Existing collection records keep their original issue IDs.
export function prepareProofAlbums(db: DatabaseSync) {
  db.exec('CREATE INDEX IF NOT EXISTS temp.album_issue_slots ON album_issues(slot_id)');
  db.exec(`UPDATE album_issues SET slot_id=id
    WHERE lower(issue_type)='proof' OR
      (lower(issue_name) LIKE '%proof%' AND lower(issue_name) NOT LIKE '%prooflike%'
       AND lower(issue_name) NOT LIKE '%proof-like%')`);
  const series = db.prepare(`SELECT s.id, s.start_year, s.end_year FROM album_series s
    WHERE s.denomination_id != 'denom_commem'`).all() as { id: string; start_year: number; end_year: number }[];
  const insert = db.prepare(`INSERT OR IGNORE INTO coin_issues
    (id, series_id, year, mint, mint_id, mint_mark, has_mint_mark, issue_name, issue_type, finish, display_order, active)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'Proof', 'Proof', ?, 1)`);
  const copy = db.prepare('INSERT OR IGNORE INTO album_issues SELECT *, id FROM coin_issues WHERE id=?');
  const alias = db.prepare(`UPDATE album_issues SET slot_id=? WHERE series_id=? AND year=?
    AND CASE WHEN upper(COALESCE(mint,'')) IN ('','NONE','P','PHILADELPHIA') THEN 'P' ELSE upper(mint) END=?
    AND id != ? AND id NOT LIKE 'proof:%'
    AND (lower(issue_type)='proof' OR lower(issue_name) LIKE '%proof%')
    AND lower(issue_name) NOT LIKE '%prooflike%' AND lower(issue_name) NOT LIKE '%proof-like%'`);
  const flatten = db.prepare(`UPDATE album_issues SET slot_id=?
    WHERE slot_id IN (SELECT id FROM album_issues WHERE slot_id=?)`);
  const mintIds: Record<string, string> = { P: 'mint_philadelphia', S: 'mint_san_francisco', D: 'mint_denver',
    W: 'mint_west_point', O: 'mint_new_orleans', CC: 'mint_carson_city', C: 'mint_charlotte' };
  for (const item of series) {
    for (const date of proofDatesForSeries(item.id)) {
      const [yearText, mint] = date.split('-');
      const year = Number(yearText);
      if (!year || year < item.start_year || year > item.end_year || !mintIds[mint]) continue;
      const id = 'proof:' + item.id + ':' + date;
      const mark = mint === 'P' ? '' : mint;
      insert.run(id, item.id, year, mint, mintIds[mint], mark, mark ? 1 : 0,
        year + (mark ? '-' + mark : '') + ' Proof', year);
      copy.run(id);
      alias.run(id, item.id, year, mint, id);
      // Imported records may already point to a proof alias. Resolve those
      // links too, so their existing collection items open in the same slot.
      flatten.run(id, id);
    }
  }
}
