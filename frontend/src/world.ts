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
  constructor(
    public scene: Manifest,
    public mode: Mode,
    settings: Settings[] = [],
  ) {
    const { width: w, height: h } = scene;
    this.actors = scene.objects.map((o, i) => make(o, mode, settings[i]));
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
  drag?: M.Constraint;
  grab(point: M.Vector) {
    this.release();
    const b = M.Query.point(
      this.actors.map((a) => a.body),
      point,
    )[0];
    if (!b) return false;
    M.Sleeping.set(b, false);
    this.drag = M.Constraint.create({
      pointA: point,
      bodyB: b,
      pointB: V.sub(point, b.position),
      length: 0,
      stiffness: 0.18,
      damping: 0.18,
    });
    Composite.add(this.engine.world, this.drag);
    this.paused = false;
    return true;
  }
  move(point: M.Vector) {
    if (this.drag) this.drag.pointA = point;
  }
  release() {
    if (this.drag) Composite.remove(this.engine.world, this.drag);
    this.drag = undefined;
  }
  reverse() {
    this.engine.gravity.y *= -1;
    this.actors.forEach((a) => M.Sleeping.set(a.body, false));
  }
  reset(mode = this.mode, settings?: Settings[]) {
    this.release();
    this.dispose();
    Object.assign(this, new World(this.scene, mode, settings));
  }
  step() {
    if (!this.paused) Engine.update(this.engine, dt);
  }
  dispose() {
    this.release();
    Composite.clear(this.engine.world, false, true);
    Engine.clear(this.engine);
  }
}
