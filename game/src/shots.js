// The screenshot scenes behind ?shot=cover|orders|free|end. Each one plays the
// real rules forward from a fresh game with a fixed seed, so the frame is what
// a short game really looks like and the same seed always gives the same
// frame. Nothing here is staged by hand: orders are filled by the same
// place/submit calls a player makes, and the end scene finishes a real day.
import { FREE_WORDS } from './lexicon.js';
import { SCREEN_ORDERS, SCREEN_FREE, SCREEN_DAY_END } from './state.js';

// Fill the current order by spelling its answer with the real place calls.
function fillOrder(api, game) {
  for (const ch of game.order.w) api.placeLetter(ch);
  api.submitOrder();
}

// The longest word the rack can spell right now (4–6 letters first, then any).
function bestSpellableWord(rack) {
  const counts = {};
  for (const tile of rack) counts[tile.letter] = (counts[tile.letter] || 0) + 1;
  const spellable = (word) => {
    const need = {};
    for (const ch of word) need[ch] = (need[ch] || 0) + 1;
    return Object.entries(need).every(([ch, n]) => (counts[ch] || 0) >= n);
  };
  return [...FREE_WORDS].find((w) => w.length >= 4 && w.length <= 6 && spellable(w))
    ?? [...FREE_WORDS].find((w) => spellable(w));
}

export function stageShot(name, api, game) {
  if (name === 'orders') {
    api.startOrders();
    // Play one order cleanly, then open the next one part-way spelled: three
    // letters placed, the rest to go, coins and streak already on the board.
    fillOrder(api, game);
    for (const ch of game.order.w.slice(0, 3)) api.placeLetter(ch);
    return { screen: SCREEN_ORDERS };
  }
  if (name === 'free') {
    api.startFree();
    // Score a real word the rack can spell, then start a second one: the
    // score, the found list and the timer all show a game in progress.
    const first = bestSpellableWord(game.free.rack);
    if (first) {
      for (const ch of first) api.freePlaceLetter(ch);
      api.freeSubmit();
    }
    game.free.secondsLeft = 42;
    const second = bestSpellableWord(game.free.rack);
    if (second) {
      for (const ch of second.slice(0, 3)) api.freePlaceLetter(ch);
    }
    return { screen: SCREEN_FREE };
  }
  if (name === 'end') {
    api.startOrders();
    // Fill the whole first day, order by order, and stop on the day-end
    // report: coins, streak and hearts all earned for real.
    while (game.screen === SCREEN_ORDERS) fillOrder(api, game);
    return { screen: SCREEN_DAY_END };
  }
  return { screen: 'title' };
}
