/**
 * What each limb signifies (docs/happy-hours/02 §4.1, audited WP1.7): words for the engine's numbers, never a calculation.
 * Verse citations checked against Acharya Rama Daivajna's Muhurta Chintamani (Shubhashubha Prakarana ch. 1 & Nakshatra
 * Prakarana ch. 2); items without a direct verse carry B.V. Raman (Muhurta) or "by custom".
 */
export interface Meaning {
  name: string;
  gloss: string;
  facts: Array<[label: string, value: string]>;
  favours: string | null;
  forbids: string | null;
  source: string;
}

const MC_TITHI = 'Muhurta Chintamani, ch. 1, vv. 3–4';
const MC_AMAVASYA = 'Muhurta Chintamani, ch. 1, vv. 3, 34';
const MC_YOGA = 'Muhurta Chintamani, ch. 1, vv. 34–35';
const MC_KARANA = 'Muhurta Chintamani, ch. 1, v. 34 (Vishti & Sthira karanas)';
const MC_STAR_VERSE: Record<Cls, string> = {
  Dhruva: 'Muhurta Chintamani, ch. 2, v. 2',
  Chara: 'Muhurta Chintamani, ch. 2, v. 3',
  Ugra: 'Muhurta Chintamani, ch. 2, v. 4',
  Mishra: 'Muhurta Chintamani, ch. 2, v. 5',
  Kshipra: 'Muhurta Chintamani, ch. 2, v. 6',
  Mridu: 'Muhurta Chintamani, ch. 2, v. 7',
  Tikshna: 'Muhurta Chintamani, ch. 2, v. 8',
};

const TITHI = ['Pratipada', 'Dwitiya', 'Tritiya', 'Chaturthi', 'Panchami', 'Shashthi', 'Saptami', 'Ashtami', 'Navami', 'Dashami', 'Ekadashi', 'Dwadashi', 'Trayodashi', 'Chaturdashi', 'Purnima'];
const TITHI_DEITY = ['Agni', 'Brahma', 'Gauri', 'Ganesha', 'the Nagas', 'Kartikeya', 'Surya', 'Shiva', 'Durga', 'Yama', 'the Vishvedevas', 'Vishnu', 'Kamadeva', 'Shiva', 'Chandra'];
const TITHI_CLASS: Array<[string, string, string]> = [
  ['Nanda', 'joy', 'Celebration, the arts, friendship'], ['Bhadra', 'well-being', 'Building, travel, lasting work'], ['Jaya', 'victory', 'Contests, courage, strong effort'],
  ['Rikta', 'empty', ''], ['Purna', 'fullness', 'Completing, and most good beginnings'],
];

export function tithiMeaning(n: number): Meaning {
  const day = ((n - 1) % 15) + 1;
  const paksha = n > 15 ? 'Krishna Paksha' : 'Shukla Paksha';
  if (n === 30) return { name: 'Amavasya', gloss: 'The new Moon', facts: [['Paksha', 'Krishna Paksha'], ['Deity', 'the Pitrs, the ancestors']], favours: 'Offerings to the ancestors, worship, charity, stillness', forbids: 'Auspicious beginnings', source: MC_AMAVASYA };
  const [cls, sense, favours] = TITHI_CLASS[(day - 1) % 5]!;
  return {
    name: TITHI[day - 1]!,
    gloss: day === 15 ? 'The full Moon' : `Lunar day ${day} of ${n > 15 ? 'the waning' : 'the waxing'} fortnight`,
    facts: [['Paksha', paksha], ['Class', `${cls} (${sense})`], ['Deity', TITHI_DEITY[day - 1]!]],
    favours: day === 15 ? 'Worship, vows, charity and good beginnings, once Bhadra has ended' : day === 11 ? 'Fasting, worship of Vishnu, celebration' : favours || null,
    forbids: cls === 'Rikta' ? 'Auspicious beginnings' : day === 15 ? 'Beginning while Bhadra runs, and weddings by some authorities' : null,
    source: MC_TITHI,
  };
}

