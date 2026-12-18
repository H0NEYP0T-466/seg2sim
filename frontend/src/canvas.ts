import { center, parts, type Actor, type World, dt } from "./world";
export function fit(width: number, height: number, w: number, h: number) {
  const scale = Math.min(width / w, height / h);
  const x = (width - w * scale) / 2,
    y = (height - h * scale) / 2;
  return {
    scale,
    x,
    y,
    invert: (px: number, py: number) => ({
      x: (px - x) / scale,
      y: (py - y) / scale,
    }),
  };
}
export function drawActor(
  ctx: CanvasRenderingContext2D,
  a: Actor,
  img: HTMLImageElement,
) {
  const c = center(a);
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(a.body.angle);
  ctx.drawImage(img, -a.item.pivot[0], -a.item.pivot[1]);
  ctx.restore();
}
export function trace(ctx: CanvasRenderingContext2D, a: Actor, fill = false) {
  for (const p of parts(a.body)) {
    ctx.beginPath();
    p.vertices.forEach((v) => ctx.lineTo(v.x, v.y));
    ctx.closePath();
    if (fill) ctx.fill();
    else ctx.stroke();
  }
}
export function paint(
  ctx: CanvasRenderingContext2D,
  w: World,
  images: Map<string, HTMLImageElement>,
  outlines: boolean,
) {
  ctx.drawImage(images.get(w.scene.background_url)!, 0, 0);
  for (const a of w.actors) drawActor(ctx, a, images.get(a.item.sprite_url)!);
  if (outlines) {
    ctx.lineWidth = 2.5;
    ctx.strokeStyle = "#00ffbb";
    ctx.shadowColor = "#004338";
    ctx.shadowBlur = 3;
    for (const a of w.actors) trace(ctx, a);
    ctx.shadowBlur = 0;
  }
}
export function animate(frame: (elapsed: number) => void) {
  let last = performance.now(),
    id = 0;
  function loop(now: number) {
    frame(Math.min(5 * dt, Math.max(0, now - last)));
    last = now;
    id = requestAnimationFrame(loop);
  }
  id = requestAnimationFrame(loop);
  return () => cancelAnimationFrame(id);
}
