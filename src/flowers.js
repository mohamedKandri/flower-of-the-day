import { Bouquet } from './lily/Bouquet.js';
import { IrisBouquet } from './iris/IrisBouquet.js';
import { PoppyBouquet } from './poppy/PoppyBouquet.js';
import { SunflowerBouquet } from './sunflower/SunflowerBouquet.js';
import { TulipBouquet } from './tulip/TulipBouquet.js';
import { OrchidBouquet } from './orchid/OrchidBouquet.js';
import { CherryBouquet } from './cherry/CherryBouquet.js';

/** The flowers the site can show. Any of them can be opened with ?flower=<id>. */
export const FLOWERS = {
  lily: { id: 'lily', name: 'lily', Bouquet, label: 'A generative bouquet of pink lilies drawn from points in real time' },
  iris: { id: 'iris', name: 'iris', Bouquet: IrisBouquet, label: 'A generative bouquet of blue bearded irises drawn from points in real time' },
  poppy: { id: 'poppy', name: 'poppy', Bouquet: PoppyBouquet, label: 'A generative bouquet of red poppies drawn from points in real time' },
  sunflower: { id: 'sunflower', name: 'sunflower', Bouquet: SunflowerBouquet, label: 'A generative bouquet of sunflowers drawn from points in real time' },
  tulip: { id: 'tulip', name: 'tulip', Bouquet: TulipBouquet, label: 'A generative bouquet of purple tulips drawn from points in real time' },
  orchid: { id: 'orchid', name: 'orchid', Bouquet: OrchidBouquet, label: 'A generative spray of white orchids drawn from points in real time' },
  cherry: { id: 'cherry', name: 'cherry blossom', Bouquet: CherryBouquet, label: 'Generative cherry blossom branches drawn from points in real time' },
};

/**
 * The calendar: from each date (the visitor's own local midnight) that flower is shown,
 * until the next entry's date. Add tomorrow's flower here ahead of time and it appears on its own.
 */
export const CALENDAR = [
  ['2026-12-08', 'lily'],
  ['2026-12-09', 'iris'],
  ['2026-12-10', 'poppy'],
  ['2026-12-13', 'sunflower'],
  ['2026-12-15', 'tulip'],
  ['2026-12-16', 'orchid'],
  ['2026-12-17', 'cherry'],
];

function localDateKey(d) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

export function flowerForDate(date = new Date()) {
  const today = localDateKey(date);
  let id = CALENDAR[0][1];
  for (const [from, flower] of CALENDAR) if (from <= today) id = flower;
  return FLOWERS[id];
}

export function currentFlower() {
  const id = new URLSearchParams(window.location.search).get('flower');
  return FLOWERS[id] ?? flowerForDate();
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-13" -> "Dec 13" */
export function shortDate(key) {
  const [, m, d] = key.split('-').map(Number);
  return `${MONTHS[m - 1]} ${d}`;
}

/**
 * Every flower shown so far, oldest first, one patch each in the garden.
 * The last one is today's. Future calendar entries are left out until their day.
 */
export function gardenDays(date = new Date()) {
  const today = localDateKey(date);
  const days = CALENDAR.filter(([from]) => from <= today).map(([from, id]) => ({ date: from, label: shortDate(from), flower: FLOWERS[id] }));
  if (!days.length) days.push({ date: CALENDAR[0][0], label: shortDate(CALENDAR[0][0]), flower: FLOWERS[CALENDAR[0][1]] });
  days[days.length - 1].today = true;
  return days;
}

/** The flower asked for in the address (?flower=<id>), if any. */
export function requestedFlower() {
  return FLOWERS[new URLSearchParams(window.location.search).get('flower')] ?? null;
}
