// Picks a drawing from the words in a name. Used only when no photo has been uploaded.
const RULES = [
  [/ear\s?buds?|air\s?pods?|\btws\b/i, 'earbuds'], [/ear\s?phones?|head\s?(phones?|sets?)|neckband|adapt[eo]r/i, 'earphones-adapters'],
  [/cover|pouch|case/i, 'back-covers-pouches'], [/glass|guard|protector/i, 'screen-guards'], [/charger/i, 'chargers'],
  [/cable/i, 'cables'], [/skin|sticker/i, 'skins'], [/display/i, 'display'],
];
export function artFor(...names) {
  for (const name of names) {
    const hit = name && RULES.find(([re]) => re.test(name));
    if (hit) return `/art/${hit[1]}.svg`;
  }
  return '/art/accessories.svg';
}
