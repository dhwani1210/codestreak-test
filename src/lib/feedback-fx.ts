const MUTE_KEY = "codestreak:muted";

export function isMuted(): boolean {
  try {
    return localStorage.getItem(MUTE_KEY) === "1";
  } catch {
    return false;
  }
}

export function setMuted(muted: boolean): void {
  try {
    localStorage.setItem(MUTE_KEY, muted ? "1" : "0");
  } catch {
    // storage unavailable: the choice just doesn't persist
  }
}

let ctx: AudioContext | null = null;

function audioContext(): AudioContext | null {
  try {
    if (ctx) return ctx;
    const Ctor =
      window.AudioContext ??
      (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Ctor) return null;
    // Created lazily, on the first call, which always follows a user gesture (Check).
    ctx = new Ctor();
    return ctx;
  } catch {
    return null;
  }
}

function tone(c: AudioContext, freq: number, start: number, length: number) {
  const osc = c.createOscillator();
  const gain = c.createGain();
  osc.type = "sine";
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, start);
  gain.gain.exponentialRampToValueAtTime(0.15, start + 0.01);
  gain.gain.exponentialRampToValueAtTime(0.0001, start + length);
  osc.connect(gain);
  gain.connect(c.destination);
  osc.start(start);
  osc.stop(start + length + 0.02);
}

/** A short tone and vibration for a saved answer. Never throws; silent when muted or unsupported. */
export function playFeedback(correct: boolean): void {
  try {
    if (isMuted()) return;
    navigator.vibrate?.(correct ? 30 : [40, 60, 40]);
    const c = audioContext();
    if (!c) return;
    if (c.state === "suspended") void c.resume().catch(() => {});
    const t = c.currentTime;
    if (correct) {
      tone(c, 660, t, 0.1);
      tone(c, 880, t + 0.09, 0.14);
    } else {
      tone(c, 220, t, 0.22);
    }
  } catch {
    // audio and vibration are best-effort
  }
}
