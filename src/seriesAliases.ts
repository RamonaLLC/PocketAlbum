// Some catalog entries cover multiple designs or have a second ID in older albums.
export const seriesAliases: Record<string, string> = {
  'lincoln-cent-modern': 'lincoln-cent-memorial',
  'semiquincentennial-cent': 'lincoln-cent-2026',
  'semiquincentennial-nickel': 'jefferson-nickel-2026',
  'bust-half-dime': 'half-dime-1792',
  'semiquincentennial-dime': 'roosevelt-dime-2026',
  'washington-50-states-quarters': 'washington-50-state-quarters',
  'washington-america-the-beautiful-quarters': 'america-the-beautiful-quarters',
  'washington-crossing-delaware-quarters': 'washington-crossing-delaware-quarter',
  'semiquincentennial-quarters': 'quarters-2026-semiquincentennial',
  'semiquincentennial-half-dollar': 'kennedy-half-dollar-2026',
  'ike-dollar': 'eisenhower-dollar',
  'presidential-dollars': 'presidential-dollar',
  'draped-bust-large-cent': 'draped-bust-cent',
  'classic-head-large-cent': 'classic-head-cent',
  'coronet-head-large-cent': 'coronet-head-cent',
  'braided-hair-large-cent': 'braided-hair-cent',
  'two-cent-piece': 'two-cent',
  'liberty-head-nickel': 'liberty-nickel',
  'twenty-cent-piece': 'twenty-cent',
  'washington-quarter-classic': 'washington-quarter',
  'sacagawea-native-american-dollar': 'sacagawea-dollar',
  'quarter-eagle-gold': 'draped-bust-2-5',
  'three-dollar-gold': 'three-dollar',
  'four-dollar-stella-gold': '4-stella',
  'half-eagle-gold': 'draped-bust-5',
  'eagle-gold': 'draped-bust-10',
  'double-eagle-gold': 'liberty-head-20',
};


export function albumSeriesId(id: string, year?: number) {
  // Two older catch-all series span more than one modern catalog entry.
  if (id === 'lincoln-cent-modern' && year && year >= 2010) return 'lincoln-cent-shield';
  if (id === 'double-eagle-gold' && year && year >= 1907) return 'st-gaudens-20';
  return seriesAliases[id] ?? id;
}
