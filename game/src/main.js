// main.js — boots Sunnypatch Garden, wires every click and key, runs the day clock.
// One clear job: orchestration only. Rules live in state.js, pictures in render.js.
import { CROPS, CROP_BY_ID } from './crops.js';
import {
  createState, plantAt, waterAt, harvestAt, clearAt, buySeed, sellAll,
  endDay, starsFor, DAY_SECONDS, seasonOf,
} from './state.js';
import { stageShot } from './shots.js';
import { sfx, unlockAudio, setMuted } from './audio.js';
import * as render from './render.js';

const params = new URLSearchParams(location.search);
const seed = Number(params.get('seed')) || 1;
const shot = params.get('shot');
const state = createState({ seed });

let timer = null;

function tick() {
  if (state.phase !== 'playing' || state.paused) return;
  state.dayProgress += 0.1;
  if (state.dayProgress >= DAY_SECONDS) {
    state.dayProgress = 0;
    const result = endDay(state);
    if (result.yearOver) {
      finishYear();
    } else if (result.seasonChanged) {
      sfx.season();
      render.showSeason(state, result.newSeason);
      render.showToast(`${result.newSeason} has arrived!`, 'good');
    } else {
      sfx.dayEnd();
      if (state.weather.id === 'rainy') {
        sfx.rain();
        render.showToast('🌧️ Rain! Every plot is watered for free.', 'good');
      }
    }
    // A new season starts with a fresh tally; the overlay above already read the old one.
    state.seasonStats = { planted: 0, harvested: 0, earned: 0 };
  }
  render.update(state);
}

function finishYear() {
  state.phase = 'over';
  clearInterval(timer);
  timer = null;
  const stars = starsFor(state);
  if (stars >= 2) sfx.win();
  else sfx.dayEnd();
  render.showEnd(state, stars);
  render.update(state);
}

function startGame() {
  unlockAudio();
  state.phase = 'playing';
  render.hideStart();
  sfx.dayEnd();
  if (!timer) timer = setInterval(tick, 100);
  render.update(state);
}

