/**
 * Ambient sound, generated in the browser with the Web Audio API: no downloads, no third-party
 * streams, works offline. Client-only.
 */
export type Ambient = "rain" | "brown" | "pink";
export const AMBIENT_LABEL: Record<Ambient, string> = { rain: "Rain", brown: "Brown noise", pink: "Soft noise" };

function noiseBuffer(ctx: AudioContext, kind: "brown" | "pink", seconds = 6) {
  const len = ctx.sampleRate * seconds;
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let ch = 0; ch < 2; ch++) {
    const d = buf.getChannelData(ch);
    let last = 0;
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0;
    for (let i = 0; i < len; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === "brown") {
        last = (last + 0.02 * w) / 1.02;
        d[i] = last * 3.5;
      } else {
        // Paul Kellet's pink-noise filter
        b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852;
        b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898;
        d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11;
        b6 = w * 0.115926;
      }
    }
    // Fade the loop seam.
    const fade = Math.floor(ctx.sampleRate * 0.05);
    for (let i = 0; i < fade; i++) {
      d[i] *= i / fade;
      d[len - 1 - i] *= i / fade;
    }
  }
  return buf;
}

export class AmbientPlayer {
  private ctx: AudioContext | null = null;
  private out: GainNode | null = null;
  private nodes: AudioNode[] = [];
  private timer: ReturnType<typeof setTimeout> | null = null;

  private ensure() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.out = this.ctx.createGain();
      this.out.connect(this.ctx.destination);
    }
    void this.ctx.resume();
    return this.ctx;
  }

  setVolume(v: number) {
    if (this.out && this.ctx) this.out.gain.setTargetAtTime(v, this.ctx.currentTime, 0.1);
  }

  play(kind: Ambient, volume: number) {
    this.stop();
    const ctx = this.ensure();
    this.out!.gain.value = 0;
    this.setVolume(volume);
    const src = ctx.createBufferSource();
    src.buffer = noiseBuffer(ctx, kind === "brown" ? "brown" : "pink");
    src.loop = true;
    if (kind === "rain") {
      // Steady rain: pink noise, band-limited, with a slow swell; plus occasional nearby drops.
      const hp = ctx.createBiquadFilter();
      hp.type = "highpass";
      hp.frequency.value = 500;
      const lp = ctx.createBiquadFilter();
      lp.type = "lowpass";
      lp.frequency.value = 7000;
      const swell = ctx.createGain();
      swell.gain.value = 0.8;
      const lfo = ctx.createOscillator();
      lfo.frequency.value = 0.07;
      const lfoGain = ctx.createGain();
      lfoGain.gain.value = 0.15;
      lfo.connect(lfoGain).connect(swell.gain);
      src.connect(hp).connect(lp).connect(swell).connect(this.out!);
      lfo.start();
      this.nodes.push(src, hp, lp, swell, lfo, lfoGain);
      this.drops();
    } else {
      const g = ctx.createGain();
      g.gain.value = kind === "brown" ? 0.9 : 0.6;
      src.connect(g).connect(this.out!);
      this.nodes.push(src, g);
    }
    src.start();
  }

  private drops() {
    const ctx = this.ctx!;
    const drop = () => {
      const n = ctx.createBufferSource();
      const len = Math.floor(ctx.sampleRate * 0.03);
      const b = ctx.createBuffer(1, len, ctx.sampleRate);
      const d = b.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.exp(-i / (len / 6));
      n.buffer = b;
      const bp = ctx.createBiquadFilter();
      bp.type = "bandpass";
      bp.frequency.value = 1500 + Math.random() * 3000;
      bp.Q.value = 4;
      const g = ctx.createGain();
      g.gain.value = 0.05 + Math.random() * 0.12;
      const pan = ctx.createStereoPanner();
      pan.pan.value = Math.random() * 2 - 1;
      n.connect(bp).connect(g).connect(pan).connect(this.out!);
      n.start();
      this.timer = setTimeout(drop, 40 + Math.random() * 260);
    };
    drop();
  }

  /** A soft two-note chime when a phase ends. */
  chime() {
    const ctx = this.ensure();
    [659.25, 880].forEach((f, i) => {
      const o = ctx.createOscillator();
      o.type = "sine";
      o.frequency.value = f;
      const g = ctx.createGain();
      const t = ctx.currentTime + i * 0.35;
      g.gain.setValueAtTime(0, t);
      g.gain.linearRampToValueAtTime(0.18, t + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + 1.4);
      o.connect(g).connect(ctx.destination);
      o.start(t);
      o.stop(t + 1.5);
    });
  }

  stop() {
    if (this.timer) clearTimeout(this.timer);
    this.timer = null;
    for (const n of this.nodes) {
      try {
        if (n instanceof AudioScheduledSourceNode) n.stop();
        n.disconnect();
      } catch {}
    }
    this.nodes = [];
  }

  close() {
    this.stop();
    void this.ctx?.close();
    this.ctx = null;
  }
}
