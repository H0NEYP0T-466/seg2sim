import M from "matter-js";
import decomp from "poly-decomp";
import type { components } from "./schema";
export type Manifest = components["schemas"]["Manifest"];
export type Item = Manifest["objects"][number];
export type Mode = "box" | "hull" | "contour";
export type Settings = { mass: number; friction: number; restitution: number };
export const defaults = { mass: 2, friction: 0.65, restitution: 0.24 };
export const dt = 1000 / 60;
const { Bodies, Body, Vector: V, Vertices, Composite, Engine } = M;
M.Common.setDecomp(decomp);
export function parts(b: M.Body) {
  return b.parts.length === 1 ? [b] : b.parts.slice(1);
}
export function make(item: Item, mode: Mode, settings = defaults) {
  const [x, y] = item.centroid;
  let fallback = mode === "contour" && !!item.warnings.length;
  const options = {
    friction: settings.friction,
    restitution: settings.restitution,
  };
  function polygon(shapes: Item["shapes"], key: Mode) {
    const vertices = shapes[key].map(([x, y]) => ({ x, y }));
    const offset = Vertices.centre(vertices);
    const body = Bodies.fromVertices(
      x + offset.x,
      y + offset.y,
      [vertices],
      { ...options },
      true,
      0,
      0,
      0,
    );
    if (
      !body ||
      parts(body).some(
        (p) => !Vertices.isConvex(p.vertices) || !(p.area > 0),
      ) ||
      Math.abs(body.area - Vertices.area(vertices, false)) > 0.01
    )
      throw Error("Invalid decomposition");
    return body;
  }
  function create(key: Mode) {
    const groups = [item.shapes, ...(item.extra_shapes ?? [])];
    const bodies = groups.map((group) => polygon(group, key));
    // Flatten convex children so compound contacts and hit tests preserve the gaps.
    const body =
      bodies.length === 1
        ? bodies[0]
        : Body.create({ ...options, parts: bodies.flatMap(parts) });
    const offset = V.sub(body.position, { x, y });
    Body.setMass(body, settings.mass);
    return { item, body, offset, fallback };
  }
  try {
    return create(mode);
  } catch (e) {
    if (mode !== "contour") throw e;
    fallback = true;
    return create("hull");
  }
}
export type Actor = ReturnType<typeof make>;
export function center({ body, offset }: Actor) {
  return V.sub(body.position, V.rotate(offset, body.angle));
}
export class World {
  engine = Engine.create({ enableSleeping: true });
  actors: Actor[];
  floor: M.Body;
  paused = true;
  private touched = new Set<M.Body>();
  private direction = 1;
  get gravityOn() {
    return this.engine.gravity.y !== 0;
  }
  isActive(index: number) {
    return this.touched.has(this.actors[index].body);
  }
  constructor(
    public scene: Manifest,
    public mode: Mode,
    settings: Settings[] = [],
    private interactive = true,
  ) {
    const { width: w, height: h } = scene;
    this.actors = scene.objects.map((o, i) => make(o, mode, settings[i]));
    if (interactive)
      this.actors.forEach(({ body }) => Body.setStatic(body, true));
    this.floor = Bodies.rectangle(w / 2, h + 50, w + 200, 100, {
      isStatic: true,
    });
    Composite.add(this.engine.world, [
      ...this.actors.map((a) => a.body),
      this.floor,
      Bodies.rectangle(w / 2, -50, w + 200, 100, { isStatic: true }),
      ...[-50, w + 50].map((x) =>
        Bodies.rectangle(x, h / 2, 100, h, { isStatic: true }),
      ),
    ]);
  }
  drag?: {
    bodyB: M.Body;
    actor: Actor;
    offset: M.Vector;
    velocity: M.Vector;
    time: number;
  };
  private pin(b: M.Body) {
    Body.setVelocity(b, { x: 0, y: 0 });
    Body.setAngularVelocity(b, 0);
    // Clear the solver's cached contact impulse before locking a moving body.
    M.Sleeping.set(b, true);
    Body.setStatic(b, true);
    M.Sleeping.set(b, false);
  }
  private wake(b: M.Body) {
    if (!this.gravityOn || this.drag?.bodyB === b) return;
    Body.setStatic(b, false);
    M.Sleeping.set(b, false);
  }
  releaseAll() {
    for (const { body } of this.actors) {
      this.touched.add(body);
      this.wake(body);
    }
    this.paused = false;
  }
  grab(point: M.Vector) {
    this.release(false);
    const a = [...this.actors]
      .reverse()
      .find((a) => M.Query.point([a.body], point).length);
    if (!a) return false;
    const b = a.body;
    this.pin(b);
    this.touched.add(b);
    this.drag = {
      bodyB: b,
      actor: a,
      offset: V.sub(point, b.position),
      velocity: { x: 0, y: 0 },
      time: performance.now(),
    };
    this.paused = false;
    return true;
  }
  // Use the silhouette, not Matter's swept bounds which include velocity.
  private contain(a: Actor) {
    const b = a.body,
      c = center(a);
    let left = Infinity,
      right = -Infinity,
      top = Infinity,
      bottom = -Infinity;
    for (const shape of [a.item.shapes, ...(a.item.extra_shapes ?? [])]) {
      for (const [u, v] of shape.hull) {
        const p = V.add(c, V.rotate({ x: u, y: v }, b.angle));
        left = Math.min(left, p.x);
        right = Math.max(right, p.x);
        top = Math.min(top, p.y);
        bottom = Math.max(bottom, p.y);
      }
    }
    const shift = (min: number, max: number, size: number) =>
      !b.isStatic && min >= -1 && max <= size + 1
        ? 0
        : max - min + 1 > size
          ? (size - 1 - max - min) / 2
          : Math.max(-min, Math.min(0, size - 1 - max));
    const x = shift(left, right, this.scene.width),
      y = shift(top, bottom, this.scene.height);
    if (!x && !y) return;
    Body.translate(b, { x, y });
    if (!b.isStatic)
      Body.setVelocity(b, {
        x: x * b.velocity.x < 0 ? 0 : b.velocity.x,
        y: y * b.velocity.y < 0 ? 0 : b.velocity.y,
      });
  }
  move(point: M.Vector) {
    const d = this.drag;
    if (!d) return;
    const previous = { ...d.bodyB.position },
      now = performance.now();
    Body.setPosition(d.bodyB, V.sub(point, d.offset));
    this.contain(d.actor);
    const delta = V.sub(d.bodyB.position, previous);
    const speedLimit = Math.min(this.scene.width, this.scene.height) * 0.022;
    d.velocity = V.mult(
      delta,
      Math.min(
        dt / Math.max(8, now - d.time),
        speedLimit / Math.max(0.001, V.magnitude(delta)),
      ),
    );
    d.time = now;
  }
  release(throwOnRelease = true) {
    const d = this.drag;
    this.drag = undefined;
    if (!d || !this.gravityOn) return;
    this.wake(d.bodyB);
    if (throwOnRelease && performance.now() - d.time < 65)
      Body.setVelocity(d.bodyB, d.velocity);
  }
  setGravity(on: boolean) {
    this.engine.gravity.y = on ? this.direction : 0;
    for (const b of this.touched) on ? this.wake(b) : this.pin(b);
  }
  reverse() {
    this.direction *= -1;
    if (this.gravityOn) this.setGravity(true);
  }
  reset(mode = this.mode, settings?: Settings[]) {
    const on = this.gravityOn;
    this.dispose();
    Object.assign(
      this,
      new World(this.scene, mode, settings, this.interactive),
    );
    this.setGravity(on);
  }
  step() {
    if (this.paused || !this.gravityOn) return;
    Engine.update(this.engine, dt);
    if (!this.interactive) return; // Lab trials measure uncorrected solver contacts.
    for (const a of this.actors)
      if (!a.body.isStatic && !a.body.isSleeping) this.contain(a);
  }
  dispose() {
    this.release(false);
    Composite.clear(this.engine.world, false, true);
    Engine.clear(this.engine);
  }
}
