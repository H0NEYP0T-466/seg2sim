import M from "matter-js";
import {
  World,
  parts,
  center,
  type Actor,
  type Manifest,
  type Mode,
} from "./world";
import { paint, trace, drawActor } from "./canvas";
import type { Images } from "./Play";

function surface(width: number, height: number) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas.getContext("2d", { willReadFrequently: true })!;
}
function pixels(c: CanvasRenderingContext2D) {
  return c.getImageData(0, 0, c.canvas.width, c.canvas.height).data;
}
export function iou(a: Uint8ClampedArray, b: Uint8ClampedArray) {
  let both = 0,
    either = 0;
  for (let i = 0; i < a.length; i += 4) {
    if (a[i] >= 128 || b[i] >= 128) either++;
    if (a[i] >= 128 && b[i] >= 128) both++;
  }
  if (!either) throw Error("Empty reference mask");
  return both / either;
}
function accuracy(w: World, images: Images, ref?: HTMLImageElement) {
  const a = w.actors[0],
    { width, height } = w.scene;
  if (!ref) return { mask_iou: null, shape_iou: null };
  const c = surface(width, height);
  c.drawImage(ref, 0, 0);
  const truth = pixels(c);
  if (!truth.some((v, i) => i % 4 === 0 && v >= 128))
    throw Error("Empty reference");
  c.drawImage(images.get(a.item.mask_url)!, 0, 0);
  const mask_iou = iou(truth, pixels(c));
  c.fillRect(0, 0, width, height);
  c.fillStyle = "#fff";
  trace(c, a, true);
  return { mask_iou, shape_iou: a.fallback ? null : iou(truth, pixels(c)) };
}
function gap(a: Actor, w: World, images: Images) {
  const { width, height } = w.scene;
  const pad = Math.min(512, Math.ceil(Math.hypot(...a.item.crop.slice(2))));
  const c = surface(width, 2 * pad);
  c.translate(0, pad - height);
  drawActor(c, a, images.get(a.item.sprite_url)!);
  const data = pixels(c);
  for (let i = data.length - 1; i >= 0; i -= 4)
    if (data[i] >= 128) return pad - 1 - Math.floor(i / (4 * width));
  return null;
}
const frame = () =>
  new Promise<number>((resolve) => requestAnimationFrame(resolve));
export const modes: Mode[] = ["box", "hull", "contour"];
export async function run(
  scene: Manifest,
  images: Images,
  refs: Images,
  canvas: HTMLCanvasElement,
  signal: AbortSignal,
  progress: (s: string) => void,
  snapshot: (key: string, url: string) => void,
  repeats: number,
) {
  const rows = [];
  const ctx = canvas.getContext("2d")!;
  const { width, height } = scene;
  const base = {
    scene: scene.id,
    epsilon_ratio: scene.epsilon_ratio,
    width,
    height,
    browser: navigator.userAgent,
    cores: navigator.hardwareConcurrency,
  };
  // One floor trial renders one body. A stress trial tiles 16 independent starting poses.
  for (const item of scene.objects)
    for (const mode of modes) {
      const one = { ...scene, objects: [item] };
      const sample = new World(one, mode);
      const a = sample.actors[0],
        pieces = parts(a.body);
      const info = {
        ...base,
        object: item.label,
        id: item.id,
        mode,
        vertices: pieces.reduce((n, p) => n + p.vertices.length, 0),
        parts: pieces.length,
        fallback: a.fallback,
        ...accuracy(sample, images, refs.get(item.id)),
      };
      sample.dispose();
      if (a.fallback) {
        rows.push({
          ...info,
          scenario: "excluded",
          trial: 0,
          bodies: 1,
          gap_px: null,
          mean_fps: null,
          mean_step_ms: null,
        });
        continue;
      }
      for (const scenario of ["drop", "throw", "stress"]) {
        const stress = scenario === "stress";
        const n = stress ? 4 : 1;
        const setup = {
          ...one,
          width: n * width,
          height: n * height,
          objects: Array(n * n).fill(item),
        };
        const create = () => {
          const w = new World(setup, mode, [], false);
          w.paused = false;
          w.actors.forEach((actor, i) => {
            const { body, item } = actor;
            const [x, y, cw, ch] = item.crop;
            const delta = {
              x: width * ((i % n) + 0.5) - x - cw / 2,
              y:
                height * Math.floor(i / n) +
                Math.min(height * 0.1, height - ch) -
                y,
            };
            M.Body.translate(body, delta);
            if (scenario === "throw") {
              const c = center(actor);
              M.Body.applyForce(
                body,
                { x: c.x, y: c.y - ch * 0.35 },
                { x: 0.025, y: 0 },
              );
            }
          });
          return w;
        };
        const warm = create();
        for (let i = 0; i < 40; i++) warm.step();
        warm.dispose();
        for (let trial = 1; trial <= repeats; trial++) {
          signal.throwIfAborted();
          progress(
            [item.label, mode, scenario, trial + " / " + repeats].join(" · "),
          );
          const w = create();
          let hit = false,
            first = false,
            gap_px: number | null = null;
          M.Events.on(w.engine, "collisionStart", (e) => {
            if (
              !hit &&
              e.pairs.some((p) => p.bodyA === w.floor || p.bodyB === w.floor)
            )
              first = hit = true;
          });
          const draw = () => {
            ctx.save();
            ctx.scale(1 / n, 1 / n);
            if (stress) {
              ctx.clearRect(0, 0, width * n, height * n);
              w.actors.forEach((actor) =>
                drawActor(ctx, actor, images.get(item.sprite_url)!),
              );
            } else paint(ctx, w, images, true);
            ctx.restore();
          };
          let start = await frame(),
            total = 0,
            ms = 0,
            frames = 0,
            steps = 0;
          for (
            let step = 0;
            step < Math.max(100, Math.ceil(height / 18) + 90);
            step += 5
          ) {
            signal.throwIfAborted();
            for (let i = 0; i < 5; i++) {
              const t = performance.now();
              w.step();
              ms += performance.now() - t;
              steps++;
              if (first && !stress) {
                first = false;
                gap_px = gap(w.actors[0], w, images);
                if (trial === 1) {
                  draw();
                  snapshot(
                    item.label + "-" + mode + "-" + scenario,
                    canvas.toDataURL(),
                  );
                }
                // Drop the interval containing pixel readback and PNG encoding.
                start = NaN;
              }
            }
            draw();
            const end = await frame();
            if (Number.isFinite(start)) {
              total += end - start;
              frames++;
            }
            start = end;
          }
          rows.push({
            ...info,
            scenario,
            trial,
            bodies: n * n,
            gap_px,
            mean_fps: (1000 * frames) / total,
            mean_step_ms: ms / steps,
          });
          w.dispose();
        }
      }
    }
  return rows;
}
export type Rows = Awaited<ReturnType<typeof run>>;
export function csv(rows: Rows) {
  const keys = Object.keys(rows[0]) as (keyof Rows[number])[];
  const escape = (v: unknown) =>
    '"' +
    String(v ?? "")
      .replace(/^[=+@-]/, (m) => (typeof v === "string" ? "'" + m : m))
      .replaceAll('"', '""') +
    '"';
  return [
    keys.join(","),
    ...rows.map((r) => keys.map((k) => escape(r[k])).join(",")),
  ].join("\n");
}
