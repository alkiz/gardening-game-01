// render.js — builds the garden DOM once and refreshes it from state.
// One clear job: everything the player sees, nothing the rules decide.
import { CROPS, CROP_BY_ID, stageArt, stageOf, STAGE_NAMES } from './crops.js';
import { SEASONS, SEASON_EMOJI, DAYS_PER_SEASON, TOTAL_DAYS, BED_COUNT, PLOTS_PER_BED, harvestValue, readyCount, seasonOf } from './state.js';

let handlers = null;
let toastTimer = null;

const $ = (id) => document.getElementById(id);

function el(tag, cls, text) {
  const n = document.createElement(tag);
  if (cls) n.className = cls;
  if (text !== undefined) n.textContent = text;
  return n;
}

export function initRender(h) {
  handlers = h;
  // Tool buttons.
  for (const btn of document.querySelectorAll('.tool')) {
    btn.addEventListener('click', () => handlers.onTool(btn.dataset.tool));
  }
  $('muteBtn').addEventListener('click', () => handlers.onMute());
  $('pauseBtn').addEventListener('click', () => handlers.onPause());
  $('endDayBtn').addEventListener('click', () => handlers.onEndDay());
  $('sellBtn').addEventListener('click', () => handlers.onSell());
  $('startBtn').addEventListener('click', () => handlers.onStart());
  $('resumeBtn').addEventListener('click', () => handlers.onPause());
  $('seasonBtn').addEventListener('click', () => handlers.onSeasonContinue());
  $('playAgainBtn').addEventListener('click', () => location.reload());

  // Garden beds: 4 beds x 4 plots.
  const beds = $('beds');
  for (let b = 0; b < BED_COUNT; b += 1) {
    const bed = el('div', 'bed');
    for (let p = 0; p < PLOTS_PER_BED; p += 1) {
      const index = b * PLOTS_PER_BED + p;
      const plot = el('div', 'plot empty');
      plot.dataset.index = String(index);
      plot.addEventListener('click', () => handlers.onPlot(index));
      const label = el('span', 'bed-label', `Bed ${b + 1}`);
      plot.append(label, el('div', 'art', '·'), el('div', 'stage', 'Empty soil'), el('div', 'water', ''));
      bed.append(plot);
    }
    beds.append(bed);
  }

  // Seed inventory + shop rows, one per crop.
  const seeds = $('seeds');
  const shop = $('shop');
  for (const crop of CROPS) {
    const row = el('div', 'inv-row');
    row.dataset.crop = crop.id;
    row.addEventListener('click', () => handlers.onSeedSelect(crop.id));
    row.append(
      el('span', 'emoji', crop.emoji),
      (() => { const n = el('span', 'name', crop.name); n.append(el('small', '', `${crop.days} days · loves ${crop.season}`)); return n; })(),
      el('span', 'count', '0'),
    );
    seeds.append(row);

    const srow = el('div', 'shop-row');
    srow.append(
      el('span', 'emoji', crop.emoji),
      (() => { const n = el('span', 'name', crop.name); n.append(el('small', '', `sells for 🪙 ${crop.sellPrice}`)); return n; })(),
      el('span', 'season-tag', `♥ ${crop.season}`),
      el('span', 'price', `🪙 ${crop.seedPrice}`),
    );
    const buy = el('button', 'buy-btn', 'Buy');
    buy.addEventListener('click', (e) => { e.stopPropagation(); handlers.onBuy(crop.id); });
    srow.append(buy);
    shop.append(srow);
  }

  // Harvest inventory rows.
  const harvest = $('harvest');
  for (const crop of CROPS) {
    const row = el('div', 'inv-row');
    row.dataset.crop = crop.id;
    row.append(
      el('span', 'emoji', crop.emoji),
      (() => { const n = el('span', 'name', crop.name); n.append(el('small', '', `sells for 🪙 ${crop.sellPrice} each`)); return n; })(),
      el('span', 'count', '0'),
    );
    harvest.append(row);
  }

  // Season calendar: 4 blocks of 7 days.
  const cal = $('calendar');
  for (const season of SEASONS) {
    const block = el('div', `season-block ${season.toLowerCase()}`);
    block.append(el('h3', '', `${SEASON_EMOJI[season]} ${season}`));
    const days = el('div', 'season-days');
    for (let d = 0; d < DAYS_PER_SEASON; d += 1) {
      const dayNum = SEASONS.indexOf(season) * DAYS_PER_SEASON + d + 1;
      days.append(el('div', 'day-cell', String(dayNum)));
    }
    block.append(days);
    cal.append(block);
  }
}

