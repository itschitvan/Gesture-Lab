// Damped modes with a contact-dependent harmonic spectrum.
export class Harp {
  voices = [];
  constructor(ctx = new AudioContext({ latencyHint: "interactive" })) {
    this.ctx = ctx;
    this.bus = ctx.createGain();
    const compressor = ctx.createDynamicsCompressor();
    compressor.threshold.value = -17;
    compressor.ratio.value = 10;
    compressor.attack.value = 0.002;
    const limit = ctx.createWaveShaper();
    limit.curve = Float32Array.from(
      { length: 4097 },
      (_, i) => 0.94 * Math.tanh(i / 2048 - 1),
    );
    this.master = ctx.createGain();
    this.bus
      .connect(compressor)
      .connect(limit)
      .connect(this.master)
      .connect(ctx.destination);
    const room = ctx.createConvolver(),
      wet = ctx.createGain();
    const impulse = ctx.createBuffer(2, ctx.sampleRate * 1.25, ctx.sampleRate);
    for (let c = 0; c < 2; c++) {
      const data = impulse.getChannelData(c);
      for (let i = 0; i < data.length; i++)
        data[i] = (Math.random() * 2 - 1) * Math.exp((-6 * i) / data.length);
    }
    room.buffer = impulse;
    wet.gain.value = 0.15;
    this.bus.connect(room).connect(wet).connect(compressor);
  }
  volume(v) {
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.008);
  }
  stop(voice) {
    const t = this.ctx.currentTime;
    voice.g.gain.setTargetAtTime(0, t, 0.006);
    for (const osc of voice.osc) osc.stop(t + 0.035);
  }
  silence() {
    for (const voice of this.voices) this.stop(voice);
    this.voices = [];
  }
  pluck(s, u, power, delay, tone) {
    const ac = this.ctx,
      t = ac.currentTime + delay / 1000;
    if (this.voices.length >= 20) this.stop(this.voices.shift());
    const g = ac.createGain(),
      pan = ac.createStereoPanner();
    pan.pan.value = (s.a.x + u * (s.b.x - s.a.x) - 0.5) * 1.15;
    g.connect(pan).connect(this.bus);
    const voice = { g, osc: [] };
    this.voices.push(voice);
    const [life, rolloff, stretch] = {
      Harp: [3.9, 1.35, 0.00008],
      Glass: [5, 1.05, 0.001],
      Nylon: [2.2, 1.75, 0.00003],
    }[tone];
    for (let n = 1; n <= 8; n++) {
      const osc = ac.createOscillator(),
        env = ac.createGain();
      osc.frequency.value = s.f * n * (1 + stretch * (n * n - 1));
      const amp =
        0.235 *
        power *
        (n === 1
          ? 1
          : ((0.15 + 0.85 * Math.abs(Math.sin(n * Math.PI * u))) *
              (0.5 + 0.5 * power)) /
            n ** rolloff);
      const end = t + life / (1 + 0.48 * (n - 1));
      env.gain.setValueAtTime(0, t);
      env.gain.linearRampToValueAtTime(amp, t + 0.003);
      env.gain.exponentialRampToValueAtTime(0.00001, end);
      osc.connect(env).connect(g);
      osc.start(t);
      osc.stop(end + 0.01);
      voice.osc.push(osc);
      if (n === 1)
        osc.onended = () => {
          g.disconnect();
          pan.disconnect();
          this.voices = this.voices.filter((v) => v !== voice);
        };
    }
  }
}
