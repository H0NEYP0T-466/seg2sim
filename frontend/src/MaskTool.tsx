import { useRef, useState } from "react";
import type { Scene } from "./api";

export function MaskTool({
  scene,
  busy,
  submit,
}: {
  scene: Scene;
  busy: boolean;
  submit: (file: Blob) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [erase, toggle] = useState(false),
    [size, resize] = useState(36),
    [painted, mark] = useState(false);
  const last = useRef<number[]>([]);
  function draw(e: React.PointerEvent<HTMLCanvasElement>) {
    const el = e.currentTarget;
    if (!el.hasPointerCapture(e.pointerId) || busy) return;
    const r = el.getBoundingClientRect(),
      ctx = el.getContext("2d")!;
    const x = ((e.clientX - r.left) * el.width) / r.width,
      y = ((e.clientY - r.top) * el.height) / r.height;
    ctx.globalCompositeOperation = erase ? "destination-out" : "source-over";
    ctx.strokeStyle = "#ff833c";
    ctx.lineWidth = (size * el.width) / r.width;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(last.current[0] ?? x, last.current[1] ?? y);
    ctx.lineTo(x, y);
    ctx.stroke();
    last.current = [x, y];
    mark(true);
  }
  function send() {
    const el = canvas.current!,
      out = document.createElement("canvas");
    out.width = el.width;
    out.height = el.height;
    const data = el.getContext("2d")!.getImageData(0, 0, el.width, el.height);
    const a = data.data;
    for (let i = 0; i < a.length; i += 4) {
      a[i] = a[i + 1] = a[i + 2] = a[i + 3] >= 128 ? 255 : 0;
      a[i + 3] = 255;
    }
    out.getContext("2d")!.putImageData(data, 0, 0);
    out.toBlob((blob) => {
      if (blob) submit(blob);
    });
  }
  return (
    <>
      <canvas
        aria-label="Mask brush"
        className="brush"
        ref={canvas}
        width={scene.width}
        height={scene.height}
        onPointerDown={(e) => {
          if (e.isPrimary && !busy) {
            last.current = [];
            e.currentTarget.setPointerCapture(e.pointerId);
            draw(e);
          }
        }}
        onPointerMove={draw}
        onLostPointerCapture={() => {
          last.current = [];
        }}
      />
      <div className="brush-tools actions">
        <button
          disabled={busy}
          className={!erase ? "active" : ""}
          onClick={() => toggle(false)}
        >
          Paint
        </button>
        <button
          disabled={busy}
          className={erase ? "active" : ""}
          onClick={() => toggle(true)}
        >
          Erase
        </button>
        <input
          type="range"
          aria-label="Brush size"
          min={4}
          max={110}
          value={size}
          onChange={(e) => resize(+e.target.value)}
        />
        <button
          disabled={busy}
          onClick={() => {
            canvas
              .current!.getContext("2d")!
              .clearRect(0, 0, scene.width, scene.height);
            mark(false);
          }}
        >
          Clear
        </button>
        <button disabled={!painted || busy} className="primary" onClick={send}>
          Refine mask
        </button>
      </div>
    </>
  );
}
