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
  w.releaseAll();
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
  w.releaseAll();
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
  expect(w.actors[0].body.angularVelocity).toBe(0);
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
  w.releaseAll();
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

test("dragging locks the grab offset, contains the body and leaves untouched objects fixed", () => {
  const w = new World(scene, "contour");
  const [mug, book] = w.actors,
    initial = { ...book.body.position };
  const angle = mug.body.angle;
  expect(w.grab({ x: 275, y: 180 })).toBe(true);
  for (const point of [
    { x: -10000, y: -10000 },
    { x: 10000, y: 10000 },
    { x: 500, y: 150 },
  ]) {
    w.move(point);
    for (let i = 0; i < 15; i++) w.step();
    expect(mug.body.angle).toEqual(angle);
    for (const p of parts(mug.body))
      for (const v of p.vertices) {
        expect(v.x).toBeGreaterThanOrEqual(-0.001);
        expect(v.y).toBeGreaterThanOrEqual(-0.001);
        expect(v.x).toBeLessThanOrEqual(scene.width);
        expect(v.y).toBeLessThanOrEqual(scene.height);
      }
  }
  w.release(false);
  for (let i = 0; i < 200; i++) w.step();
  expect(book.body.position).toEqual(initial);
  expect(book.body.angle).toBe(0);
  expect(mug.body.position.y).toBeGreaterThan(200);
  w.reverse();
  for (let i = 0; i < 60; i++) w.step();
  expect(book.body.position).toEqual(initial);
  w.reset();
  expect(w.actors.every((a) => a.body.isStatic)).toBe(true);
});
test("gravity off arrests falling, and release leaves exactly the placed position", () => {
  const w = new World(scene, "box");
  w.grab({ x: 275, y: 180 });
  w.release();
  for (let i = 0; i < 9; i++) w.step();
  const b = w.actors[0].body;
  expect(b.velocity.y).toBeGreaterThan(0);
  w.setGravity(false);
  const position = { ...b.position };
  for (let i = 0; i < 50; i++) w.step();
  expect(b.position).toEqual(position);
  expect(w.grab(position)).toBe(true);
  w.move({ x: 610, y: 220 });
  w.release();
  for (let i = 0; i < 120; i++) w.step();
  expect(b.position).toEqual({ x: 610, y: 220 });
  expect(b.speed).toBe(0);
  w.setGravity(true);
  w.step();
  expect(b.position.y).toBeGreaterThan(220);
  expect(w.actors[1].body.isStatic).toBe(true);
});

import { Gestures } from "../src/gestures";
import { initialPose, transform } from "../src/models";

function hand(x: number, y: number, pinched = true) {
  const landmarks = Array.from({ length: 21 }, () => ({ x, y }));
  landmarks[0].y += 0.15;
  landmarks[4].x += pinched ? 0.01 : 0.12;
  return landmarks;
}
test("one pinch mirrors motion and releasing or losing tracking clears the baseline", () => {
  const g = new Gestures();
  expect(g.read([hand(0.6, 0.4, false)], 1, 0).count).toBe(0);
  expect(g.read([hand(0.6, 0.4)], 1, 50).motion).toBeUndefined();
  const { dx, dy } = g.read([hand(0.55, 0.35)], 1, 100).motion!;
  expect(dx).toBeGreaterThan(0);
  expect(dy).toBeLessThan(0);
  const p = initialPose(0, 1);
  const moved = transform(p, "Move", dx, dy);
  expect(moved.x).toBeGreaterThan(0);
  expect(moved.y).toBeLessThan(0);
  const rotated = transform(p, "Rotate", dx, dy);
  expect(rotated.yaw).toBeGreaterThan(p.yaw);
  expect(rotated.pitch).toBeLessThan(p.pitch);
  expect(transform(p, "Zoom", dx, dy).zoom).toBeGreaterThan(1);
  expect(transform(p, "Zoom", dx, -dy).zoom).toBeLessThan(1);
  expect(g.read([], 1, 150).count).toBe(0);
  expect(g.read([hand(0.5, 0.4)], 1, 200).motion).toBeUndefined();
  expect(g.read([hand(0.4, 0.4)], 1, 600).motion).toBeUndefined();
});
test("two pinches zoom and twist without jumps when the hand order changes", () => {
  const g = new Gestures();
  g.read([hand(0.4, 0.5)], 1, 0);
  expect(
    g.read([hand(0.4, 0.5), hand(0.6, 0.5)], 1, 50).motion,
  ).toBeUndefined();
  const m = g.read([hand(0.65, 0.45), hand(0.35, 0.55)], 1, 100).motion!;
  expect(m.scale).toBeGreaterThan(1);
  expect(m.twist).toBeGreaterThan(0);
  expect(m.dx).toBeCloseTo(0);
  const p = transform(initialPose(0, 1), "Move", m.dx, m.dy, m.scale, m.twist);
  expect(p.roll).toBeLessThan(0);
  expect(p.zoom).toBeGreaterThan(1);
  expect(
    g.read([hand(0.45, 0.5), hand(0.55, 0.5)], 1, 150).motion!.scale,
  ).toBeLessThan(1);
  expect(g.read([hand(0.45, 0.5)], 1, 200).motion).toBeUndefined();
});

