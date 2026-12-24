// First-year specifications for the pictured type, not later alloy or weight changes.
// Sources and exceptions are listed with the photographs in specimens/series/credits.txt.
function issue(metal: string, grams: number, designer: string, detail: string, title?: string) {
  return { metal, grams, designer, detail, title };
}

const copper = 'Copper';
const nickel = '75% copper, 25% nickel';
const bronze = '95% copper bronze';
const zinc = 'Copper-plated zinc';
const silver = '90% silver, 10% copper';
const earlySilver = '89.24% silver, 10.76% copper';
const clad = 'Copper-nickel clad copper';
const brass = 'Manganese brass clad copper';
const gold = '90% gold, 10% copper';
const earlyGold = '91.67% gold';
const scot = 'Robert Scot';
const reich = 'John Reich';
const kneass = 'William Kneass';
const gobrecht = 'Christian Gobrecht';
const longacre = 'James B. Longacre';
const barber = 'Charles E. Barber';
const brenner = 'Victor D. Brenner';
const weinman = 'Adolph A. Weinman';
const saintGaudens = 'Augustus Saint-Gaudens';
const pratt = 'Bela Lyon Pratt';
const gasparro = 'Frank Gasparro';
const sinnock = 'John R. Sinnock';

export const seriesNotes: Record<string, ReturnType<typeof issue>> = {
  'liberty-cap-half-cent': issue(copper, 6.74, 'Disputed', 'Liberty faced left only in the first year.'),
  'draped-bust-half-cent': issue(copper, 5.44, scot, 'The reverse spells out the value above the fraction 1/200.'),
  'classic-head-half-cent': issue(copper, 5.44, reich, 'Look for LIBERTY on the narrow band in her curls.'),
  'braided-hair-half-cent': issue(copper, 5.44, gobrecht, 'The 1840 issue was struck only as a proof.'),

  'fugio-cents': issue(copper, 10.21, 'Inspired by Benjamin Franklin', 'The sundial pairs “Fugio” (I fly) with “Mind Your Business.”'),
  'flowing-hair-large-cent': issue(copper, 13.48, 'Henry Voigt, dies', 'The 15 links on the reverse stood for the 15 states.'),
  'draped-bust-cent': issue(copper, 10.89, scot, 'A ribbon gathers Liberty’s hair at the nape of her neck.'),
  'classic-head-cent': issue(copper, 10.89, reich, 'Thirteen stars surround Liberty’s headband and curls.'),
  'coronet-head-cent': issue(copper, 10.89, scot, 'Collectors also call this portrait the Matron Head.'),
  'braided-hair-cent': issue(copper, 10.89, gobrecht, 'Follow the braid from Liberty’s forehead to the bun behind her coronet.'),
  'flying-eagle-cent': issue('88% copper, 12% nickel', 4.67, longacre, 'The 1856 pattern introduced the smaller cent.'),
  'indian-cent': issue('88% copper, 12% nickel', 4.67, longacre, 'Only the 1859 reverse has a laurel wreath.'),
  'lincoln-cent-wheat': issue(bronze, 3.11, brenner, 'Some 1909 cents show V.D.B. between the wheat stalks.'),
  'lincoln-cent-memorial': issue(bronze, 3.11, 'V. D. Brenner & F. Gasparro', 'Lincoln appears twice, in profile and seated inside his memorial.'),
  'lincoln-cent-shield': issue(zinc, 2.5, 'V. D. Brenner & L. Bass', 'Thirteen stripes on the shield represent the original states.'),
  'lincoln-cent-2026': issue(zinc, 2.5, brenner, 'The dual date celebrates 250 years of independence.', 'Lincoln Cent'),

  'two-cent': issue(bronze, 6.22, longacre, 'The first U.S. coin to carry “In God We Trust.”'),
  'three-cent-silver': issue('75% silver, 25% copper', 0.8, longacre, 'This tiny coin could buy a three-cent postage stamp.'),
  'three-cent-nickel': issue(nickel, 1.94, longacre, 'The three strokes on the reverse are the Roman numeral III.'),
  'half-dime-1792': issue(earlySilver, 1.35, 'Unknown', 'The reverse uses the early spelling “Half Disme.”', 'Half Disme'),
  'flowing-hair-half-dime': issue(earlySilver, 1.35, scot, 'This little silver coin was worth five cents.'),
  'draped-bust-half-dime': issue(earlySilver, 1.35, scot, 'A small eagle stands inside a wreath on the reverse.'),
  'capped-bust-half-dime': issue(earlySilver, 1.35, reich, 'The reverse finally shows a denomination, 5 C.'),
  'liberty-seated-half-dime': issue(silver, 1.34, gobrecht, 'The first portrait has no stars around Liberty.'),
  'shield-nickel': issue(nickel, 5, longacre, 'The first five-cent nickel shows rays between the stars.'),
  'liberty-nickel': issue(nickel, 5, barber, 'Early 1883 reverses have a large V without the word CENTS.'),
  'buffalo-nickel': issue(nickel, 5, 'James Earle Fraser', 'On the first type, the bison stands on a raised mound.'),
  'jefferson-nickel': issue(nickel, 5, 'Felix Schlag', 'Collectors look for fully struck steps on Monticello.'),
  'jefferson-nickel-2026': issue(nickel, 5, 'Jamie Franki', '“Liberty” reproduces Jefferson’s own handwriting.', 'Jefferson Nickel'),

  'draped-bust-dime': issue(earlySilver, 2.7, scot, 'The 1796 dime has no written denomination.'),
  'capped-bust-dime': issue(earlySilver, 2.7, reich, 'Look for 10 C. beneath the eagle.'),
  'liberty-seated-dime': issue(silver, 2.67, gobrecht, 'The 1837 portrait sits against a field without stars.'),
  'barber-dime': issue(silver, 2.5, barber, 'Look for a tiny B at the base of Liberty’s neck.'),
  'mercury-dime': issue(silver, 2.5, weinman, 'Liberty’s winged cap inspired the Mercury nickname.'),
  'roosevelt-dime': issue(silver, 2.5, sinnock, 'Roosevelt helped establish the March of Dimes.'),
  'roosevelt-dime-2026': issue(clad, 2.268, 'Eric David Custer', 'On this reverse, an eagle clutches arrows for the 250th anniversary.', 'Emerging Liberty Dime'),
  'twenty-cent': issue(silver, 5, 'William Barber', 'A plain edge helped distinguish it from the quarter.'),
  'draped-bust-quarter': issue(earlySilver, 6.74, scot, 'No more quarters were struck until 1804.'),
  'capped-bust-quarter': issue(earlySilver, 6.74, reich, 'The first type was wider than the smaller 1831 redesign.'),
  'liberty-seated-quarter': issue(silver, 6.68, gobrecht, 'Liberty holds a pole topped with a freedom cap.'),
  'barber-quarter': issue(silver, 6.25, barber, 'The eagle carries a ribbon inscribed E Pluribus Unum.'),
  'standing-liberty-quarter': issue(silver, 6.25, 'Hermon A. MacNeil', 'Only 52,000 quarters bear the 1916 date.'),
  'washington-quarter': issue(silver, 6.25, 'John Flanagan', 'Introduced for the bicentennial of Washington’s birth.'),
  'washington-50-state-quarters': issue(clad, 5.67, 'William Cousins', 'Caesar Rodney rides across the first state quarter.', 'Delaware Quarter'),
  'washington-dc-territories-quarters': issue(clad, 5.67, 'Joel Iskowitz', 'Duke Ellington sits at his piano on the D.C. reverse.', 'District of Columbia Quarter'),
  'america-the-beautiful-quarters': issue(clad, 5.67, 'Don Everhart', 'A thermal spring fountain opens the national parks series.', 'Hot Springs Quarter'),
  'washington-crossing-delaware-quarter': issue(clad, 5.67, 'Benjamin Sowards', 'Washington leads his troops across the river in 1776.', 'Crossing the Delaware Quarter'),
  'american-women-quarters': issue(clad, 5.67, 'Laura Gardin Fraser', 'This right-facing Washington portrait was proposed in 1931.', 'American Women Quarter'),
  'quarters-2026-semiquincentennial': issue(clad, 5.67, 'Joseph Menna', 'One of five quarter designs for the 250th anniversary.', 'Revolutionary War Quarter'),

  'flowing-hair-half-dollar': issue(earlySilver, 13.48, scot, 'The edge carries the value in words.'),
  'draped-bust-half-dollar': issue(earlySilver, 13.48, scot, 'Two star counts exist for 1796, either 15 or 16.'),
  'capped-bust-half-dollar': issue(earlySilver, 13.48, reich, 'The 1807 reverse places 50 C. under the eagle.'),
  'liberty-seated-half-dollar': issue(silver, 13.36, gobrecht, 'Look for a small fold of drapery near Liberty’s elbow.'),
  'barber-half-dollar': issue(silver, 12.5, barber, 'Barber’s dime, quarter and half all debuted in 1892.'),
  'walking-liberty-half-dollar': issue(silver, 12.5, weinman, 'This design returned on the American Silver Eagle.'),
  'franklin-half-dollar': issue(silver, 12.5, sinnock, 'Collectors examine the fine lines across the Liberty Bell.'),
  'kennedy-half-dollar': issue(silver, 12.5, 'Gilroy Roberts', '1964 was the only year of 90% silver circulation strikes.'),
  'kennedy-half-dollar-2026': issue(clad, 11.34, 'Donna Weaver', 'Lady Liberty takes Kennedy’s place for one year.', 'Enduring Liberty Half Dollar'),

  'flowing-hair-dollar': issue(earlySilver, 26.96, scot, 'The first federal silver dollar was struck in Philadelphia.'),
  'draped-bust-dollar': issue(earlySilver, 26.96, scot, 'Two different Liberty positions appear on 1795 dies.'),
  'gobrecht-dollar': issue(earlySilver, 26.96, gobrecht, 'The first 1836 issue carries the engraver’s name on the base.'),
  'liberty-seated-dollar': issue(silver, 26.73, gobrecht, 'A shield rests against the rock under Liberty’s hand.'),
  'trade-dollar': issue(silver, 27.22, 'William Barber', 'Made for overseas trade, it weighs more than a Morgan dollar.'),
  'morgan-dollar': issue(silver, 26.73, 'George T. Morgan', 'Count the eagle’s tail feathers. Early reverses have eight.'),
  'peace-dollar': issue(silver, 26.73, 'Anthony de Francisci', 'The 1921 high relief gives Liberty an especially deep profile.'),
  'eisenhower-dollar': issue('40% silver clad', 24.59, gasparro, 'The 1971-S collector issue contains silver. Circulation strikes were clad copper.', 'Eisenhower Silver Dollar'),
  'susan-b-anthony-dollar': issue(clad, 8.1, gasparro, 'An eleven-sided inner border frames Anthony’s portrait.'),
  'sacagawea-dollar': issue(brass, 8.1, 'Glenna Goodacre', 'Sacagawea carries her infant son, Jean Baptiste.'),
  'presidential-dollar': issue(brass, 8.1, 'Joseph Menna', 'Look on the edge for the year and mint mark.', 'Washington Presidential Dollar'),
  'american-innovation-dollar': issue(brass, 8.1, 'Justin Kunz', 'The first reverse honors the first U.S. patent.'),
  'morgan-peace-dollar-reproductions': issue('99.9% silver', 26.69, 'George T. Morgan', 'The Mint revived the design a century after its 1921 finale.', 'Morgan Dollar'),

  'draped-bust-2-5': issue(earlyGold, 4.37, scot, 'The earliest quarter eagle has no stars around Liberty.'),
  'draped-bust-5': issue(earlyGold, 8.75, scot, 'The half eagle was the first gold coin issued by the U.S. Mint.'),
  'draped-bust-10': issue(earlyGold, 17.5, scot, 'The eagle was the largest federal gold denomination in 1795.'),
  'capped-bust-2-5': issue(earlyGold, 4.37, reich, 'After 1808, quarter eagles were not struck again until 1821.'),
  'capped-bust-5': issue(earlyGold, 8.75, reich, 'Liberty faces left on Reich’s new half eagle.'),
  'classic-head-2-5': issue('89.92% gold', 4.18, kneass, 'The 1834 redesign reduced the gold content.'),
  'classic-head-5': issue('89.92% gold', 8.36, kneass, 'A new standard made the half eagle lighter in 1834.'),
  'liberty-head-2-5': issue(gold, 4.18, gobrecht, 'This quarter eagle design lasted through 1907.'),
  'liberty-head-5': issue(gold, 8.36, gobrecht, 'On 1839 branch mint coins, look above the date for the mint mark.'),
  'liberty-head-10': issue(gold, 16.72, gobrecht, 'The 1838 eagle followed a break of more than three decades.'),
  'gold-dollar': issue(gold, 1.67, longacre, 'The first gold dollars were just 13 mm across.'),
  'liberty-head-20': issue(gold, 33.44, longacre, 'The Smithsonian holds the sole known 1849 double eagle.'),
  'three-dollar': issue(gold, 5.02, longacre, 'A wreath of crops frames the denomination and year.', 'Three-Dollar Gold Piece'),
  '4-stella': issue('Gold, silver and copper', 7, barber, 'The inscriptions spell out the proposed alloy for this pattern.', 'Flowing Hair Stella'),
  'indian-10': issue(gold, 16.72, saintGaudens, 'The first eagles of this design omit “In God We Trust.”'),
  'st-gaudens-20': issue(gold, 33.44, saintGaudens, 'The Capitol appears in miniature beside Liberty’s gown.'),
  'indian-2-5': issue(gold, 4.18, pratt, 'The portrait and lettering sink below the coin’s surface.'),
  'indian-5': issue(gold, 8.36, pratt, 'Pratt used the same recessed design on the quarter eagle.'),

  'silver-commemorative': issue(silver, 12.5, barber, 'Issued for the World’s Columbian Exposition in Chicago.', 'Columbian Half Dollar'),
  'gold-commemorative': issue(gold, 1.67, barber, 'Two portraits mark the Louisiana Purchase, Jefferson and McKinley.', 'Louisiana Purchase Dollar'),
  'norse-medal': issue(gold, 15.6, 'James Earle Fraser', 'This eight-sided medal honors a century of Norwegian immigration.', 'Norse Gold Medal'),
  'modern-commemorative-medals': issue(gold, 34.6, gasparro, 'The painter of American Gothic appears on this one-ounce gold medal.', 'Grant Wood Medal'),
  'modern-silver-clad-commemoratives': issue(silver, 12.5, 'Elizabeth Jones', 'This mounted portrait opened the modern commemorative series.', 'Washington Half Dollar'),
  'modern-gold-commemorative': issue(gold, 16.72, 'John Mercanti', 'The two runners carry the Olympic flame for Los Angeles.', 'Olympic Gold Eagle'),
  '2016-centennial-series': issue('99.99% gold', 3.11, weinman, 'A gold tribute to the original silver dime, a century later.', 'Centennial Gold Dime'),
  'best-of-the-mint': issue('99.99% gold', 3.11, weinman, 'The Liberty Bell privy mark distinguishes this tribute to 1916.', 'Best of the Mint Gold Dime'),
};
