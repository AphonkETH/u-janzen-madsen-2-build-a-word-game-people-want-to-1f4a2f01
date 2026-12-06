// The atelier's look: every screen is plain DOM (crisp text that stays
// readable when a screenshot is shrunk), built from the state and nothing else.
// Rendering never keeps its own copy of the game — it reads `game` each time.
import {
  DAYS, ORDERS_PER_DAY, HEARTS_PER_DAY, RUSH_SECONDS, FREE_SECONDS,
} from './config.js';
import {
  SCREEN_TITLE, SCREEN_ORDERS, SCREEN_FREE, SCREEN_DAY_END, SCREEN_FINAL,
} from './state.js';

const NS = 'http://www.w3.org/2000/svg';

function el(tag, cls, text) {
  const node = document.createElement(tag);
  if (cls) node.className = cls;
  if (text !== undefined && text !== null) node.textContent = text;
  return node;
}

// A small drawn portrait: a face in the customer's colour with hair, eyes and
// a smile. Original art drawn in code, no image files.
function portrait(customer) {
  const svg = document.createElementNS(NS, 'svg');
  svg.setAttribute('viewBox', '0 0 64 64');
  svg.setAttribute('class', 'portrait');
  svg.setAttribute('aria-hidden', 'true');
  const bg = document.createElementNS(NS, 'circle');
  bg.setAttribute('cx', '32');
  bg.setAttribute('cy', '32');
  bg.setAttribute('r', '30');
  bg.setAttribute('fill', customer.colour);
  svg.appendChild(bg);
  const face = document.createElementNS(NS, 'circle');
  face.setAttribute('cx', '32');
  face.setAttribute('cy', '35');
  face.setAttribute('r', customer.face === 'square' ? '17' : '19');
  face.setAttribute('fill', '#f2c89b');
  svg.appendChild(face);
  const hair = document.createElementNS(NS, 'path');
  hair.setAttribute('d', 'M13 34 Q14 14 32 13 Q50 14 51 34 Q46 22 32 22 Q18 22 13 34 Z');
  hair.setAttribute('fill', customer.hair);
  svg.appendChild(hair);
  for (const cx of [25, 39]) {
    const eye = document.createElementNS(NS, 'circle');
    eye.setAttribute('cx', String(cx));
    eye.setAttribute('cy', '34');
    eye.setAttribute('r', '2.4');
    eye.setAttribute('fill', '#2b2118');
    svg.appendChild(eye);
  }
  const smile = document.createElementNS(NS, 'path');
  smile.setAttribute('d', 'M26 43 Q32 48 38 43');
  smile.setAttribute('stroke', '#2b2118');
  smile.setAttribute('stroke-width', '2');
  smile.setAttribute('fill', 'none');
  smile.setAttribute('stroke-linecap', 'round');
  svg.appendChild(smile);
  return svg;
}

function heartsRow(n) {
  const row = el('span', 'hearts');
  for (let i = 0; i < HEARTS_PER_DAY; i += 1) {
    row.appendChild(el('span', i < n ? 'heart full' : 'heart empty', i < n ? '♥' : '♡'));
  }
  return row;
}

function tileButton(api, tile, index, onClick) {
  const b = el('button', 'tile' + (tile.golden ? ' golden' : '') + (tile.used ? ' used' : ''), tile.letter);
  b.type = 'button';
  b.disabled = tile.used;
  b.setAttribute('aria-label', `letter ${tile.letter}${tile.golden ? ', golden' : ''}`);
  b.addEventListener('click', () => onClick(index));
  return b;
}

function slotBoxes(api, slots, rack, onUnplace) {
  const wrap = el('div', 'slots');
  slots.forEach((tileIndex, i) => {
    const letter = tileIndex === null ? '' : rack[tileIndex].letter;
    const golden = tileIndex !== null && rack[tileIndex].golden;
    const s = el('button', 'slot' + (golden ? ' golden' : '') + (letter ? ' filled' : ''), letter || '·');
    s.type = 'button';
    s.setAttribute('aria-label', `slot ${i + 1}${letter ? `, ${letter}` : ', empty'}`);
    s.addEventListener('click', () => onUnplace(i));
    wrap.appendChild(s);
  });
  return wrap;
}

function actionButton(label, onClick, disabled) {
  const b = el('button', 'action', label);
  b.type = 'button';
  b.disabled = !!disabled;
  b.addEventListener('click', onClick);
  return b;
}

