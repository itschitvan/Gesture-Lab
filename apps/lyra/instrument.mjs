import { distance, mix } from "./tracking.mjs";
export const tips = [4, 8, 12, 16, 20];
const clamp = (x) => Math.max(0, Math.min(1, x));
const dot = (a, b) => a.x * b.x + a.y * b.y;
const sub = (p, q) => ({ x: p.x - q.x, y: p.y - q.y });
const notes = ["C", "D", "E", "G", "A"];
export function pitch(length) {
  const degree = Math.round(14 * clamp(Math.log2(0.85 / length) / 3.6));
  const octave = 3 + Math.floor(degree / 5),
    index = degree % 5;
  return {
    name: notes[index] + octave,
    f: 130.8128 * 2 ** (octave - 3 + [0, 2, 4, 7, 9][index] / 12),
  };
}
// Wait for the tip to clear the margin, retaining the true contact.
export function sweep(state, p, t, a, b, margin) {
  const axis = sub(b, a),
    len = distance(a, b);
  const d = dot(sub(p, a), { x: -axis.y, y: axis.x }) / len;
  let event;
  if (state.p && t - state.t <= 190 && t > state.t) {
    if (state.side && state.side * state.d >= 0 && state.side * d < 0) {
      const f = state.d / (state.d - d),
        contact = mix(state.p, p, f);
      const u = dot(sub(contact, a), axis) / (len * len);
      state.pending =
        u >= 0 && u <= 1
          ? {
              u,
              contact,
              v: (1000 * (d - state.d)) / (t - state.t),
              time: state.t + f * (t - state.t),
            }
          : null;
    }
    if (Math.abs(d) > margin) {
      if (
        state.side * d < 0 &&
        state.pending &&
        t - state.pending.time < 145 &&
        Math.abs(state.pending.v) > margin * 7
      )
        event = state.pending;
      state.pending = null;
    }
  } else {
    state.side = 0;
    state.pending = null;
  }
  if (Math.abs(d) > margin) state.side = Math.sign(d);
  Object.assign(state, { p, t, d });
  return event;
}
export class Instrument {
  strings = [];
  drafts = new Map();
  cursors = new Map();
  history = [];
  blocked = new Set();
  constructor(w, h, play) {
    this.w = w;
    this.h = h;
    this.play = play;
  }
  normal(p) {
    return { x: clamp(p.x / this.w), y: clamp(p.y / this.h) };
  }
  screen(p) {
    return { x: p.x * this.w, y: p.y * this.h };
  }
  resetMotion() {
    this.drafts.clear();
    this.cursors.clear();
    this.blocked.clear();
    this.pair = null;
  }
  save(next) {
    this.history.push(this.strings);
    if (this.history.length > 40) this.history.shift();
    this.strings = next;
  }
  edit(next) {
    this.save(next);
    this.resetMotion();
  }
  undo() {
    this.strings = this.history.pop() ?? this.strings;
    this.resetMotion();
  }
  nearest(p) {
    let near = 24,
      found;
    for (const s of this.strings) {
      const a = this.screen(s.a),
        b = this.screen(s.b),
        axis = sub(b, a);
      const u = clamp(dot(sub(p, a), axis) / dot(axis, axis));
      const d = distance(p, mix(a, b, u));
      if (d < near) {
        found = { s, u };
        near = d;
      }
    }
    return found;
  }
  remove(p) {
    const hit = this.nearest(p);
    if (hit) this.edit(this.strings.filter((s) => s !== hit.s));
    return !!hit;
  }
  line(a, b) {
    a = this.normal(a);
    b = this.normal(b);
    const length =
      distance(this.screen(a), this.screen(b)) / Math.hypot(this.w, this.h);
    return { a, b, ...pitch(length), length, waves: [], last: -Infinity };
  }
  finish(d) {
    const s = this.line(d.a, d.b);
    if (s.length < 0.038) return;
    this.save([...this.strings, s]);
    this.play(s, 0.5, 0.42);
  }
  move(id, p, t) {
    let cursor = this.cursors.get(id);
    if (!cursor) this.cursors.set(id, (cursor = new Map()));
    const short = Math.min(this.w, this.h);
    const events = [];
    for (const s of this.strings) {
      if (!cursor.has(s)) cursor.set(s, {});
      const hit = sweep(
        cursor.get(s),
        p,
        t,
        this.screen(s.a),
        this.screen(s.b),
        Math.max(3, short * 0.008),
      );
      if (hit && hit.time - s.last > 72) events.push({ ...hit, s });
    }
    events.sort((a, b) => a.time - b.time);
    for (const e of events) {
      e.s.last = e.time;
      this.play(
        e.s,
        e.u,
        Math.sign(e.v) * (0.14 + 0.86 * clamp(Math.abs(e.v) / (short * 1.8))),
        Math.min(32, e.time - events[0].time),
      );
    }
  }
  releasePair(hands, t) {
    for (const id of this.pair) {
      this.drafts.delete(id);
      const h = hands.find((h) => h.id === id);
      if (h?.closed) this.blocked.add(id);
      if (h) h.rest = t + 110;
    }
    this.pair = null;
  }
  draw(hands, t) {
    for (const [id, d] of this.drafts)
      if (t - d.t >= 300) this.drafts.delete(id);
    // A fresh pinch can re-engage a hand that stayed closed after a stretch.
    if (
      !this.pair &&
      hands.length === 2 &&
      hands.every((h) => h.closed) &&
      hands.some((h) => !this.blocked.has(h.id) && !this.drafts.has(h.id))
    ) {
      for (const h of hands)
        if (this.blocked.delete(h.id)) h.origin = h.points[8];
    }
    for (const h of hands) {
      if (!h.closed || this.blocked.has(h.id)) continue;
      const p = h.points[8];
      if (!this.drafts.has(h.id))
        this.drafts.set(h.id, { a: h.origin ?? p, b: p, t });
      const d = this.drafts.get(h.id);
      d.t = t;
      // Freeze both endpoints during release confirmation.
      if (
        !h.count &&
        (!this.pair || hands.every((other) => other.closed && !other.count))
      )
        d.b = p;
    }
    if (this.pair && !this.pair.every((id) => this.drafts.has(id)))
      this.releasePair(hands, t);
    if (
      !this.pair &&
      hands.length === 2 &&
      hands.every((h) => h.closed && this.drafts.has(h.id))
    )
      this.pair = hands.map((h) => h.id);
    if (this.pair && hands.some((h) => this.pair.includes(h.id) && !h.closed)) {
      this.finish(this.previews()[0]);
      this.releasePair(hands, t);
    }
    for (const h of hands) {
      const d = this.drafts.get(h.id);
      if (!this.pair && d && !h.closed) {
        this.finish(d);
        this.drafts.delete(h.id);
        h.rest = t + 110;
      }
    }
  }
  update(hands, t, erase = false, locked = false) {
    const active = new Set();
    for (const id of this.blocked)
      if (!hands.some((h) => h.id === id && h.closed)) this.blocked.delete(id);
    if (erase) {
      const trigger = hands.find((h) => h.closed && !this.blocked.has(h.id));
      if (trigger) this.remove(trigger.points[8]);
      for (const h of hands) if (h.closed) this.blocked.add(h.id);
      return;
    }
    if (!locked) this.draw(hands, t);
    for (const h of hands) {
      if (
        !locked &&
        (this.pair ||
          h.closed ||
          h.count ||
          this.blocked.has(h.id) ||
          t < h.rest)
      )
        continue;
      for (const k of tips) {
        const id = h.id + "-" + k;
        if (h.gap) this.cursors.delete(id);
        active.add(id);
        this.move(id, h.points[k], t);
      }
    }
    for (const id of this.cursors.keys())
      if (!active.has(id)) this.cursors.delete(id);
  }
  previews() {
    if (!this.pair) return [...this.drafts.values()];
    const [a, b] = this.pair.map((id) => this.drafts.get(id).b);
    return [{ a, b }];
  }
}