type Gana = 'Deva' | 'Manushya' | 'Rakshasa';
type Cls = 'Dhruva' | 'Chara' | 'Ugra' | 'Mishra' | 'Kshipra' | 'Mridu' | 'Tikshna';
const STARS: Array<[string, string, string, Gana, Cls]> = [
  ['Ashwini', 'the Ashwini Kumaras', 'Ketu', 'Deva', 'Kshipra'], ['Bharani', 'Yama', 'Shukra', 'Manushya', 'Ugra'], ['Krittika', 'Agni', 'Surya', 'Rakshasa', 'Mishra'],
  ['Rohini', 'Brahma', 'Chandra', 'Manushya', 'Dhruva'], ['Mrigashira', 'Soma', 'Mangala', 'Deva', 'Mridu'], ['Ardra', 'Rudra', 'Rahu', 'Manushya', 'Tikshna'],
  ['Punarvasu', 'Aditi', 'Guru', 'Deva', 'Chara'], ['Pushya', 'Brihaspati', 'Shani', 'Deva', 'Kshipra'], ['Ashlesha', 'the Nagas', 'Budha', 'Rakshasa', 'Tikshna'],
  ['Magha', 'the Pitrs', 'Ketu', 'Rakshasa', 'Ugra'], ['Purva Phalguni', 'Bhaga', 'Shukra', 'Manushya', 'Ugra'], ['Uttara Phalguni', 'Aryaman', 'Surya', 'Manushya', 'Dhruva'],
  ['Hasta', 'Savitr', 'Chandra', 'Deva', 'Kshipra'], ['Chitra', 'Tvashtar', 'Mangala', 'Rakshasa', 'Mridu'], ['Swati', 'Vayu', 'Rahu', 'Deva', 'Chara'],
  ['Vishakha', 'Indra and Agni', 'Guru', 'Rakshasa', 'Mishra'], ['Anuradha', 'Mitra', 'Shani', 'Deva', 'Mridu'], ['Jyeshtha', 'Indra', 'Budha', 'Rakshasa', 'Tikshna'],
  ['Mula', 'Nirriti', 'Ketu', 'Rakshasa', 'Tikshna'], ['Purva Ashadha', 'the Waters', 'Shukra', 'Manushya', 'Ugra'], ['Uttara Ashadha', 'the Vishvedevas', 'Surya', 'Manushya', 'Dhruva'],
  ['Shravana', 'Vishnu', 'Chandra', 'Deva', 'Chara'], ['Dhanishtha', 'the Vasus', 'Mangala', 'Rakshasa', 'Chara'], ['Shatabhisha', 'Varuna', 'Rahu', 'Rakshasa', 'Chara'],
  ['Purva Bhadrapada', 'Aja Ekapada', 'Guru', 'Manushya', 'Ugra'], ['Uttara Bhadrapada', 'Ahirbudhnya', 'Shani', 'Manushya', 'Dhruva'], ['Revati', 'Pushan', 'Budha', 'Deva', 'Mridu'],
];
const CLASS: Record<Cls, { sense: string; favours: string | null; forbids: string | null }> = {
  Dhruva: { sense: 'fixed', favours: 'Foundations, homes, agreements, whatever should last', forbids: null },
  Chara: { sense: 'moving', favours: 'Travel, vehicles, gardens', forbids: null },
  Ugra: { sense: 'fierce', favours: null, forbids: 'Gentle and auspicious beginnings' },
  Mishra: { sense: 'mixed', favours: 'Fire rites and routine work', forbids: null },
  Kshipra: { sense: 'swift', favours: 'Trade, learning, medicine, purchases', forbids: null },
  Mridu: { sense: 'gentle', favours: 'Friendship, the arts, clothing, music', forbids: null },
  Tikshna: { sense: 'sharp', favours: null, forbids: 'Auspicious beginnings' },
};

export function starMeaning(n: number): Meaning {
  const [name, deity, lord, gana, cls] = STARS[n - 1]!;
  const c = CLASS[cls];
  return { name, gloss: 'The star Chandra is passing through', facts: [['Deity', deity], ['Lord', lord], ['Gana', gana], ['Class', `${cls} (${c.sense})`]], favours: c.favours, forbids: n === 8 ? 'Weddings' : c.forbids, source: MC_STAR_VERSE[cls] };
}
export const starName = (n: number): string => STARS[n - 1]?.[0] ?? '';

const YOGAS = ['Vishkambha', 'Priti', 'Ayushman', 'Saubhagya', 'Shobhana', 'Atiganda', 'Sukarma', 'Dhriti', 'Shula', 'Ganda', 'Vriddhi', 'Dhruva', 'Vyaghata', 'Harshana', 'Vajra', 'Siddhi', 'Vyatipata', 'Variyan', 'Parigha', 'Shiva', 'Siddha', 'Sadhya', 'Shubha', 'Shukla', 'Brahma', 'Indra', 'Vaidhriti'];
/** Muhurta Chintamani ch. 1, vv. 34–35: opening ghatis (1 ghati = 24 min) avoided in each partially adverse yoga. */
const YOGA_OPENING_AVOID: Partial<Record<number, string>> = {
  1: 'Opening 3 ghatis (~72 min)',
  6: 'Opening 6 ghatis (~2 h 24 m)',
  9: 'Opening 5 ghatis (~2 h)',
  10: 'Opening 6 ghatis (~2 h 24 m)',
  13: 'Opening 9 ghatis (~3 h 36 m)',
  15: 'Opening 3 ghatis (~72 min)',
  19: 'First half of its span',
};

