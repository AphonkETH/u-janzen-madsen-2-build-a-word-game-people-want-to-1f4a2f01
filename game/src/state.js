// The atelier's state and rules: the two modes (Orders and Free Play), the
// rack, the coins, the hearts and the streak. Rendering reads this state and
// never keeps its own copy; input calls these functions and nothing else.
import {
  DAYS, ORDERS_PER_DAY, HEARTS_PER_DAY, RUSH_ORDER_INDEX, RUSH_SECONDS,
  FREE_SECONDS, FREE_RACK_SIZE, HINT_COST, SWAPS_PER_DAY, MIN_FREE_WORD,
  ORDER_BASE_COINS, ORDER_COIN_PER_LETTER, STREAK_STEPS, GOLDEN_MULTIPLIER,
  RUSH_MULTIPLIER, DISTRACTORS, MAX_RACK, DAY_LENGTHS, RANKS,
} from './config.js';
import { ORDER_WORDS, CUSTOMERS } from './words.js';
import { FREE_WORDS, scoreWord } from './lexicon.js';
import { createRandom } from './random.js';

export const SCREEN_TITLE = 'title';
export const SCREEN_ORDERS = 'orders';
export const SCREEN_FREE = 'free';
export const SCREEN_DAY_END = 'dayend';
export const SCREEN_FINAL = 'final';

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';

// Pick `count` distractor letters that are not in `answer`.
function distractors(rng, answer, count) {
  const pool = LETTERS.split('').filter((ch) => !answer.includes(ch));
  const out = [];
  while (out.length < count) out.push(pool[rng.int(pool.length)]);
  return out;
}

// Build a rack for `answer`: its letters plus distractors, shuffled; one
// tile is golden (double coins when the word uses it).
function buildRack(rng, answer) {
  const letters = distractors(rng, answer, DISTRACTORS).concat(answer.split(''));
  const tiles = rng.shuffle(letters).slice(0, MAX_RACK).map((letter, i) => ({
    letter,
    golden: false,
    used: false,
    id: i,
  }));
  tiles[rng.int(tiles.length)].golden = true;
  return tiles;
}

function pickOrderWord(rng, day, used) {
  const [lo, hi] = DAY_LENGTHS[day - 1];
  const pool = ORDER_WORDS.filter(
    (e) => e.w.length >= lo && e.w.length <= hi && !used.has(e.w),
  );
  const pick = pool.length > 0 ? rng.pick(pool) : rng.pick(ORDER_WORDS);
  used.add(pick.w);
  return pick;
}