function gapHand(x: number, ratio: number) {
  const points = hand(x, 0.45);
  points[4].x = x + 0.15 * ratio;
  points[3] = { ...points[4] };
  return points;
}
test("pinch sensitivity and pad contact handle tips that do not quite meet", () => {
  const close = gapHand(0.4, 0.38);
  expect(new Gestures().read([close], 1, 0).count).toBe(1);
  expect(new Gestures().read([close], 1, 0, 0).count).toBe(0);
  const angled = gapHand(0.4, 0.5);
  expect(new Gestures().read([angled], 1, 0).count).toBe(0);
  expect(new Gestures().read([angled], 1, 0, 90).count).toBe(1);
  angled[7].x += 0.045;
  expect(new Gestures().read([angled], 1, 0).count).toBe(1);
  expect(new Gestures().read([gapHand(0.4, 1)], 1, 0, 100).count).toBe(0);
});
test("a foreshortened palm can use wrist to side knuckle as a reference", () => {
  const tilted = gapHand(0.5, 0.38);
  tilted[9].y += 0.09;
  tilted[17].y += 0.095;
  tilted[5].y += 0.085;
  tilted[5].x += 0.015;
  tilted[17].x -= 0.015;
  tilted[0].x += 0.15;
  tilted[9].x += 0.15;
  expect(new Gestures().read([tilted], 1, 0).count).toBe(1);
});
test("brief tracking loss retains pinch tolerance but freezes motion and rebases on return", () => {
  const g = new Gestures();
  expect(g.read([gapHand(0.4, 0.35)], 1, 0).count).toBe(1);
  expect(g.read([], 1, 50).motion).toBeUndefined();
  const returned = g.read([gapHand(0.52, 0.52)], 1, 100);
  expect(returned.count).toBe(1);
  expect(returned.motion).toBeUndefined();
  expect(g.read([gapHand(0.55, 0.52)], 1, 150).motion?.dx).toBeLessThan(0);
  expect(g.read([gapHand(0.55, 0.8)], 1, 200).count).toBe(0);
  expect(g.read([gapHand(0.55, 0.52)], 1, 250).count).toBe(0);
  g.read([gapHand(0.55, 0.25)], 1, 300);
  expect(g.read([gapHand(0.55, 0.52)], 1, 700).count).toBe(0);
});
test("a held pinch never widens the start threshold on the other hand", () => {
  const g = new Gestures();
  const held = gapHand(0.25, 0.32),
    open = gapHand(0.75, 0.52);
  expect(g.read([held, open], 1, 0).active).toEqual([true, false]);
  expect(g.read([open, held], 1, 60).active).toEqual([false, true]);
  expect(g.read([open], 1, 120).count).toBe(0);
});
