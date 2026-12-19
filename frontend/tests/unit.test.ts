import { test, expect } from "vitest";
import M from "matter-js";
import data from "./scene.json";
import { World, center, parts, type Manifest } from "../src/world";
const scene = data as unknown as Manifest;
test("aligned mug, off-center impulse, gravity and rest", () => {
  const w = new World({ ...scene, objects: scene.objects.slice(0, 1) }, "hull");
  const a = w.actors[0],
    b = a.body;
  expect(center(a).x - a.item.pivot[0]).toBeCloseTo(234);
  expect(center(a).y - a.item.pivot[1]).toBeCloseTo(98);
  w.paused = false;
  M.Body.applyForce(
    b,
    { x: b.position.x + 60, y: b.position.y },
    { x: 0, y: 0.04 },
  );
  w.step();
  expect(b.angularVelocity).toBeGreaterThan(0);
  for (let i = 0; i < 400; i++) w.step();
  expect(b.bounds.max.y).toBeCloseTo(600, 0);
  expect(b.speed).toBeLessThan(0.01);
});
import { fit } from "../src/canvas";
test("letterbox", () => {
  expect(fit(1000, 800, 960, 600).invert(500, 400)).toEqual({ x: 480, y: 300 });
});
test("collision, pause, gravity and reset", () => {
  const w = new World(
    { ...scene, objects: scene.objects.slice(0, 2) },
    "contour",
  );
  let hit = false;
  M.Events.on(w.engine, "collisionStart", (e) => {
    if (e.pairs.some((p) => !p.bodyA.isStatic && !p.bodyB.isStatic)) hit = true;
  });
  w.step();
  expect(w.engine.timing.timestamp).toBe(0);
  w.paused = false;
  for (let i = 0; i < 160; i++) w.step();
  expect(hit).toBe(true);
  w.reverse();
  for (let i = 0; i < 65; i++) w.step();
  expect(w.actors.every((a) => a.body.position.y < 300)).toBe(true);
  w.reset("box");
  expect(w.grab({ x: 275, y: 180 })).toBe(true);
  w.move({ x: 310, y: 110 });
  w.step();
  w.release();
  expect(w.actors[0].body.angularVelocity).not.toBe(0);
  w.reset("contour");
  expect(w.paused).toBe(true);
  expect(w.engine.gravity.y).toBe(1);
  expect(w.actors[0].body.speed).toBe(0);
  expect(w.drag).toBeUndefined();
});
test("actual compound vertices stay aligned during rotation", () => {
  const a = new World(scene, "contour").actors[0];
  expect(parts(a.body).length).toBeGreaterThan(1);
  for (const t of [0, Math.PI / 2, 0.71]) {
    M.Body.setAngle(a.body, t);
    for (const [x, y] of a.item.shapes.contour) {
      const target = M.Vector.add(center(a), M.Vector.rotate({ x, y }, t));
      expect(
        parts(a.body).some((p) =>
          p.vertices.some(
            (v) => M.Vector.magnitude(M.Vector.sub(v, target)) < 0.001,
          ),
        ),
      ).toBe(true);
    }
  }
});
import { iou } from "../src/trials";
test("IoU thresholds the red channel and counts union once", () => {
  expect(
    iou(
      new Uint8ClampedArray([255, 0, 0, 255, 255]),
      new Uint8ClampedArray([255, 0, 0, 255, 0]),
    ),
  ).toBe(0.5);
});
test("long pauses do not change velocity on reversal", () => {
  const w = new World(scene, "box");
  w.paused = false;
  w.step();
  const b = w.actors[0].body;
  const velocity = { ...b.velocity };
  w.paused = true;
  for (let i = 0; i < 120; i++) w.step();
  w.reverse();
  expect(b.velocity).toEqual(velocity);
});

test.each(["box", "hull", "contour"] as const)(
  "two islands form one aligned %s body",
  (mode) => {
    const island = (x: number, size: number) => {
      const p: [number, number][] = [
        [x, 0],
        [x + size, 0],
        [x + size, size],
        [x, size],
      ];
      return { box: p, hull: p, contour: p };
    };
    const obj = {
      ...scene.objects[0],
      shapes: island(-60, 20),
      extra_shapes: [island(12, 40)],
    };
    const w = new World({ ...scene, objects: [obj] }, mode);
    const actor = w.actors[0],
      b = actor.body;
    expect(parts(b)).toHaveLength(2);
    const [x, y] = obj.centroid;
    expect(w.grab({ x: x - 50, y: y + 10 })).toBe(true);
    w.release();
    expect(w.grab({ x, y: y + 10 })).toBe(false);
    expect(w.grab({ x: x + 30, y: y + 10 })).toBe(true);
    w.release();
    for (const t of [0, 0.81, Math.PI / 2]) {
      M.Body.setAngle(b, t);
      for (const shape of [obj.shapes, ...obj.extra_shapes]) {
        for (const [u, v] of shape[mode]) {
          const expected = M.Vector.add(
            center(actor),
            M.Vector.rotate({ x: u, y: v }, t),
          );
          expect(
            parts(b)
              .flatMap((p) => p.vertices)
              .some(
                (pt) => M.Vector.magnitude(M.Vector.sub(pt, expected)) < 0.0001,
              ),
          ).toBe(true);
        }
      }
    }
    w.dispose();
  },
);