export function createGame(seed) {
  const rng = createRandom(seed);
  const game = {
    seed,
    screen: SCREEN_TITLE,
    best: 0,
    // Orders campaign
    day: 1,
    orderIndex: 0,
    hearts: HEARTS_PER_DAY,
    coins: 0,
    streak: 0,
    bestStreak: 0,
    ordersFilled: 0,
    ordersTotal: 0,
    swapsLeft: SWAPS_PER_DAY,
    order: null,
    rack: [],
    slots: [],
    feedback: '',
    rushLeft: 0,
    dayReport: null,
    usedWords: new Set(),
    // Free play
    free: null,
  };

  function streakMultiplier() {
    return STREAK_STEPS[Math.min(game.streak, STREAK_STEPS.length - 1)];
  }

  function startOrder() {
    const rush = game.orderIndex === RUSH_ORDER_INDEX;
    const entry = pickOrderWord(rng, game.day, game.usedWords);
    const customer = CUSTOMERS[rng.int(CUSTOMERS.length)];
    game.order = { ...entry, customer, rush };
    game.rack = buildRack(rng, entry.w);
    game.slots = Array.from({ length: entry.w.length }, () => null);
    game.feedback = rush
      ? 'Rush order — 30 seconds, double coins!'
      : `Order ${game.orderIndex + 1} of ${ORDERS_PER_DAY} — spell it to earn coins.`;
    game.rushLeft = rush ? RUSH_SECONDS : 0;
  }

  function firstUnusedRackIndex(letter) {
    return game.rack.findIndex((t) => !t.used && t.letter === letter);
  }

  function placeTile(index) {
    const tile = game.rack[index];
    if (!tile || tile.used) return false;
    const slot = game.slots.indexOf(null);
    if (slot === -1) return false;
    tile.used = true;
    game.slots[slot] = index;
    game.feedback = '';
    return true;
  }

  function placeLetter(letter) {
    const index = firstUnusedRackIndex(letter);
    return index === -1 ? false : placeTile(index);
  }

  function unplaceSlot(slot) {
    const index = game.slots[slot];
    if (index === null || index === undefined) return false;
    game.rack[index].used = false;
    game.slots[slot] = null;
    game.feedback = '';
    return true;
  }

  function clearSlots() {
    for (let i = 0; i < game.slots.length; i += 1) {
      if (game.slots[i] !== null) game.rack[game.slots[i]].used = false;
      game.slots[i] = null;
    }
  }

  function spelledWord() {
    return game.slots.map((i) => (i === null ? '' : game.rack[i].letter)).join('');
  }

  function submitOrder() {
    if (!game.order) return 'none';
    if (game.slots.includes(null)) {
      game.feedback = 'Fill every slot first.';
      return 'incomplete';
    }
    const word = spelledWord();
    if (word !== game.order.w) {
      game.hearts -= 1;
      game.streak = 0;
      clearSlots();
      if (game.hearts <= 0) {
        endDay();
        game.feedback = 'Out of hearts — the day ends here.';
        return 'dayover';
      }
      game.feedback = `Not quite — "${word}" is not the word. A heart is lost.`;
      return 'wrong';
    }
    const usedGolden = game.slots.some((i) => game.rack[i].golden);
    let pay = (ORDER_BASE_COINS + ORDER_COIN_PER_LETTER * word.length) * streakMultiplier();
    if (game.order.rush) pay *= RUSH_MULTIPLIER;
    if (usedGolden) pay *= GOLDEN_MULTIPLIER;
    game.coins += pay;
    game.streak += 1;
    game.bestStreak = Math.max(game.bestStreak, game.streak);
    game.ordersFilled += 1;
    game.ordersTotal += 1;
    game.feedback = `"${word}" — filled! +${pay} coins${usedGolden ? ' (golden tile!)' : ''}${game.order.rush ? ' (rush bonus!)' : ''}`;
    game.orderIndex += 1;
    if (game.orderIndex >= ORDERS_PER_DAY) {
      endDay();
      return 'daydone';
    }
    startOrder();
    return 'right';
  }

  function hint() {
    if (!game.order) return false;
    if (game.coins < HINT_COST) {
      game.feedback = `A hint costs ${HINT_COST} coins — you have ${game.coins}.`;
      return false;
    }
    const slot = game.slots.indexOf(null);
    if (slot === -1) return false;
    const letter = game.order.w[slot];
    const index = firstUnusedRackIndex(letter);
    if (index === -1) return false;
    game.coins -= HINT_COST;
    game.rack[index].used = true;
    game.slots[slot] = index;
    game.feedback = `Hint: slot ${slot + 1} is ${letter}.`;
    return true;
  }

  function skipOrder() {
    if (!game.order) return;
    game.streak = 0;
    game.feedback = `Skipped — the word was "${game.order.w}".`;
    game.orderIndex += 1;
    if (game.orderIndex >= ORDERS_PER_DAY) endDay();
    else startOrder();
  }

  function swapRack() {
    if (!game.order || game.swapsLeft <= 0) {
      game.feedback = game.swapsLeft <= 0 ? 'No swaps left today.' : '';
      return false;
    }
    game.swapsLeft -= 1;
    game.rack = buildRack(rng, game.order.w);
    game.slots = Array.from({ length: game.order.w.length }, () => null);
    game.feedback = 'Fresh rack — same word, new letters.';
    return true;
  }

  function endDay() {
    game.dayReport = {
      day: game.day,
      ordersFilled: game.ordersFilled,
      ordersTotal: game.ordersTotal,
      coins: game.coins,
      bestStreak: game.bestStreak,
      heartsLeft: Math.max(game.hearts, 0),
    };
    game.screen = game.day >= DAYS ? SCREEN_FINAL : SCREEN_DAY_END;
  }

  function nextDay() {
    game.day += 1;
    game.orderIndex = 0;
    game.hearts = HEARTS_PER_DAY;
    game.swapsLeft = SWAPS_PER_DAY;
    game.ordersFilled = 0;
    game.ordersTotal = 0;
    game.screen = SCREEN_ORDERS;
    startOrder();
  }

  function startOrders() {
    game.day = 1;
    game.orderIndex = 0;
    game.hearts = HEARTS_PER_DAY;
    game.coins = 0;
    game.streak = 0;
    game.bestStreak = 0;
    game.ordersFilled = 0;
    game.ordersTotal = 0;
    game.swapsLeft = SWAPS_PER_DAY;
    game.usedWords = new Set();
    game.screen = SCREEN_ORDERS;
    startOrder();
  }

  // ---- Free Play: 60 seconds, spell any valid word from a 9-tile rack. ----
  // The rack always holds at least one spellable word: it is seeded with a
  // real word's letters, and topped up the same way when it runs dry.
  function rackHasWord(rack) {
    const counts = {};
    for (const t of rack) counts[t.letter] = (counts[t.letter] || 0) + 1;
    for (const word of FREE_WORDS) {
      if (word.length < MIN_FREE_WORD) continue;
      const need = {};
      let ok = true;
      for (const ch of word) {
        need[ch] = (need[ch] || 0) + 1;
        if (need[ch] > (counts[ch] || 0)) { ok = false; break; }
      }
      if (ok) return true;
    }
    return false;
  }

  function seedFreeRack() {
    const words = [...FREE_WORDS].filter((w) => w.length >= 4 && w.length <= 6);
    const pick = words[rng.int(words.length)];
    const letters = pick.split('');
    while (letters.length < FREE_RACK_SIZE) letters.push(LETTERS[rng.int(LETTERS.length)]);
    const shuffled = rng.shuffle(letters);
    game.free.rack = shuffled.map((letter, i) => ({ letter, used: false, id: game.free.nextId + i }));
    game.free.nextId += shuffled.length;
  }

  function refillFreeRack() {
    const needed = FREE_RACK_SIZE - game.free.rack.length;
    for (let i = 0; i < needed; i += 1) {
      game.free.rack.push({ letter: LETTERS[rng.int(LETTERS.length)], used: false, id: game.free.nextId });
      game.free.nextId += 1;
    }
    if (!rackHasWord(game.free.rack)) seedFreeRack();
  }

  function startFree() {
    game.free = {
      secondsLeft: FREE_SECONDS,
      score: 0,
      rack: [],
      slots: [],
      found: [],
      bestWord: '',
      bestScore: 0,
      feedback: 'Spell any real word — 3 letters or more.',
      nextId: 0,
    };
    refillFreeRack();
    game.screen = SCREEN_FREE;
  }

  function freePlace(index) {
    const tile = game.free.rack[index];
    if (!tile || tile.used) return false;
    tile.used = true;
    game.free.slots.push(index);
    return true;
  }

  function freePlaceLetter(letter) {
    const index = game.free.rack.findIndex((t) => !t.used && t.letter === letter);
    return index === -1 ? false : freePlace(index);
  }

  function freeBackspace() {
    const index = game.free.slots.pop();
    if (index === undefined) return false;
    game.free.rack[index].used = false;
    return true;
  }

  function freeSpelled() {
    return game.free.slots.map((i) => game.free.rack[i].letter).join('');
  }

  function freeSubmit() {
    const word = freeSpelled();
    // A failed attempt hands the letters back, so the player can try a new
    // word right away instead of unpicking tiles one by one.
    const handBack = () => {
      for (const i of game.free.slots) game.free.rack[i].used = false;
      game.free.slots = [];
    };
    if (word.length < MIN_FREE_WORD) {
      game.free.feedback = `Too short — words need ${MIN_FREE_WORD} letters or more.`;
      handBack();
      return 'short';
    }
    if (game.free.found.includes(word)) {
      game.free.feedback = `"${word}" is already on the board.`;
      handBack();
      return 'repeat';
    }
    if (!FREE_WORDS.has(word)) {
      game.free.feedback = `"${word}" is not in the atelier's dictionary.`;
      handBack();
      return 'invalid';
    }
    const points = scoreWord(word);
    game.free.score += points;
    game.free.found.push(word);
    if (points > game.free.bestScore) {
      game.free.bestScore = points;
      game.free.bestWord = word;
    }
    game.free.feedback = `"${word}" — +${points} points!`;
    const used = new Set(game.free.slots);
    game.free.rack = game.free.rack.filter((t, i) => !used.has(i));
    game.free.slots = [];
    refillFreeRack();
    return 'scored';
  }

  function tick(dt) {
    if (game.screen === SCREEN_ORDERS && game.order && game.order.rush && game.rushLeft > 0) {
      game.rushLeft = Math.max(0, game.rushLeft - dt);
      if (game.rushLeft === 0) {
        game.hearts -= 1;
        game.streak = 0;
        if (game.hearts <= 0) {
          endDay();
          game.feedback = 'The rush order ran out of time — the day ends here.';
        } else {
          game.feedback = 'Time ran out on the rush order — a heart is lost.';
          game.orderIndex += 1;
          if (game.orderIndex >= ORDERS_PER_DAY) endDay();
          else startOrder();
        }
      }
    }
    if (game.screen === SCREEN_FREE && game.free && game.free.secondsLeft > 0) {
      game.free.secondsLeft = Math.max(0, game.free.secondsLeft - dt);
      if (game.free.secondsLeft === 0) {
        game.free.feedback = 'Time! Your free-play score is in.';
        game.best = Math.max(game.best, game.free.score);
      }
    }
  }

  function rankTitle() {
    let title = RANKS[0].title;
    for (const rank of RANKS) if (game.coins >= rank.coins) title = rank.title;
    return title;
  }

  return {
    game,
    streakMultiplier,
    startOrder,
    placeTile,
    placeLetter,
    unplaceSlot,
    clearSlots,
    spelledWord,
    submitOrder,
    hint,
    skipOrder,
    swapRack,
    endDay,
    nextDay,
    startOrders,
    startFree,
    freePlace,
    freePlaceLetter,
    freeBackspace,
    freeSpelled,
    freeSubmit,
    tick,
    rankTitle,
  };
}
