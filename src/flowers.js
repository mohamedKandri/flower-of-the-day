import { Bouquet } from './lily/Bouquet.js';
import { IrisBouquet } from './iris/IrisBouquet.js';
import { PoppyBouquet } from './poppy/PoppyBouquet.js';
import { SunflowerBouquet } from './sunflower/SunflowerBouquet.js';
import { TulipBouquet } from './tulip/TulipBouquet.js';
import { OrchidBouquet } from './orchid/OrchidBouquet.js';
import { CherryBouquet } from './cherry/CherryBouquet.js';

/** The flowers the site can show. Any of them can be opened with ?flower=<id>. */
export const FLOWERS = {
  lily: { id: 'lily', Bouquet, label: 'A generative bouquet of pink lilies drawn from points in real time' },
  iris: { id: 'iris', Bouquet: IrisBouquet, label: 'A generative bouquet of blue bearded irises drawn from points in real time' },
  poppy: { id: 'poppy', Bouquet: PoppyBouquet, label: 'A generative bouquet of red poppies drawn from points in real time' },
  sunflower: { id: 'sunflower', Bouquet: SunflowerBouquet, label: 'A generative bouquet of sunflowers drawn from points in real time' },
  tulip: { id: 'tulip', Bouquet: TulipBouquet, label: 'A generative bouquet of purple tulips drawn from points in real time' },
  orchid: { id: 'orchid', Bouquet: OrchidBouquet, label: 'A generative spray of white orchids drawn from points in real time' },
  cherry: { id: 'cherry', Bouquet: CherryBouquet, label: 'Generative cherry blossom branches drawn from points in real time' },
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
