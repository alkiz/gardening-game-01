// state.js — the garden's rules: planting, watering, growth, seasons, weather, selling.
// Pure logic, no DOM: the same functions drive live play and the staged screenshots.
import { CROP_BY_ID, CROPS } from './crops.js';
import { mulberry32 } from './random.js';

export const SEASONS = ['Spring', 'Summer', 'Autumn', 'Winter'];
export const SEASON_EMOJI = { Spring: '🌷', Summer: '☀️', Autumn: '🍂', Winter: '❄️' };
export const DAYS_PER_SEASON = 7;
export const TOTAL_DAYS = 28;
export const DAY_SECONDS = 20;
export const BED_COUNT = 4;
export const PLOTS_PER_BED = 4;
export const PLOT_COUNT = BED_COUNT * PLOTS_PER_BED;
export const START_COINS = 40;

export const WEATHERS = [
  { id: 'sunny',  emoji: '☀️', label: 'Sunny',  growth: 1.0, weight: 5 },
  { id: 'cloudy', emoji: '☁️', label: 'Cloudy', growth: 0.9, weight: 3 },
  { id: 'rainy',  emoji: '🌧️', label: 'Rainy',  growth: 1.2, weight: 2 },
];

function rollWeather(rng) {
  const total = WEATHERS.reduce((s, w) => s + w.weight, 0);
  let roll = rng() * total;
  for (const w of WEATHERS) {
    roll -= w.weight;
    if (roll <= 0) return w;
  }
  return WEATHERS[0];
}

export function seasonOf(day) {
  return SEASONS[Math.min(SEASONS.length - 1, Math.floor((day - 1) / DAYS_PER_SEASON))];
}

export function createState({ seed = 1 } = {}) {
  const rng = mulberry32(seed);
  const state = {
    seed,
    rng,
    phase: 'title', // title | playing | paused | season | over
    paused: false,
    muted: false,
    day: 1,
    dayProgress: 0, // seconds into the current day
    coins: START_COINS,
    plots: Array.from({ length: PLOT_COUNT }, () => ({ cropId: null, growth: 0, moisture: 0 })),
    seeds: { carrot: 3, tomato: 2, strawberry: 2, sunflower: 1, corn: 1, pumpkin: 1 },
    harvest: {},
    tool: 'can',
    selectedSeed: 'carrot',
    weather: rollWeather(rng),
    nextWeather: rollWeather(rng),
    stats: { planted: 0, watered: 0, harvested: 0, earned: 0, sold: 0, seasons: 0 },
    seasonStats: { planted: 0, harvested: 0, earned: 0 },
    lastEvent: '',
    log: [],
  };
  return state;
}

export function weatherOf(state) {
  return WEATHERS.find((w) => w.id === state.weather.id) ?? WEATHERS[0];
}

/** Growth multiplier for a crop on this day: favourite season 1.5x, Winter 0.6x, weather applies too. */
export function growthMultiplier(state, crop) {
  const season = seasonOf(state.day);
  let mult = 1;
  if (crop.season === season) mult *= 1.5;
  if (season === 'Winter') mult *= 0.6;
  mult *= weatherOf(state).growth;
  return mult;
}

/** Plant the selected seed in an empty plot. Returns true on success. */
export function plantAt(state, index) {
  const plot = state.plots[index];
  if (!plot || plot.cropId) return false;
  const cropId = state.selectedSeed;
  if ((state.seeds[cropId] ?? 0) <= 0) return false;
  state.seeds[cropId] -= 1;
  plot.cropId = cropId;
  plot.growth = 0;
  plot.moisture = 0;
  state.stats.planted += 1;
  state.seasonStats.planted += 1;
  state.lastEvent = `Planted ${CROP_BY_ID[cropId].name}`;
  return true;
}

/** Water a planted plot: moisture 2 (lasts two days). Returns true on success. */
export function waterAt(state, index) {
  const plot = state.plots[index];
  if (!plot || !plot.cropId) return false;
  if (plot.moisture >= 2) return false;
  plot.moisture = 2;
  state.stats.watered += 1;
  state.lastEvent = `Watered ${CROP_BY_ID[plot.cropId].name}`;
  return true;
}

