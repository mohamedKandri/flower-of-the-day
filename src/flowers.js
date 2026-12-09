import { Bouquet } from './lily/Bouquet.js';
import { IrisBouquet } from './iris/IrisBouquet.js';

/** The flowers the site can show. Pick one with ?flower=<id>; iris is today's default; the lily stays at ?flower=lily. */
export const FLOWERS = {
  lily: { id: 'lily', Bouquet, label: 'A generative bouquet of pink lilies drawn from points in real time' },
  iris: { id: 'iris', Bouquet: IrisBouquet, label: 'A generative bouquet of blue bearded irises drawn from points in real time' },
};

export function currentFlower() {
  const id = new URLSearchParams(window.location.search).get('flower');
  return FLOWERS[id] ?? FLOWERS.iris;
}
