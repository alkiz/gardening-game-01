// shots.js — deterministic staged screenshots behind ?shot=start|play|harvest|end.
// Each scene plays the real rules forward from a fresh seeded garden with a fixed
// script of plant / water / advance-days actions, so the same seed always gives the
// same frame. No wall clock, no unseeded randomness in staged states.
import { createState, plantAt, waterAt, harvestAt, buySeed, sellAll, endDay, seasonOf } from './state.js';
import { CROP_BY_ID } from './crops.js';

function waterAll(state) {
  for (let i = 0; i < state.plots.length; i += 1) waterAt(state, i);
}

/** Water only the given plot slots, so other crops freeze at their stage. */
function waterSlots(state, indices) {
  for (const i of indices) waterAt(state, i);
}

function plantSpread(state, cropIds) {
  // Plant the given crops into the first empty plots, in order.
  let slot = 0;
  for (const cropId of cropIds) {
    while (slot < state.plots.length && state.plots[slot].cropId) slot += 1;
    if (slot >= state.plots.length) break;
    state.selectedSeed = cropId;
    if (plantAt(state, slot)) slot += 1;
  }
}

/** One day passing, after the day's planting and watering are done. */
function nextDay(state) {
  const result = endDay(state);
  if (state.phase === 'season') state.phase = 'playing';
  return result;
}

/**
 * Set `state` to the named scene and return the screen to show.
 * start: title over a young spring garden. play: mid-summer, beds at several stages,
 *   watering can in hand, full inventories. harvest: ready crops being gathered.
 *   end: the year's results overlay.
 */
export function stageShot(name, state) {
  const fresh = createState({ seed: state.seed });
  Object.assign(state, fresh);
  state.phase = 'playing';

  if (name === 'harvest') {
    // First a quick sale, so coins show the payoff; then a ripe summer garden
    // with two crops already in the harvest basket.
    state.seeds = { carrot: 4, tomato: 4, strawberry: 4, sunflower: 2, corn: 2, pumpkin: 2 };
    plantSpread(state, ['carrot', 'carrot']);
    waterAll(state);
    nextDay(state);
    nextDay(state);
    harvestAt(state, 0);
    harvestAt(state, 1);
    sellAll(state); // coins 40 -> 54
    plantSpread(state, ['tomato', 'strawberry', 'tomato', 'sunflower', 'carrot', 'strawberry', 'corn', 'pumpkin']);
    waterAll(state);
    nextDay(state);
    nextDay(state);
    nextDay(state);
    waterAll(state);
    nextDay(state);
    // Gather two ripe crops into the basket (kept, not sold).
    let taken = 0;
    for (let i = 0; i < state.plots.length && taken < 2; i += 1) {
      if (harvestAt(state, i)) taken += 1;
    }
    state.tool = 'harvest';
    state.selectedSeed = 'tomato';
    return { screen: 'play', overlay: null };
  }

  if (name === 'end') {
    // Play a whole year: plant in waves, water every day, harvest and sell as crops ripen.
    const wave = ['carrot', 'tomato', 'strawberry', 'sunflower', 'corn', 'pumpkin'];
    for (let day = 1; day <= 28; day += 1) {
      // Replant empty plots with the season's favourite each morning.
      const season = seasonOf(state.day);
      const fav = wave.filter((id) => CROP_BY_ID[id].season === season);
      for (let i = 0; i < state.plots.length; i += 1) {
        if (!state.plots[i].cropId) {
          const pick = fav[(day + i) % fav.length] ?? wave[(day + i) % wave.length];
          state.selectedSeed = pick;
          if ((state.seeds[pick] ?? 0) <= 0) buySeed(state, pick);
          plantAt(state, i);
        }
      }
      waterAll(state);
      for (let i = 0; i < state.plots.length; i += 1) harvestAt(state, i);
      if (day % 3 === 0) sellAll(state);
      const result = nextDay(state);
      if (result.yearOver) break;
    }
    sellAll(state);
    state.phase = 'over';
    return { screen: 'end', overlay: 'end' };
  }

  if (name === 'play') {
    // Day-by-day script with selective watering, so the beds freeze at a spread of
    // stages: ready, growing, sprouting, fresh seeds and empty soil, on day 9 (Summer).
    state.seeds = { carrot: 4, tomato: 4, strawberry: 3, sunflower: 2, corn: 2, pumpkin: 2 };
    // Day 1: first bed in.
    plantSpread(state, ['carrot', 'tomato', 'strawberry', 'sunflower']);
    waterSlots(state, [0, 1, 2, 3]);
    nextDay(state); // day 2: carrot .75, tomato/strawberry .33, sunflower .25
    // Day 2: water the first bed again.
    waterSlots(state, [0, 1, 2, 3]);
    nextDay(state); // day 3: carrot ready, tomato/strawberry .67, sunflower .5
    // Day 3: second bed in; the first bed gets one last drink, then freezes.
    plantSpread(state, ['corn', 'pumpkin', 'carrot', 'tomato']);
    waterSlots(state, [4, 5, 6, 7]);
    nextDay(state); // day 4: bed 1 ready/growing; bed 2: corn .25, pumpkin .2, carrot .75, tomato .33
    // Day 4: water the second bed again.
    waterSlots(state, [4, 5, 6, 7]);
    nextDay(state); // day 5: bed 2: corn .5, pumpkin .4, carrot ready, tomato .67
    // Day 5: third bed in.
    plantSpread(state, ['strawberry', 'sunflower']);
    waterSlots(state, [8, 9]);
    nextDay(state); // day 6: bed 2 grows once more (corn .75, pumpkin .6, tomato ready); bed 3: .33/.25
    // Day 6: fourth bed in.
    plantSpread(state, ['pumpkin', 'corn']);
    waterSlots(state, [10, 11]);
    nextDay(state); // day 7: bed 3: .67/.5; bed 4: .2/.25
    // Day 7: water beds 3 and 4.
    waterSlots(state, [8, 9, 10, 11]);
    nextDay(state); // day 8 (Summer): bed 3: strawberry ready, sunflower .75; bed 4: pumpkin .4, corn .5
    // Day 8: fresh seeds in the last bed, left unwatered so they show as seeds.
    plantSpread(state, ['carrot', 'tomato']);
    nextDay(state); // day 9: beds 3-4 finish their last drink; fresh seeds stay seeds
    waterAll(state);
    // Sell two ripe carrots for coins, keep the rest standing.
    let taken = 0;
    for (let i = 0; i < state.plots.length && taken < 2; i += 1) {
      if (state.plots[i].cropId === 'carrot' && state.plots[i].growth >= 1 && harvestAt(state, i)) taken += 1;
    }
    sellAll(state);
    state.tool = 'can';
    state.selectedSeed = 'tomato';
    return { screen: 'play', overlay: null };
  }

  // start (default): a fresh spring morning, first seeds in the soil, title on top.
  state.seeds = { carrot: 3, tomato: 2, strawberry: 2, sunflower: 1, corn: 1, pumpkin: 1 };
  plantSpread(state, ['carrot', 'tomato', 'strawberry']);
  waterAll(state);
  state.tool = 'can';
  state.selectedSeed = 'carrot';
  return { screen: 'title', overlay: 'start' };
}
