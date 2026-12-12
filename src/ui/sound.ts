// Short, locally synthesized wood taps and chimes. Audio starts on a gesture.
let audio: AudioContext | undefined;
export function unlock() {
  if (typeof AudioContext === 'undefined') return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume().catch(() => undefined);
  } catch {
    return;
  }
}
export function playSound(effect: 'card' | 'score' | 'win') {
  if (audio?.state !== 'running') return;
  const ctx = audio;
  const notes =
    effect === 'win'
      ? [392, 494, 587, 784]
      : effect === 'score'
        ? [587, 784]
        : [260];
  notes.forEach((freq, i) => {
    const start = ctx.currentTime + i * 0.085;
    const osc = ctx.createOscillator(),
      gain = ctx.createGain();
    const card = effect === 'card';
    osc.type = card ? 'triangle' : 'sine';
    osc.frequency.setValueAtTime(freq, start);
    if (card) osc.frequency.exponentialRampToValueAtTime(80, start + 0.06);
    gain.gain.setValueAtTime(0, start);
    gain.gain.linearRampToValueAtTime(card ? 0.14 : 0.05, start + 0.004);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + (card ? 0.07 : 0.4));
    osc.connect(gain).connect(ctx.destination);
    osc.start(start);
    osc.stop(start + 0.42);
  });
}