export function yogaMeaning(n: number): Meaning {
  const never = n === 17 || n === 27;
  const opening = YOGA_OPENING_AVOID[n];
  return {
    name: YOGAS[n - 1]!, gloss: 'The joined motion of Surya and Chandra', facts: [['Nature', never ? 'Wholly avoided' : opening ? `Adverse at its opening (${opening})` : 'Favourable']],
    favours: never || opening ? null : 'Good works', forbids: never ? 'Every auspicious beginning, for its whole length' : opening ? `Beginning in its opening part (${opening})` : null, source: MC_YOGA,
  };
}

const KARANA: Array<[string, string | null, string | null]> = [
  ['Bava', 'Steady and wholesome work', null], ['Balava', 'Worship and study', null], ['Kaulava', 'Friendship and alliance', null], ['Taitila', 'Homes and what is pleasing', null],
  ['Gara', 'Land, cultivation, building', null], ['Vanija', 'Trade and dealings', null], ['Vishti (Bhadra)', null, 'Every auspicious beginning'],
];

/** The karana by its place among the 60 half-tithis of the lunar month. */
export function karanaMeaning(n: number): Meaning {
  const fixed: Record<number, [string, string | null, string | null]> = { 1: ['Kimstughna', 'Good beginnings', null], 58: ['Shakuni', null, 'Auspicious beginnings'], 59: ['Chatushpada', 'Offerings to the ancestors', 'Auspicious beginnings'], 60: ['Naga', null, 'Auspicious beginnings'] };
  const [name, favours, forbids] = fixed[n] ?? KARANA[(n - 2) % 7]!;
  return { name, gloss: 'Half of a tithi', facts: [['Kind', fixed[n] ? 'Fixed' : 'Recurring']], favours, forbids, source: MC_KARANA };
}

const VARA: Record<string, [string, string, string]> = {
  Sunday: ['Ravivara', 'Surya', 'Authority, officials, health'], Monday: ['Somavara', 'Chandra', 'Home, travel, gentle beginnings'], Tuesday: ['Mangalavara', 'Mangala', 'Courage, land, contests'],
  Wednesday: ['Budhavara', 'Budha', 'Trade, writing, learning'], Thursday: ['Guruvara', 'Guru', 'Learning, worship, agreements'], Friday: ['Shukravara', 'Shukra', 'The arts, love, beauty'],
  Saturday: ['Shanivara', 'Shani', 'Patient and lasting labour'],
};
export function varaMeaning(weekday: string): Meaning | null {
  const v = VARA[weekday];
  return v ? { name: v[0], gloss: `${weekday}, from sunrise to sunrise`, facts: [['Lord', v[1]]], favours: v[2], forbids: null, source: 'B.V. Raman, Muhurta' } : null;
}

const RASHI = ['Mesha', 'Vrishabha', 'Mithuna', 'Karka', 'Simha', 'Kanya', 'Tula', 'Vrishchika', 'Dhanu', 'Makara', 'Kumbha', 'Meena'];
const WESTERN = ['Aries', 'Taurus', 'Gemini', 'Cancer', 'Leo', 'Virgo', 'Libra', 'Scorpio', 'Sagittarius', 'Capricorn', 'Aquarius', 'Pisces'];
export const rashiName = (i: number): string => RASHI[i] ?? '';
export const rashiFull = (i: number): string => `${RASHI[i]} (${WESTERN[i]})`;
/** Surya's month, where custom gives it a rule. */
export const solarMonthNote = (i: number): string | null => (i === 8 || i === 11 ? `Surya is in ${RASHI[i]}: Kharmas. Many families hold no weddings or housewarmings in this month and give it to worship.` : null);

export const HOUSE_OF_LIFE = ['Self and body', 'Wealth and family', 'Courage and siblings', 'Home and mother', 'Children and learning', 'Work, debts and rivals', 'Marriage and partners', 'Longevity and hidden things', 'Dharma and fortune', 'Karma and career', 'Gains and friends', 'Rest, giving and faraway places'];
