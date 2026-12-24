// Refresh factual year/mint pairs from the linked public mintage tables.
// Run manually. The app uses the checked-in output and needs no network access.
import { writeFile } from 'node:fs/promises';

const base = 'https://coinmintages.com/';
const sources = {
  'flowing-hair-large-cent': 'flowing-hair-large-cent',
  'liberty-cap-cent': 'liberty-cap-large-cents-mintage',
  'draped-bust-cent': 'draped-bust-large-cents-mintage',
  'coronet-head-cent': 'matron-head-large-cents-mintage',
  'flying-eagle-cent': 'flying-eagle-cents-mintage',
  'indian-cent': 'indian-head-cents-mintage',
  'lincoln-cent-wheat': 'lincoln-cents-wheat-reverse-mintage',
  'lincoln-cent-memorial': 'lincoln-cents-memorial-reverse-mintage',
  'shield-nickel': 'shield-nickels-mintage',
  'liberty-nickel': 'liberty-nickels-mintage',
  'buffalo-nickel': 'buffalo-nickels-mintage',
  'jefferson-nickel': 'jefferson-nickels-mintage',
  'flowing-hair-half-dime': 'flowing-hair-half-dimes-mintage',
  'draped-bust-half-dime': 'draped-bust-half-dimes-mintage',
  'capped-bust-half-dime': 'capped-bust-half-dimes',
  'liberty-seated-half-dime': 'https://seatedlibertyhalfdime.com/',
  'draped-bust-dime': 'https://drapedbustdime.com/',
  'capped-bust-dime': 'capped-bust-dimes-mintage',
  'liberty-seated-dime': 'https://libertyseateddime.com/liberty-seated-dime-mintages/',
  'barber-dime': 'barber-dimes-mintage',
  'mercury-dime': 'mercury-dimes-mintage',
  'roosevelt-dime': 'roosevelt-dime-mintage',
  'draped-bust-quarter': 'draped-bust-quarter',
  'capped-bust-quarter': 'capped-bust-quarters-mintage',
  'liberty-seated-quarter': 'liberty-seated-quarters-mintage',
  'barber-quarter': 'barber-quarters-mintage',
  'standing-liberty-quarter': 'standing-liberty-quarters-mintage',
  'washington-quarter': 'washington-quarter-mintage',
  'flowing-hair-half-dollar': 'https://flowinghairhalfdollar.com/',
  'draped-bust-half-dollar': 'draped-bust-half-dollars-mintage',
  'capped-bust-half-dollar': 'capped-bust-half-dollars-mintage',
  'liberty-seated-half-dollar': 'https://seatedlibertyhalfdollar.com/proof-seated-liberty-half-dollars/',
  'barber-half-dollar': 'barber-half-dollars-mintage',
  'walking-liberty-half-dollar': 'walking-liberty-half-dollars-mintage',
  'franklin-half-dollar': 'franklin-half-dollars-mintage',
  'kennedy-half-dollar': 'kennedy-half-dollars-mintage',
  'flowing-hair-dollar': 'flowing-hair-dollar',
  'draped-bust-dollar': 'draped-bust-dollars-mintage',
  'liberty-seated-dollar': 'liberty-seated-dollars-mintage',
  'morgan-dollar': 'morgan-dollars-mintage',
  'peace-dollar': 'peace-dollars-mintage',
  'eisenhower-dollar': 'eisenhower-dollars-mintage',
  'susan-b-anthony-dollar': 'susan-b-anthony-dollars-mintage',
  'sacagawea-dollar': 'sacagawea-dollars-mintage',
  'presidential-dollar': 'presidential-dollar-mintage',
  'american-innovation-dollar': 'american-innovation-dollar-mintage',
  'indian-2-5': 'indian-head-quarter-eagles-mintage',
  'liberty-head-10': 'https://libertygoldeagle.com/proof-liberty-head-gold-eagles/',
  'liberty-head-5': 'https://libertyhalfeagle.com/proof-liberty-head-half-eagles/',
  'liberty-head-20': 'https://libertydoubleeagle.org/proof-liberty-double-eagles/',
  'st-gaudens-20': 'saint-gaudens-double-eagle-mintage',
  'indian-5': 'https://indianhalfeagle.com/proof-indian-half-eagles/',
};

const plain = html => html.replace(/<[^>]*>/g, '').replace(/&nbsp;/gi, ' ').replace(/&#8211;|&ndash;/g, '–').trim();
const result = {};
for (const [series, path] of Object.entries(sources)) {
  let url = path.startsWith('https://') ? path : base + path + '/';
  try {
    let response = await fetch(url, { signal: AbortSignal.timeout(12000) });
    if (!response.ok) throw new Error('HTTP ' + response.status);
    const html = await response.text();
    url = response.url;
    const tables = html.match(/<table\b[\s\S]*?<\/table>/gi) ?? [];
    const dates = new Set();
    for (const row of tables.join('').matchAll(/<tr\b[^>]*>([\s\S]*?)<\/tr>/gi)) {
      const label = plain(row[1].match(/<td\b[^>]*>([\s\S]*?)<\/td>/i)?.[1] ?? '');
      if ((!url.includes('/proof-') && !/\bproof\b/i.test(label)) || /proof.?like|non.?proof|\bSMS\b/i.test(label)) continue;
      const match = label.match(/\b(1[4-9]\d{2}|20\d{2})(?:\s*[-–]\s*(CC|[PDSOCW])\b)?/i);
      if (match && +match[1] >= 1817 && ![1965, 1966, 1967].includes(+match[1])
        && !(series === 'st-gaudens-20' && +match[1] === 1933)) {
        dates.add(match[1] + '-' + (match[2]?.toUpperCase() || 'P'));
      }
    }
    if (dates.size) result[series] = { source: url, dates: [...dates].sort() };
    else console.warn('No explicit proof rows:', series, url);
  } catch (error) { console.warn('Unavailable:', series, error.message); }
}
await writeFile(new URL('../server/proofDates.json', import.meta.url), JSON.stringify(result, null, 2) + '\n');
console.log('Saved proof dates for', Object.keys(result).length, 'series.');
