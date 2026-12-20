export type Point = { x: number; y: number };
export type Motion = { dx: number; dy: number; scale: number; twist: number };
type Grip = { point: Point; length: number; angle: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const constrain = (v: number, max: number) => Math.min(max, Math.max(-max, v));

export const defaultSensitivity = 50;

// A finger pad can touch before the model's predicted tips coincide.
// Consider the ends of both last finger segments, but limit the correction
// so a curled finger with a distant tip cannot trigger a grab.
function measure(hand: Point[], aspect: number) {
  const pos = (i: number) => ({ x: (1 - hand[i].x) * aspect, y: hand[i].y });
  const a = pos(4),
    b = pos(8);
  const palm = Math.max(
    distance(pos(0), pos(9)),
    distance(pos(5), pos(17)),
    distance(pos(0), pos(5)),
    distance(pos(0), pos(17)),
    0.01,
  );
  const pad = (tip: Point, base: Point) => ({
    x: tip.x * 0.65 + base.x * 0.35,
    y: tip.y * 0.65 + base.y * 0.35,
  });
  const thumb = pad(a, pos(3)),
    index = pad(b, pos(7));
  const tips = distance(a, b);
  const gap = Math.max(
    tips - 0.1 * palm,
    Math.min(
      tips,
      distance(thumb, b),
      distance(a, index),
      distance(thumb, index),
    ),
  );
  return {
    anchor: pos(9),
    point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    ratio: gap / palm,
  };
}

type Track = { anchor: Point; lastSeen: number; active: boolean; id: number };
export class Gestures {
  private previous?: Grip;
  private last = 0;
  private ids = "";
  private nextId = 0;
  private tracks: Track[] = [];
  read(
    hands: Point[][],
    aspect: number,
    now: number,
    sensitivity = defaultSensitivity,
  ) {
    // Remember each hand independently. Never continue motion through a lost
    // frame or transfer one hand's relaxed release threshold to another.
    const visible = hands.map((hand) => measure(hand, aspect));
    const available = this.tracks.filter((t) => now - t.lastSeen <= 300);
    const matches: (Track | undefined)[] = new Array(visible.length);
    const candidates = visible
      .flatMap(({ anchor }, i) =>
        available.map((track) => ({
          i,
          track,
          d: distance(track.anchor, anchor),
        })),
      )
      .sort((a, b) => a.d - b.d);
    for (const { i, track, d } of candidates) {
      if (d <= 0.26 && !matches[i] && !matches.includes(track))
        matches[i] = track;
    }
    const start = 0.24 + 0.0036 * sensitivity;
    const tracks = visible.map(({ anchor, ratio }, i) => {
      const prev = matches[i];
      const active = ratio <= start + (prev?.active ? 0.16 : 0);
      return { anchor, active, lastSeen: now, id: prev?.id ?? this.nextId++ };
    });
    this.tracks = [
      ...tracks,
      ...available.filter((t) => !matches.includes(t)),
    ].slice(0, 2);
    const active = tracks.map((t) => t.active);
    const fingers = visible
      .filter((_, i) => active[i])
      .map((h) => h.point)
      .sort((a, b) => a.x - b.x);
    const ids = tracks
      .filter((t) => t.active)
      .map((t) => t.id)
      .sort()
      .join(",");
    const prev =
      now - this.last <= 350 && ids === this.ids ? this.previous : undefined;
    this.last = now;
    this.ids = ids;
    const count = fingers.length;
    const [a, b] = fingers;
    if (!a) {
      this.previous = undefined;
      return { count, active };
    }
    const grip: Grip = b
      ? {
          point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          length: Math.max(0.08, distance(a, b)),
          angle: Math.atan2(b.y - a.y, b.x - a.x),
        }
      : { point: a, length: 0, angle: 0 };
    this.previous = grip;
    if (
      !prev ||
      !!prev.length !== !!grip.length ||
      distance(grip.point, prev.point) > 0.25
    )
      return { count, active };
    // Smooth positions rather than velocities. A released pinch stops immediately.
    const mix = (x: number, y: number) => x * 0.6 + y * 0.4;
    grip.point = {
      x: mix(grip.point.x, prev.point.x),
      y: mix(grip.point.y, prev.point.y),
    };
    grip.length = mix(grip.length, prev.length);
    if (Math.abs(grip.angle - prev.angle) > 1) return { count, active };
    grip.angle = mix(grip.angle, prev.angle);
    const motion: Motion = {
      dx: ((grip.point.x - prev.point.x) / aspect) * 1.6,
      dy: (grip.point.y - prev.point.y) * 1.6,
      scale: b
        ? Math.exp(constrain(Math.log(grip.length / prev.length), 0.18))
        : 1,
      twist: grip.angle - prev.angle,
    };
    return { count, active, motion };
  }
}
