// Boot and the one loop: the game is DOM, so there is no frame to paint — the
// loop only ticks the rush and free-play clocks and re-renders when a clock
// moves. Every action re-renders through the same draw call.
//
// ?seed=N fixes the rack, the customers and the distractor letters.
// ?shot=cover|orders|free|end (with &seed=N) stages that scene instead of
// starting on the title screen, draws it once and sets window.__shotReady
// for a screenshot.
import { createGame, SCREEN_TITLE } from './state.js';
import { createRenderer } from './render.js';
import { createInput } from './input.js';
import { stageShot } from './shots.js';
import { sounds } from './audio.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);

const { game, ...engine } = createGame(seed);
const app = document.getElementById('app');
const status = document.getElementById('status');

// The renderer calls back into these actions; each one sounds, acts and
// re-draws, so the screen always shows the state the rules just made.
const api = {
  ...engine,
  startOrders() { engine.startOrders(); sounds.click(); draw(); },
  startFree() { engine.startFree(); sounds.click(); draw(); },
  nextDay() { engine.nextDay(); sounds.click(); draw(); },
  toTitle() { game.screen = SCREEN_TITLE; sounds.click(); draw(); },
  placeTile(i) { if (engine.placeTile(i)) { sounds.place(); draw(); } },
  placeLetter(ch) { if (engine.placeLetter(ch)) { sounds.place(); draw(); return true; } return false; },
  unplaceSlot(i) { if (engine.unplaceSlot(i)) { sounds.unplace(); draw(); } },
  submitOrder() {
    const result = engine.submitOrder();
    if (result === 'right' || result === 'daydone') sounds.correct();
    else if (result === 'wrong' || result === 'dayover') sounds.wrong();
    draw();
  },
  hint() { if (engine.hint()) { sounds.coin(); draw(); } else draw(); },
  skipOrder() { engine.skipOrder(); draw(); },
  swapRack() { if (engine.swapRack()) { sounds.click(); draw(); } else draw(); },
  freePlace(i) { if (engine.freePlace(i)) { sounds.place(); draw(); } },
  freePlaceLetter(ch) { if (engine.freePlaceLetter(ch)) { sounds.place(); draw(); return true; } return false; },
  freeBackspace() { if (engine.freeBackspace()) { sounds.unplace(); draw(); } },
  freeSubmit() {
    const result = engine.freeSubmit();
    if (result === 'scored') sounds.correct();
    else if (result === 'invalid' || result === 'repeat') sounds.wrong();
    draw();
  },
  rankTitle() { return engine.rankTitle(); },
  streakMultiplier() { return engine.streakMultiplier(); },
};

const renderer = createRenderer(app, api);
createInput(api, () => game);

function draw() {
  renderer.draw(game);
  const summary = game.screen === 'orders' && game.order
    ? `Day ${game.day}, order ${game.orderIndex + 1} of 5: ${game.order.clue}. ${game.coins} coins, ${game.hearts} hearts.`
    : game.screen === 'free'
      ? `Free play: ${game.free.score} points, ${Math.ceil(game.free.secondsLeft)} seconds left.`
      : 'Word Orders — Lexa’s Letter Atelier.';
  status.textContent = summary;
}

function runShot(name) {
  stageShot(name, api, game);
  draw();
  window.__shotReady = true;
}

if (shot) {
  runShot(shot);
} else {
  draw();
  let last = performance.now();
  let shownSecond = -1;
  function frame(now) {
    const dt = Math.min(0.25, (now - last) / 1000);
    last = now;
    const before = game.screen === 'orders' ? Math.ceil(game.rushLeft) : game.screen === 'free' ? Math.ceil(game.free.secondsLeft) : -1;
    engine.tick(dt);
    const after = game.screen === 'orders' ? Math.ceil(game.rushLeft) : game.screen === 'free' ? Math.ceil(game.free.secondsLeft) : -1;
    if (after !== before || after !== shownSecond) {
      shownSecond = after;
      draw();
    }
    requestAnimationFrame(frame);
  }
  requestAnimationFrame(frame);
}
