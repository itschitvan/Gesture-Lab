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
  intent = new Map();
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
    this.intent.clear();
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
  // Only a continuous open -> pinch -> travel -> release can create.
  // The playing and deletion paths do not arm a draft.
  draw(hands, t) {
    const [one, two] = hands;
    const overlap =
      two &&
      (distance(one.center, two.center) < 0.72 * Math.max(one.size, two.size) ||
        distance(one.p[8], two.p[8]) < 0.22 * Math.min(one.size, two.size));
    const valid = new Map();
    for (const h of hands) {
      const inView = [4, 8].every((k) => {
        const { x, y } = h.p[k];
        return x >= 0 && y >= 0 && x <= this.w && y <= this.h;
      });
      // Handedness confidence is only an ownership check.
      if (
        !overlap &&
        inView &&
        Number.isFinite(h.depthGap) &&
        !h.switched &&
        h.side &&
        h.score >= 0.7 &&
        h.size > 16 &&
        Number.isFinite(h.rawRatio)
      )
        valid.set(h.id, h);
    }
    for (const [id, state] of this.intent) {
      const h = valid.get(id);
      if (
        !h ||
        h.gap ||
        h.side !== state.side ||
        t <= state.time ||
        t - state.time > 190
      ) {
        this.intent.delete(id);
        this.drafts.delete(id);
      }
    }
    if (this.pair && this.pair.some((id) => !this.drafts.has(id)))
      this.endPair();
    const releases = new Set();
    for (const h of valid.values()) {
      const { id, rawRatio: r, ratio, side } = h;
      const p = h.points[8];
      const state = this.intent.get(id);
      const open = r >= 0.4 && ratio >= 0.37;
      if (!state) {
        if (open) this.intent.set(id, { side, time: t, open: t });
        continue;
      }
      state.time = t;
      const d = this.drafts.get(id);
      if (!d) {
        if (open) {
          state.open = t;
          state.start = null;
          continue;
        }
        if (r > 0.22 || ratio > 0.25 || h.depthGap > 0.45) {
          state.start = null;
          continue;
        }
        if (!state.start) {
          if (t - state.open <= 400) state.start = { p, t, thumb: h.points[4] };
          continue;
        }
        // Permit a tight pinch on consecutive 60 Hz observations.
        if (t - state.start.t < (r < 0.15 ? 14 : 22)) continue;
        this.drafts.set(id, { a: state.start.p, b: p, t, thumb: h.points[4] });
        continue;
      }
      if (open) {
        state.release ??= t;
        if (t - state.release >= 14) releases.add(id);
      } else {
        state.release = null;
        if (r <= 0.31 && ratio <= 0.32 && h.depthGap <= 0.5) {
          d.b = p;
          d.t = t;
          d.thumb = h.points[4];
        }
      }
      if (t - d.t > 380) {
        this.drafts.delete(id);
        this.intent.delete(id);
      }
    }
    if (this.pair && this.pair.some((id) => !this.drafts.has(id)))
      this.endPair();
    if (!this.pair && this.drafts.size === 2 && !releases.size) {
      this.pair = [...this.drafts.keys()];
      const [a, b] = this.pair.map((id) => this.drafts.get(id));
      this.startSpan = distance(a.a, b.a);
    }
    if (this.pair) {
      if (this.pair.some((id) => releases.has(id))) {
        const line = this.previews()[0];
        // Initial separation alone is not evidence of stretching.
        if (
          distance(line.a, line.b) - this.startSpan >=
          Math.max(10, 0.18 * Math.min(one.size, two.size))
        )
          this.finish(line);
        this.endPair();
        for (const h of hands) h.rest = t + 110;
      }
      return;
    }
    for (const id of releases) {
      const d = this.drafts.get(id);
      if (!d) continue;
      const h = valid.get(id);
      // Require thumb travel in the same direction as the index.
      const thumb = this.intent.get(id).start.thumb;
      const travel = sub(d.b, d.a);
      if (
        distance(d.a, d.b) >= 0.32 * h.size &&
        dot(travel, sub(d.thumb, thumb)) >= 0.35 * dot(travel, travel)
      )
        this.finish(d);
      this.drafts.delete(id);
      this.intent.set(id, { side: h.side, time: t, open: t });
      h.rest = t + 110;
    }
  }
  endPair() {
    for (const id of this.pair) {
      this.drafts.delete(id);
      this.intent.delete(id);
    }
    this.pair = null;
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
          this.drafts.has(h.id) ||
          this.intent.get(h.id)?.start ||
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
