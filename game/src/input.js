// Keyboard and mouse: letters place tiles, Enter submits, Backspace takes a
// letter back, H hints, S swaps, Escape goes back to the title. Clicks are
// wired by the renderer; this file only owns the keys.
export function createInput(api, getGame) {
  function onKey(event) {
    const game = getGame();
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const key = event.key;
    if (game.screen === 'orders') {
      if (/^[a-zA-Z]$/.test(key)) {
        if (api.placeLetter(key.toUpperCase())) event.preventDefault();
      } else if (key === 'Enter') {
        api.submitOrder();
        event.preventDefault();
      } else if (key === 'Backspace') {
        // Take back the last filled slot.
        for (let i = game.slots.length - 1; i >= 0; i -= 1) {
          if (game.slots[i] !== null) {
            api.unplaceSlot(i);
            break;
          }
        }
        event.preventDefault();
      } else if (key === 'h' || key === 'H') {
        api.hint();
      } else if (key === 's' || key === 'S') {
        api.swapRack();
      } else if (key === 'Escape') {
        api.toTitle();
      }
    } else if (game.screen === 'free') {
      if (/^[a-zA-Z]$/.test(key)) {
        if (api.freePlaceLetter(key.toUpperCase())) event.preventDefault();
      } else if (key === 'Enter') {
        api.freeSubmit();
        event.preventDefault();
      } else if (key === 'Backspace') {
        api.freeBackspace();
        event.preventDefault();
      } else if (key === 'Escape') {
        api.toTitle();
      }
    } else if (key === 'Enter' && game.screen === 'title') {
      api.startOrders();
    }
  }

  document.addEventListener('keydown', onKey);
  return { detach() { document.removeEventListener('keydown', onKey); } };
}