function toolLabel(tool, state) {
  if (tool === 'can') return ['💧 Watering Can', '— click a plot to water it'];
  if (tool === 'harvest') return ['🧺 Harvest Basket', '— click a glowing ready crop'];
  if (tool === 'shovel') return ['🪓 Shovel', '— click a plot to clear it'];
  const crop = CROP_BY_ID[state.selectedSeed];
  return [`🌱 ${crop.emoji} ${crop.name} Seeds`, '— click an empty plot to plant'];
}

export function update(state) {
  const season = seasonOf(state.day);
  $('coins').textContent = `🪙 ${state.coins}`;
  $('dayText').textContent = `${SEASON_EMOJI[season]} ${season} · Day ${Math.min(state.day, TOTAL_DAYS)} / ${TOTAL_DAYS}`;
  $('weatherText').textContent = `${state.weather.emoji} ${state.weather.label} · next: ${state.nextWeather.emoji}`;
  $('dayBar').style.width = `${Math.round((state.dayProgress / 20) * 100)}%`;
  $('muteBtn').textContent = state.muted ? '🔇 Muted' : '🔊 Sound';
  $('pauseBtn').textContent = state.paused ? '▶ Resume' : '⏸ Pause';

  // Calendar: past days struck through, today outlined.
  const cells = document.querySelectorAll('.day-cell');
  cells.forEach((cell, i) => {
    const dayNum = i + 1;
    cell.classList.toggle('past', dayNum < state.day);
    cell.classList.toggle('today', dayNum === state.day && state.phase !== 'over');
  });

  // Tools + hand.
  for (const btn of document.querySelectorAll('.tool')) {
    btn.classList.toggle('active', btn.dataset.tool === state.tool);
  }
  const [hand, hint] = toolLabel(state.tool, state);
  $('handText').textContent = hand;
  $('handHint').textContent = hint;

  // Plots.
  const plots = document.querySelectorAll('.plot');
  plots.forEach((node, i) => {
    const plot = state.plots[i];
    const art = node.querySelector('.art');
    const stage = node.querySelector('.stage');
    const water = node.querySelector('.water');
    const bar = node.querySelector('.growthbar');
    if (bar) bar.remove();
    node.classList.toggle('empty', !plot.cropId);
    if (!plot.cropId) {
      art.textContent = '·';
      art.className = 'art';
      stage.textContent = 'Empty soil';
      stage.className = 'stage';
      water.textContent = '';
      return;
    }
    const crop = CROP_BY_ID[plot.cropId];
    const s = stageOf(plot.growth);
    art.textContent = stageArt(crop, s);
    art.className = `art${s === 3 ? ' young' : ''}${s === 4 ? ' ready' : ''}`;
    stage.textContent = s === 4 ? '✨ READY!' : `${crop.name} · ${STAGE_NAMES[s]}`;
    stage.className = `stage${s === 4 ? ' ready-tag' : ''}`;
    water.textContent = plot.moisture > 0 ? `💧 Watered${plot.moisture > 1 ? ' ×2' : ''}` : '🏜️ Thirsty — water me!';
    water.className = `water${plot.moisture > 0 ? '' : ' dry'}`;
    if (s < 4) {
      const gb = el('div', 'growthbar');
      gb.append(el('div', ''));
      gb.firstChild.style.width = `${Math.round(plot.growth * 100)}%`;
      node.append(gb);
    }
  });

  // Seed inventory counts + selection.
  for (const row of document.querySelectorAll('#seeds .inv-row')) {
    row.querySelector('.count').textContent = `×${state.seeds[row.dataset.crop] ?? 0}`;
    row.classList.toggle('selected', state.tool === 'seeds' && state.selectedSeed === row.dataset.crop);
  }
  // Harvest inventory counts.
  for (const row of document.querySelectorAll('#harvest .inv-row')) {
    row.querySelector('.count').textContent = `×${state.harvest[row.dataset.crop] ?? 0}`;
  }
  const value = harvestValue(state);
  const sellBtn = $('sellBtn');
  sellBtn.disabled = value === 0;
  sellBtn.textContent = value > 0 ? `💰 Sell All Harvest (🪙 ${value})` : '💰 Sell All Harvest';
  // Shop buy buttons + season tags.
  const shopRows = document.querySelectorAll('#shop .shop-row');
  shopRows.forEach((row, i) => {
    const crop = CROPS[i];
    row.querySelector('.buy-btn').disabled = state.coins < crop.seedPrice;
    const tag = row.querySelector('.season-tag');
    tag.classList.toggle('now', crop.season === season);
    tag.textContent = crop.season === season ? `★ ${crop.season} now!` : `♥ ${crop.season}`;
  });

  // Ready-crop nudge in the hint line.
  const ready = readyCount(state);
  if (state.phase === 'playing' && ready > 0) {
    $('handHint').textContent = `🌟 ${ready} crop${ready > 1 ? 's are' : ' is'} ready — harvest with 🧺!`;
  }
}