export function createRenderer(root, api) {
  function topBar(left, right) {
    const bar = el('div', 'topbar');
    const l = el('div', 'topbar-left');
    for (const item of left) l.appendChild(item);
    const r = el('div', 'topbar-right');
    for (const item of right) r.appendChild(item);
    bar.appendChild(l);
    bar.appendChild(r);
    return bar;
  }

  function chip(text) {
    return el('span', 'chip', text);
  }

  function renderTitle(game) {
    const wrap = el('div', 'screen title-screen');
    const head = el('div', 'title-head');
    head.appendChild(el('h1', 'game-title', 'WORD ORDERS'));
    head.appendChild(el('p', 'game-sub', "Lexa's Letter Atelier — spell the word, fill the order"));
    wrap.appendChild(head);

    const howto = el('div', 'howto');
    howto.appendChild(el('h2', null, 'How to play'));
    const rules = el('ul', 'rules');
    const items = [
      'A customer orders a word: read the clue, then spell it from your letter rack.',
      'Click a tile (or type its letter) to place it. Click a filled slot to take a letter back.',
      'The twist: the rack is shared — a golden tile pays double, a rush order pays double, and your streak multiplies every coin.',
      'Orders run 5 days, 5 orders a day. Wrong words cost a heart; 3 hearts a day. Hints cost 5 coins, one rack swap a day.',
      'Free Play: 60 seconds, spell any real word you can from the rack.',
    ];
    for (const text of items) rules.appendChild(el('li', null, text));
    howto.appendChild(rules);
    const controls = el('p', 'controls', 'Controls: click tiles or type letters · Enter submits · Backspace takes a letter back · H hints · S swaps');
    howto.appendChild(controls);
    wrap.appendChild(howto);

    const buttons = el('div', 'menu-buttons');
    const start = actionButton('Start Orders — Day 1', () => api.startOrders());
    start.classList.add('primary');
    const free = actionButton('Free Play — 60 seconds', () => api.startFree());
    buttons.appendChild(start);
    buttons.appendChild(free);
    wrap.appendChild(buttons);
    if (game.best > 0) wrap.appendChild(el('p', 'best-line', `Best free-play score: ${game.best}`));
    wrap.appendChild(el('p', 'foot', 'A word game by the atelier — every word its own, every letter drawn here.'));
    return wrap;
  }

  function renderOrders(game) {
    const wrap = el('div', 'screen orders-screen');
    const order = game.order;
    wrap.appendChild(topBar(
      [chip(`Day ${game.day} of ${DAYS}`), chip(`Order ${Math.min(game.orderIndex + 1, ORDERS_PER_DAY)} of ${ORDERS_PER_DAY}`)],
      [chip(`Coins ${game.coins}`), heartsRow(game.hearts), chip(`Streak ×${api.streakMultiplier()}`)],
    ));
    if (order && order.rush) {
      const bar = el('div', 'rushbar');
      const fill = el('div', 'rushbar-fill');
      fill.style.width = `${Math.round((game.rushLeft / RUSH_SECONDS) * 100)}%`;
      bar.appendChild(fill);
      bar.appendChild(el('span', 'rushbar-label', `RUSH — ${Math.ceil(game.rushLeft)}s left, double coins`));
      wrap.appendChild(bar);
    }

    const customer = el('div', 'customer');
    customer.appendChild(portrait(order.customer));
    const bubble = el('div', 'bubble');
    bubble.appendChild(el('div', 'customer-name', `${order.customer.name} orders:`));
    bubble.appendChild(el('p', 'clue', `"${order.clue}"`));
    const hintLine = el('p', 'clue-hint', `${order.w.length} letters · starts with ${order.w[0]} · ${order.cat}`);
    bubble.appendChild(hintLine);
    customer.appendChild(bubble);
    wrap.appendChild(customer);

    wrap.appendChild(slotBoxes(api, game.slots, game.rack, (i) => api.unplaceSlot(i)));
    const rack = el('div', 'rack');
    game.rack.forEach((tile, i) => rack.appendChild(tileButton(api, tile, i, (j) => api.placeTile(j))));
    wrap.appendChild(rack);

    const actions = el('div', 'actions');
    actions.appendChild(actionButton('Submit word', () => api.submitOrder()));
    actions.appendChild(actionButton(`Hint −${5} coins`, () => api.hint(), game.coins < 5));
    actions.appendChild(actionButton(`Swap rack (${game.swapsLeft} left)`, () => api.swapRack(), game.swapsLeft <= 0));
    actions.appendChild(actionButton('Skip order', () => api.skipOrder()));
    wrap.appendChild(actions);
    wrap.appendChild(el('p', 'feedback', game.feedback));
    return wrap;
  }

  function renderFree(game) {
    const free = game.free;
    const wrap = el('div', 'screen free-screen');
    wrap.appendChild(topBar(
      [chip(`Free Play — ${Math.ceil(free.secondsLeft)}s left`)],
      [chip(`Score ${free.score}`), chip(`Best word: ${free.bestWord || '—'} (+${free.bestScore})`)],
    ));
    const bar = el('div', 'timerbar');
    const fill = el('div', 'timerbar-fill');
    fill.style.width = `${Math.round((free.secondsLeft / FREE_SECONDS) * 100)}%`;
    bar.appendChild(fill);
    wrap.appendChild(bar);
    wrap.appendChild(el('p', 'free-hint', 'Spell any real word — 3 letters or more. Longer and rarer letters pay more.'));
    const shownSlots = free.slots.slice();
    while (shownSlots.length < 4) shownSlots.push(null);
    wrap.appendChild(slotBoxes(api, shownSlots, free.rack, (slot) => {
      const index = free.slots[slot];
      if (index !== undefined) {
        free.rack[index].used = false;
        free.slots.splice(slot, 1);
      }
    }));
    const rack = el('div', 'rack');
    free.rack.forEach((tile, i) => {
      const b = el('button', 'tile' + (tile.used ? ' used' : ''), tile.letter);
      b.type = 'button';
      b.disabled = tile.used;
      b.addEventListener('click', () => api.freePlace(i));
      rack.appendChild(b);
    });
    wrap.appendChild(rack);
    const actions = el('div', 'actions');
    actions.appendChild(actionButton('Submit word', () => api.freeSubmit()));
    actions.appendChild(actionButton('Clear', () => {
      while (free.slots.length > 0) api.freeBackspace();
    }));
    actions.appendChild(actionButton('Back to title', () => api.toTitle()));
    wrap.appendChild(actions);
    wrap.appendChild(el('p', 'feedback', free.feedback));
    if (free.found.length > 0) {
      wrap.appendChild(el('p', 'found-line', `Found: ${free.found.join(' · ')}`));
    }
    return wrap;
  }

  function renderDayEnd(game) {
    const report = game.dayReport;
    const wrap = el('div', 'screen dayend-screen');
    wrap.appendChild(el('h1', 'game-title', `Day ${report.day} done`));
    const card = el('div', 'report');
    const rows = [
      ['Orders filled', `${report.ordersFilled} of ${ORDERS_PER_DAY}`],
      ['Coins', String(report.coins)],
      ['Best streak', `×${report.bestStreak}`],
      ['Hearts left', String(report.heartsLeft)],
    ];
    for (const [k, v] of rows) {
      const row = el('div', 'report-row');
      row.appendChild(el('span', null, k));
      row.appendChild(el('strong', null, v));
      card.appendChild(row);
    }
    wrap.appendChild(card);
    wrap.appendChild(el('p', 'day-note', report.ordersFilled === ORDERS_PER_DAY
      ? 'A perfect day — every customer left smiling.'
      : 'Some orders went unfilled — the atelier opens again tomorrow.'));
    const next = actionButton(`Start Day ${report.day + 1}`, () => api.nextDay());
    next.classList.add('primary');
    wrap.appendChild(next);
    return wrap;
  }

  function renderFinal(game) {
    const wrap = el('div', 'screen final-screen');
    wrap.appendChild(el('h1', 'game-title', 'The week is done!'));
    wrap.appendChild(el('p', 'rank-line', `Your rank: ${api.rankTitle()}`));
    const card = el('div', 'report');
    const rows = [
      ['Total coins', String(game.coins)],
      ['Orders filled', `${game.ordersFilled} of ${ORDERS_PER_DAY}`],
      ['Best streak', `×${game.bestStreak}`],
      ['Best free-play score', String(game.best)],
    ];
    for (const [k, v] of rows) {
      const row = el('div', 'report-row');
      row.appendChild(el('span', null, k));
      row.appendChild(el('strong', null, v));
      card.appendChild(row);
    }
    wrap.appendChild(card);
    wrap.appendChild(el('p', 'day-note', 'Lexa hangs the closed sign — the atelier’s best week yet.'));
    const again = actionButton('Play again', () => api.startOrders());
    again.classList.add('primary');
    const free = actionButton('Free Play instead', () => api.startFree());
    wrap.appendChild(again);
    wrap.appendChild(free);
    return wrap;
  }

  function draw(game) {
    root.textContent = '';
    let node;
    if (game.screen === SCREEN_ORDERS) node = renderOrders(game);
    else if (game.screen === SCREEN_FREE) node = renderFree(game);
    else if (game.screen === SCREEN_DAY_END) node = renderDayEnd(game);
    else if (game.screen === SCREEN_FINAL) node = renderFinal(game);
    else node = renderTitle(game);
    root.appendChild(node);
  }

  return { draw };
}