/** Harvest a ready crop (growth >= 1) into the harvest inventory. Returns the crop or null. */
export function harvestAt(state, index) {
  const plot = state.plots[index];
  if (!plot || !plot.cropId || plot.growth < 1) return null;
  const crop = CROP_BY_ID[plot.cropId];
  state.harvest[crop.id] = (state.harvest[crop.id] ?? 0) + 1;
  plot.cropId = null;
  plot.growth = 0;
  plot.moisture = 0;
  state.stats.harvested += 1;
  state.seasonStats.harvested += 1;
  state.lastEvent = `Harvested ${crop.emoji} ${crop.name}`;
  return crop;
}

/** Clear a plot (remove the crop, keep the soil). Returns true if something was cleared. */
export function clearAt(state, index) {
  const plot = state.plots[index];
  if (!plot || !plot.cropId) return false;
  plot.cropId = null;
  plot.growth = 0;
  plot.moisture = 0;
  state.lastEvent = 'Plot cleared';
  return true;
}

/** Buy one seed of a crop if affordable. Returns true on success. */
export function buySeed(state, cropId) {
  const crop = CROP_BY_ID[cropId];
  if (!crop || state.coins < crop.seedPrice) return false;
  state.coins -= crop.seedPrice;
  state.seeds[cropId] = (state.seeds[cropId] ?? 0) + 1;
  state.lastEvent = `Bought ${crop.emoji} ${crop.name} seed`;
  return true;
}

/** Sell everything in the harvest inventory. Returns coins earned. */
export function sellAll(state) {
  let earned = 0;
  let count = 0;
  for (const [cropId, n] of Object.entries(state.harvest)) {
    const crop = CROP_BY_ID[cropId];
    if (!crop || n <= 0) continue;
    earned += crop.sellPrice * n;
    count += n;
  }
  if (count === 0) return 0;
  state.harvest = {};
  state.coins += earned;
  state.stats.earned += earned;
  state.stats.sold += count;
  state.seasonStats.earned += earned;
  state.lastEvent = `Sold ${count} crops for 🪙 ${earned}`;
  return earned;
}

/** How many coins the harvest inventory is worth right now. */
export function harvestValue(state) {
  return Object.entries(state.harvest).reduce(
    (sum, [cropId, n]) => sum + (CROP_BY_ID[cropId]?.sellPrice ?? 0) * n, 0);
}

export function readyCount(state) {
  return state.plots.filter((p) => p.cropId && p.growth >= 1).length;
}

/**
 * End the current day: watered crops grow, moisture dries out (rain waters all),
 * the weather rolls on, and a season change or the year's end may follow.
 * Returns { seasonChanged, yearOver, newSeason }.
 */
export function endDay(state) {
  const weather = weatherOf(state);
  for (const plot of state.plots) {
    if (!plot.cropId) continue;
    const crop = CROP_BY_ID[plot.cropId];
    if (weather.id === 'rainy') plot.moisture = 2;
    if (plot.moisture > 0) {
      plot.growth = Math.min(1, plot.growth + (growthMultiplier(state, crop) / crop.days));
      plot.moisture -= 1;
    }
  }
  const oldSeason = seasonOf(state.day);
  state.day += 1;
  state.dayProgress = 0;
  state.weather = state.nextWeather;
  state.nextWeather = rollWeather(state.rng);
  const result = { seasonChanged: false, yearOver: false, newSeason: null };
  if (state.day > TOTAL_DAYS) {
    state.phase = 'over';
    result.yearOver = true;
    return result;
  }
  const newSeason = seasonOf(state.day);
  if (newSeason !== oldSeason) {
    state.stats.seasons += 1;
    result.seasonChanged = true;
    result.newSeason = newSeason;
    state.phase = 'season';
  }
  return result;
}

/** Simulate `n` days at once (used by the staged screenshots and the playtest). */
export function advanceDays(state, n) {
  let result = { seasonChanged: false, yearOver: false, newSeason: null };
  for (let i = 0; i < n; i += 1) {
    result = endDay(state);
    if (result.yearOver) break;
    // Staged play must not stop on a season modal: keep the garden running.
    if (state.phase === 'season') state.phase = 'playing';
  }
  return result;
}

/** Stars (1..3) for the finished year, from coins earned. */
export function starsFor(state) {
  if (state.stats.earned >= 150) return 3;
  if (state.stats.earned >= 90) return 2;
  return 1;
}

export { CROPS, CROP_BY_ID };
