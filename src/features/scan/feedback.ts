export function acknowledgeScan(ok: boolean) {
  navigator.vibrate?.(ok ? 30 : [20, 40, 20]);
  const Context =
    window.AudioContext ??
    (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (!Context) return;
  const audio = new Context();
  const oscillator = audio.createOscillator();
  const gain = audio.createGain();
  oscillator.frequency.value = ok ? 880 : 220;
  oscillator.type = "sine";
  gain.gain.value = 0.04;
  oscillator.connect(gain);
  gain.connect(audio.destination);
  oscillator.start();
  oscillator.stop(audio.currentTime + 0.08);
  oscillator.onended = () => void audio.close();
}
