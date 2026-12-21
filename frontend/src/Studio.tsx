import { useEffect, useRef, useState } from "react";
import {
  Box,
  Boxes,
  Download,
  Move,
  Rotate3D,
  ZoomIn,
  RotateCcw,
  Maximize,
  Layers,
  MousePointer2,
  Orbit,
} from "lucide-react";
import type { Manifest } from "./world";
import type { Images } from "./Play";
import {
  Stage,
  backgrounds,
  initialPose,
  transform,
  type Tool,
  type Pose,
  type Background,
} from "./models";
import { Hands } from "./Hands";

const tools = { Move, Rotate: Rotate3D, Zoom: ZoomIn };
export default function Studio({
  scene,
  images,
  edit,
}: {
  scene: Manifest;
  images: Images;
  edit?: () => void;
}) {
  const [all, together] = useState(false);
  const [selected, pick] = useState(0);
  const [tool, choose] = useState<Tool>("Rotate");
  const [bg, change] = useState<Background>("Graphite");
  const [error, fail] = useState("");
  const [unavailable, fallback] = useState(false);
  const [saving, save] = useState(false);
  const [poses, set] = useState(() =>
    scene.objects.map(() => initialPose(0, 1)),
  );
  const [layout, arrange] = useState(() =>
    scene.objects.map((_, i) => initialPose(i, scene.objects.length)),
  );
  const canvas = useRef<HTMLCanvasElement>(null);
  const stage = useRef<Stage | null>(null);
  const pointer = useRef<{
    x: number;
    y: number;
    id: number;
    tool: Tool;
  } | null>(null);
  const current = all ? layout : poses;
  const pose = current[selected];
  const item = scene.objects[selected];
  const update = all ? arrange : set;
  function adjust(fn: (p: Pose) => Pose) {
    update((prev) => prev.map((p, i) => (i === selected ? fn(p) : p)));
  }
  useEffect(() => {
    try {
      const s = new Stage(canvas.current!, scene, images);
      stage.current = s;
      fallback(!s.supported);
      return () => {
        s.dispose();
        stage.current = null;
      };
    } catch (e) {
      fail((e as Error).message);
    }
  }, [scene, images]);
  useEffect(() => {
    stage.current?.update(current, selected, all, bg);
  }, [current, selected, all, bg]);
  useEffect(() => {
    const c = canvas.current!;
    function wheel(e: WheelEvent) {
      e.preventDefault();
      adjust((p) => transform(p, "Zoom", 0, Math.sign(e.deltaY) * 0.038));
    }
    c.addEventListener("wheel", wheel, { passive: false });
    return () => c.removeEventListener("wheel", wheel);
  }, [selected, all]);
  async function download(group: boolean) {
    const s = stage.current;
    if (!s) return;
    save(true);
    fail("");
    try {
      await s.download(group);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      save(false);
    }
  }
  function view(multi: boolean) {
    together(multi);
    choose(multi ? "Move" : "Rotate");
  }
  function reset() {
    const fresh = scene.objects.map(() => initialPose(0, 1));
    set(fresh);
    arrange(scene.objects.map((_, i) => initialPose(i, scene.objects.length)));
  }
  return (
    <div className="workspace studio">
      <div className="stage">
        <div className="stageHead">
          <div className="segmented">
            <button aria-pressed={!all} onClick={() => view(false)}>
              <Box />
              Object
            </button>
            <button aria-pressed={all} onClick={() => view(true)}>
              <Boxes />
              Playground
            </button>
          </div>
        </div>
        <div className={"view modelView " + bg}>
          <canvas
            ref={canvas}
            aria-label="3D viewport"
            tabIndex={0}
            onPointerDown={(e) => {
              if (!e.isPrimary || e.button !== 0) return;
              const r = e.currentTarget.getBoundingClientRect();
              const i =
                stage.current?.hit(
                  (e.clientX - r.left) / r.width,
                  (e.clientY - r.top) / r.height,
                ) ?? -1;
              if (i >= 0) pick(i);
              pointer.current = {
                x: e.clientX,
                y: e.clientY,
                id: e.pointerId,
                tool: e.shiftKey ? "Move" : tool,
              };
              e.currentTarget.setPointerCapture(e.pointerId);
            }}
            onPointerMove={(e) => {
              const prev = pointer.current;
              if (!prev || prev.id !== e.pointerId) return;
              const dx = (e.clientX - prev.x) / e.currentTarget.clientWidth,
                dy = (e.clientY - prev.y) / e.currentTarget.clientHeight;
              prev.x = e.clientX;
              prev.y = e.clientY;
              adjust((p) => transform(p, prev.tool, dx, dy));
            }}
            onPointerUp={() => (pointer.current = null)}
            onPointerCancel={() => (pointer.current = null)}
            onLostPointerCapture={() => (pointer.current = null)}
            onKeyDown={(e) => {
              const d: Record<string, [number, number]> = {
                ArrowLeft: [-1, 0],
                ArrowRight: [1, 0],
                ArrowUp: [0, -1],
                ArrowDown: [0, 1],
              };
              if (!d[e.key]) return;
              e.preventDefault();
              const [dx, dy] = d[e.key];
              adjust((p) =>
                transform(
                  p,
                  e.shiftKey ? "Rotate" : "Move",
                  dx * 0.03,
                  dy * 0.03,
                ),
              );
            }}
          />
          {unavailable && (
            <div className="noGL">
              <img src={item.sprite_url} />
              <p>
                WebGL 2 is unavailable. Showing the source cutout. GLB downloads
                still work.
              </p>
            </div>
          )}
          <div className="overlay">
            <button
              title="Fullscreen"
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : canvas.current?.parentElement?.requestFullscreen()
              }
            >
              <Maximize />
            </button>
          </div>
          <span className="poseRead">
            {Math.round(pose.zoom * 100)}% ·{" "}
            {Math.round((pose.yaw * 180) / Math.PI) % 360}°
          </span>
        </div>
        <div className="toolbar modelTools">
          {(Object.keys(tools) as Tool[]).map((name) => {
            const Icon = tools[name];
            return (
              <button
                key={name}
                aria-pressed={tool === name}
                className={tool === name ? "active" : ""}
                onClick={() => choose(name)}
              >
                <Icon />
                {name}
              </button>
            );
          })}
          <b />
          <button onClick={reset}>
            <RotateCcw />
            Reset
          </button>
        </div>
        <footer>
          <span>
            <MousePointer2 />
            Drag to {tool.toLowerCase()}. Shift-drag to move. Scroll to zoom.
          </span>
        </footer>
        <Hands
          tool={tool}
          onMotion={({ dx, dy, scale, twist }, count) =>
            adjust((p) =>
              transform(p, count === 2 ? "Move" : tool, dx, dy, scale, twist),
            )
          }
        />
      </div>
      <aside>
        <h3>
          <Orbit />
          3D inspector
        </h3>
        <section>
          <h4>
            Models <small>{scene.objects.length}</small>
            {edit && <button onClick={edit}>Edit masks</button>}
          </h4>
          {scene.objects.map((o, i) => (
            <button
              className={"row " + (selected === i ? "active" : "")}
              key={o.id}
              onClick={() => pick(i)}
            >
              <img src={o.sprite_url} />
              {o.label}
              <span>
                <Box />
              </span>
            </button>
          ))}
        </section>
        <section>
          <h4>
            <Layers />
            Model settings
          </h4>
          <label>
            Depth<output>{Math.round(pose.depth * 100)}%</output>
            <input
              type="range"
              min="0.02"
              max="0.85"
              step="0.01"
              value={pose.depth}
              onChange={(e) => {
                const depth = +e.target.value;
                const resize = (prev: Pose[]) =>
                  prev.map((p, i) => (i === selected ? { ...p, depth } : p));
                set(resize);
                arrange(resize);
              }}
            />
          </label>
          <label>
            Scale<output>{Math.round(pose.zoom * 100)}%</output>
            <input
              type="range"
              min="0.22"
              max="3"
              step="0.01"
              value={pose.zoom}
              onChange={(e) => {
                const zoom = +e.target.value;
                adjust((p) => ({ ...p, zoom }));
              }}
            />
          </label>
          <label>
            Environment
            <select
              value={bg}
              onChange={(e) => change(e.target.value as Background)}
            >
              {Object.keys(backgrounds).map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <p>Depth is adjustable. The front and back use the same photo.</p>
        </section>
        <section>
          <button
            className="primary full"
            disabled={saving || (!stage.current && !!error)}
            onClick={() => download(false)}
          >
            <Download />
            Download GLB
          </button>
          {all && (
            <button
              className="outline full"
              disabled={saving}
              onClick={() => download(true)}
            >
              <Boxes />
              Export scene GLB
            </button>
          )}
          <p>Includes the mesh and texture. The stage stays out of the file.</p>
          {error && <p role="alert">{error}</p>}
        </section>
      </aside>
    </div>
  );
}
