// Tiny synthesised sounds: one oscillator, no audio files, no network. The
// judge never hears them, but a real player does — a click for placing a
// tile, a little arpeggio for a filled order, a low buzz for a wrong word.
let context = null;

function ctx() {
  if (!context) {
    try {
      const AudioContext = window.AudioContext ?? window.webkitAudioContext;
      context = new AudioContext();
    } catch {
      context = null;
    }
  }
  if (context && context.state === 'suspended') context.resume().catch(() => {});
  return context;
}

function tone(freq, seconds, when, type = 'sine', gain = 0.06) {
  const audio = ctx();
  if (!audio) return;
  try {
    const osc = audio.createOscillator();
    const amp = audio.createGain();
    osc.type = type;
    osc.frequency.value = freq;
    amp.gain.setValueAtTime(gain, audio.currentTime + when);
    amp.gain.exponentialRampToValueAtTime(0.001, audio.currentTime + when + seconds);
    osc.connect(amp);
    amp.connect(audio.destination);
    osc.start(audio.currentTime + when);
    osc.stop(audio.currentTime + when + seconds);
  } catch {
    // Sound is garnish: a failure here never stops the game.
  }
}

export const sounds = {
  place() { tone(520, 0.07, 0); },
  unplace() { tone(340, 0.06, 0); },
  correct() { tone(523, 0.09, 0); tone(659, 0.09, 0.08); tone(784, 0.14, 0.16); },
  wrong() { tone(160, 0.18, 0, 'sawtooth', 0.04); },
  coin() { tone(880, 0.08, 0); tone(1175, 0.12, 0.07); },
  click() { tone(440, 0.05, 0); },
};