export function showToast(text, kind = '') {
  const toast = $('toast');
  toast.textContent = text;
  toast.className = `toast show ${kind}`;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { toast.className = 'toast'; }, 2400);
}

export function showStart() {
  $('startOverlay').classList.remove('hidden');
}
export function hideStart() {
  $('startOverlay').classList.add('hidden');
}
export function showPause(paused) {
  $('pauseOverlay').classList.toggle('hidden', !paused);
}
export function showSeason(state, newSeason) {
  $('seasonTitle').textContent = `${SEASON_EMOJI[newSeason]} ${newSeason} arrives!`;
  $('seasonStats').innerHTML =
    `Last season you planted <b>${state.seasonStats.planted}</b> seeds, ` +
    `harvested <b>${state.seasonStats.harvested}</b> crops and earned <b>🪙 ${state.seasonStats.earned}</b>.<br>` +
    `Total so far: <b>${state.stats.harvested}</b> harvested · <b>🪙 ${state.stats.earned}</b> earned · ` +
    `<b>${state.coins}</b> coins in hand.<br>` +
    `${newSeason === 'Winter' ? '❄️ Winter is cold — everything grows slower. Plant hardy crops and save coins.' : ''}` +
    `${newSeason === 'Summer' ? '☀️ Summer sun — tomatoes and sunflowers grow 1.5× faster now!' : ''}` +
    `${newSeason === 'Autumn' ? '🍂 Autumn — corn and pumpkins are in season, plant them now!' : ''}`;
  $('seasonOverlay').classList.remove('hidden');
}
export function hideSeason() {
  $('seasonOverlay').classList.add('hidden');
}
export function showEnd(state, stars) {
  $('endTitle').textContent = state.stats.earned >= 90 ? '🎉 A Year in the Garden!' : '🌱 A Year in the Garden!';
  $('endStars').textContent = '★'.repeat(stars) + '☆'.repeat(3 - stars);
  $('endStats').innerHTML =
    `Crops planted: <b>${state.stats.planted}</b><br>` +
    `Crops harvested: <b>${state.stats.harvested}</b> · sold: <b>${state.stats.sold}</b><br>` +
    `Coins earned from sales: <b>🪙 ${state.stats.earned}</b><br>` +
    `Coins in hand: <b>🪙 ${state.coins}</b> · times watered: <b>${state.stats.watered}</b><br>` +
    `${state.stats.earned >= 150 ? '🏆 Master Gardener! The whole village wants your seeds.' : state.stats.earned >= 90 ? '🌻 Fine harvest! Your garden fed the neighbourhood.' : '🌱 A quiet year — try planting what each season loves next time!'}`;
  $('endOverlay').classList.remove('hidden');
}
