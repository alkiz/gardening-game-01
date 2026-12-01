// crops.js — the six crops of Sunnypatch Garden: their own names, looks, seasons and prices.
// A crop grows in `days` watered days; its favourite season grows it 1.5x as fast.
export const CROPS = [
  { id: 'carrot',     name: 'Carrot',     emoji: '🥕', days: 2, seedPrice: 3, sellPrice: 7,  season: 'Spring', blurb: 'Quick and cheerful' },
  { id: 'strawberry', name: 'Strawberry', emoji: '🍓', days: 3, seedPrice: 5, sellPrice: 11, season: 'Spring', blurb: 'Sweet spring berries' },
  { id: 'tomato',     name: 'Tomato',     emoji: '🍅', days: 3, seedPrice: 4, sellPrice: 9,  season: 'Summer', blurb: 'Sun-loving classic' },
  { id: 'sunflower',  name: 'Sunflower',  emoji: '🌻', days: 4, seedPrice: 5, sellPrice: 12, season: 'Summer', blurb: 'Tall summer gold' },
  { id: 'corn',       name: 'Corn',       emoji: '🌽', days: 4, seedPrice: 5, sellPrice: 13, season: 'Autumn', blurb: 'Autumn harvest rows' },
  { id: 'pumpkin',    name: 'Pumpkin',    emoji: '🎃', days: 5, seedPrice: 6, sellPrice: 16, season: 'Autumn', blurb: 'Slow, big, worth it' },
];

export const CROP_BY_ID = Object.fromEntries(CROPS.map((c) => [c.id, c]));

/** The five visible growth stages: seed, seedling, sprouting, growing, ready to harvest. */
export const STAGE_NAMES = ['Seed', 'Seedling', 'Sprouting', 'Growing', 'Ready!'];

/** Emoji art for a crop at a growth stage (0..4). Stage 3 shows the crop young, stage 4 full and glowing. */
export function stageArt(crop, stage) {
  if (stage <= 0) return '🌰';
  if (stage === 1) return '🌱';
  if (stage === 2) return '🌿';
  return crop.emoji;
}

/** Stage index (0..4) from growth 0..1. */
export function stageOf(growth) {
  if (growth >= 1) return 4;
  if (growth >= 0.7) return 3;
  if (growth >= 0.4) return 2;
  if (growth > 0) return 1;
  return 0;
}
