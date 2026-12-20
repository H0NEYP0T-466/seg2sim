export type Point = { x: number; y: number };
export type Motion = { dx: number; dy: number; scale: number; twist: number };
type Grip = { point: Point; length: number; angle: number };
const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const constrain = (v: number, max: number) => Math.min(max, Math.max(-max, v));

// Coordinates are mirrored to match the webcam preview. Normalize the
// thumb-index gap by palm length so distance to the camera is unimportant.
export class Gestures {
  private previous?: Grip;
  private last = 0;
  read(hands: Point[][], aspect: number, now: number) {
    if (now - this.last > 250) this.previous = undefined;
    this.last = now;
    const prev = this.previous;
    const fingers = hands
      .map((hand) => {
        const pos = (i: number) => ({
          x: (1 - hand[i].x) * aspect,
          y: hand[i].y,
        });
        const a = pos(4),
          b = pos(8);
        const palm = Math.max(
          distance(pos(0), pos(9)),
          distance(pos(5), pos(17)),
          0.01,
        );
        if (distance(a, b) / palm > (prev ? 0.46 : 0.31)) return;
        return { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      })
      .filter((p): p is Point => !!p)
      .sort((a, b) => a.x - b.x);
    const [a, b] = fingers;
    if (!a) {
      this.previous = undefined;
      return { count: 0 };
    }
    const grip: Grip = b
      ? {
          point: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
          length: Math.max(0.08, distance(a, b)),
          angle: Math.atan2(b.y - a.y, b.x - a.x),
        }
      : { point: a, length: 0, angle: 0 };
    this.previous = grip;
    const count = fingers.length;
    if (
      !prev ||
      !!prev.length !== !!grip.length ||
      distance(grip.point, prev.point) > 0.25
    )
      return { count };
    // Smooth positions rather than velocities. A released pinch stops immediately.
    const mix = (x: number, y: number) => x * 0.6 + y * 0.4;
    grip.point = {
      x: mix(grip.point.x, prev.point.x),
      y: mix(grip.point.y, prev.point.y),
    };
    grip.length = mix(grip.length, prev.length);
    if (Math.abs(grip.angle - prev.angle) > 1) return { count };
    grip.angle = mix(grip.angle, prev.angle);
    const motion: Motion = {
      dx: ((grip.point.x - prev.point.x) / aspect) * 1.6,
      dy: (grip.point.y - prev.point.y) * 1.6,
      scale: b
        ? Math.exp(constrain(Math.log(grip.length / prev.length), 0.18))
        : 1,
      twist: grip.angle - prev.angle,
    };
    return { count, motion };
  }
}
