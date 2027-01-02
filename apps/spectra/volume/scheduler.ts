export class Scheduler {
  resolution = 768;
  private mean = 0;
  private count = 0;
  private last = 0;
  interval = 25;
  due(now: number) {
    return now - this.last >= this.interval;
  }
  admit(now: number) {
    this.last = now;
  }
  measure(ms: number) {
    this.mean = this.mean ? 0.82 * this.mean + 0.18 * ms : ms;
    if (++this.count < 12) return;
    this.count = 0;
    if (this.mean > 58) this.resolution = Math.max(512, this.resolution - 128);
    if (this.mean < 32) this.resolution = Math.min(896, this.resolution + 128);
    this.interval = this.mean > 65 ? 48 : this.mean > 42 ? 37 : 25;
  }
}
