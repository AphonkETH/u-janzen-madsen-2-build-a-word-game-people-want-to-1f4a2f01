// The atelier's fixed numbers: days, orders, hearts, coins, timers, rack sizes.
// One place for every tunable, so a balance change is one edit, not a hunt.
export const DAYS = 5;
export const ORDERS_PER_DAY = 5;
export const HEARTS_PER_DAY = 3;
export const RUSH_ORDER_INDEX = 4;
export const RUSH_SECONDS = 30;
export const FREE_SECONDS = 60;
export const FREE_RACK_SIZE = 9;
export const HINT_COST = 5;
export const SWAPS_PER_DAY = 1;
export const MIN_FREE_WORD = 3;

// Coins: a correct order pays its base plus a length bonus, times the streak
// multiplier; a rush order pays double; a word spelled with the golden tile
// doubles again. A wrong submit costs one heart.
export const ORDER_BASE_COINS = 5;
export const ORDER_COIN_PER_LETTER = 2;
export const STREAK_STEPS = [1, 1, 2, 2, 3, 3, 4, 5];
export const GOLDEN_MULTIPLIER = 2;
export const RUSH_MULTIPLIER = 2;

// Rank titles for the final screen, by total coins earned.
export const RANKS = [
  { coins: 0, title: 'Word Apprentice' },
  { coins: 60, title: 'Letter Crafter' },
  { coins: 120, title: 'Wordsmith' },
  { coins: 200, title: 'Master Lexicographer' },
];

// Rack: an order's rack holds its answer's letters plus this many distractors.
export const DISTRACTORS = 2;
export const MAX_RACK = 9;

// The day's word lengths: short words early, longer words as the week goes on.
export const DAY_LENGTHS = [
  [3, 4],
  [4, 5],
  [5, 6],
  [5, 6],
  [6, 8],
];