const handlers = {
  onTool(tool) {
    if (state.phase !== 'playing' || state.paused) return;
    state.tool = tool;
    sfx.click();
    render.update(state);
  },

  onSeedSelect(cropId) {
    if (state.phase !== 'playing' || state.paused) return;
    state.selectedSeed = cropId;
    state.tool = 'seeds';
    sfx.click();
    const crop = CROP_BY_ID[cropId];
    render.showToast(`${crop.emoji} ${crop.name} selected — click an empty plot to plant`);
    render.update(state);
  },

  onPlot(index) {
    if (state.phase !== 'playing' || state.paused) return;
    unlockAudio();
    const plot = state.plots[index];
    if (state.tool === 'seeds') {
      if (!plot.cropId && (state.seeds[state.selectedSeed] ?? 0) <= 0) {
        sfx.error();
        render.showToast(`No ${CROP_BY_ID[state.selectedSeed].name} seeds left — buy more in the shop!`, 'bad');
        render.update(state);
        return;
      }
      if (plantAt(state, index)) {
        sfx.plant();
        render.showToast(`Planted ${CROP_BY_ID[state.selectedSeed].name} 🌱 — now water it!`, 'good');
      } else {
        sfx.error();
        render.showToast(plot.cropId ? 'That plot is already planted.' : 'Cannot plant here.', 'bad');
      }
    } else if (state.tool === 'can') {
      if (waterAt(state, index)) {
        sfx.water();
        render.showToast('💧 Watered! This crop will grow by tomorrow.', 'good');
      } else {
        sfx.error();
        render.showToast(!plot.cropId ? 'Nothing planted here to water.' : 'Already well watered.', 'bad');
      }
    } else if (state.tool === 'harvest') {
      const crop = harvestAt(state, index);
      if (crop) {
        sfx.harvest();
        render.showToast(`Harvested ${crop.emoji} ${crop.name}! Sell it for 🪙 ${crop.sellPrice}.`, 'good');
      } else {
        sfx.error();
        render.showToast(!plot.cropId ? 'Nothing planted here.' : 'Not ready yet — keep it watered!', 'bad');
      }
    } else if (state.tool === 'shovel') {
      if (clearAt(state, index)) {
        sfx.click();
        render.showToast('Plot cleared.');
      } else {
        sfx.error();
        render.showToast('That plot is already empty.', 'bad');
      }
    }
    render.update(state);
  },

  onBuy(cropId) {
    if (state.phase !== 'playing' || state.paused) return;
    unlockAudio();
    if (buySeed(state, cropId)) {
      sfx.buy();
      render.showToast(`Bought a ${CROP_BY_ID[cropId].name} seed 🪙`, 'good');
    } else {
      sfx.error();
      render.showToast('Not enough coins yet — harvest and sell first!', 'bad');
    }
    render.update(state);
  },

  onSell() {
    if (state.phase !== 'playing' || state.paused) return;
    const earned = sellAll(state);
    if (earned > 0) {
      sfx.coin();
      render.showToast(`Sold the harvest for 🪙 ${earned}!`, 'good');
    } else {
      sfx.error();
      render.showToast('Nothing to sell — harvest a ripe crop first.', 'bad');
    }
    render.update(state);
  },

  onEndDay() {
    if (state.phase !== 'playing' || state.paused) return;
    state.dayProgress = 0;
    const result = endDay(state);
    if (result.yearOver) finishYear();
    else if (result.seasonChanged) {
      sfx.season();
      render.showSeason(state, result.newSeason);
      state.seasonStats = { planted: 0, harvested: 0, earned: 0 };
    } else {
      sfx.dayEnd();
      if (state.weather.id === 'rainy') render.showToast('🌧️ Rain! Every plot is watered for free.', 'good');
      else render.showToast(`Day ${state.day} of the year — ${seasonOf(state.day)} keeps turning.`);
    }
    render.update(state);
  },

  onSeasonContinue() {
    render.hideSeason();
    state.phase = 'playing';
    render.update(state);
  },

  onMute() {
    state.muted = !state.muted;
    setMuted(state.muted);
    render.update(state);
  },

  onPause() {
    if (state.phase === 'title' || state.phase === 'over') return;
    if (state.phase === 'season') return;
    state.paused = !state.paused;
    render.showPause(state.paused);
    render.update(state);
  },

  onStart() { startGame(); },
};

function wireKeys() {
  const keyToCrop = {};
  CROPS.forEach((crop, i) => { keyToCrop[String(i + 1)] = crop.id; });
  window.addEventListener('keydown', (e) => {
    if (e.key === 'p' || e.key === 'P') { handlers.onPause(); return; }
    if (e.key === 'm' || e.key === 'M') { handlers.onMute(); return; }
    if (state.phase !== 'playing' || state.paused) return;
    if (keyToCrop[e.key]) handlers.onSeedSelect(keyToCrop[e.key]);
    else if (e.key === 'w' || e.key === 'W') handlers.onTool('can');
    else if (e.key === 'h' || e.key === 'H') handlers.onTool('harvest');
    else if (e.key === 'x' || e.key === 'X') handlers.onTool('shovel');
    else if (e.key === ' ') { e.preventDefault(); handlers.onEndDay(); }
  });
}

// Debug handle for the screenshot script and playtests: the real handlers and state.
window.Sunnypatch = { state, handlers, startGame };

render.initRender(handlers);
wireKeys();

// Staged screenshot mode: ?shot=start|play|harvest|end&seed=1 builds a fixed scene.
// The staged class freezes the ready-crop bob animation so the same seed always
// renders the same pixels.
if (shot) {
  document.body.classList.add('staged');
  const staged = stageShot(shot, state);
  if (staged.screen === 'title') {
    render.showStart();
  } else {
    // The title overlay starts visible in the HTML: hide it for play/harvest/end
    // shots, or it would sit behind the results panel.
    render.hideStart();
    if (staged.screen === 'end') render.showEnd(state, starsFor(state));
  }
} else {
  render.showStart();
}
render.update(state);
