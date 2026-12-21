import { useEffect, useState, useRef } from "react";
import {
  Play,
  Pause,
  RotateCcw,
  ArrowDown,
  Magnet,
  LockKeyhole,
  Unlock,
  ChevronsDown,
  ArrowUp,
  Scan,
  SlidersHorizontal,
  PanelRightClose,
  PanelRightOpen,
  Image as Photo,
  Maximize,
  MousePointer2,
  Activity,
  Layers,
  ChevronDown,
} from "lucide-react";
import { World, defaults, dt, type Manifest, type Mode } from "./world";
import { paint, fit, animate } from "./canvas";
export type Images = Map<string, HTMLImageElement>;
export function Sandbox({
  scene,
  images,
  original,
  edit,
}: {
  scene: Manifest;
  images: Images;
  original: string;
  edit?: () => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const world = useRef<World | null>(null);
  const [running, run] = useState(false),
    [gravityOn, enableGravity] = useState(true),
    [active, mark] = useState<number[]>([]),
    [backdrop, changeBackdrop] = useState<"Photo" | "Grid" | "Paper">("Photo"),
    [up, reverse] = useState(false),
    [outlines, outline] = useState(false),
    [photo, compare] = useState<false | "Original" | "Background">(false);
  const [fps, count] = useState(0),
    [collapsed, collapse] = useState(false),
    [mode, shape] = useState<Mode>("contour"),
    [selected, pick] = useState(0);
  const [settings, update] = useState(() =>
    scene.objects.map(() => ({ ...defaults })),
  );
  const [fallback, warn] = useState("");
  const state = useRef({ photo, outlines, backdrop });
  state.current = { photo, outlines, backdrop };
  useEffect(() => {
    const w = new World(scene, mode, settings);
    w.setGravity(gravityOn);
    mark([]);
    world.current = w;
    warn(
      w.actors
        .filter((a) => a.fallback)
        .map((a) => a.item.label)
        .join(", "),
    );
    run(false);
    reverse(false);
    const canvas = ref.current!,
      ctx = canvas.getContext("2d")!;
    let acc = 0,
      elapsed = 0,
      frames = 0;
    const stop = animate((ms) => {
      const d = devicePixelRatio;
      const cw = canvas.clientWidth,
        ch = canvas.clientHeight;
      if (!cw || !ch) return;
      if (
        canvas.width !== Math.round(cw * d) ||
        canvas.height !== Math.round(ch * d)
      ) {
        canvas.width = Math.round(cw * d);
        canvas.height = Math.round(ch * d);
      }
      const f = fit(cw, ch, scene.width, scene.height);
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.clearRect(0, 0, cw, ch);
      ctx.translate(f.x, f.y);
      ctx.scale(f.scale, f.scale);
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, scene.width, scene.height);
      ctx.clip();
      if (!w.paused) {
        acc += ms;
        while (acc >= dt) {
          w.step();
          acc -= dt;
        }
      }
      if (state.current.photo)
        ctx.drawImage(
          images.get(
            state.current.photo === "Original"
              ? original
              : scene.background_url,
          )!,
          0,
          0,
        );
      else
        paint(ctx, w, images, state.current.outlines, state.current.backdrop);
      ctx.restore();
      elapsed += ms;
      frames++;
      if (elapsed >= 600) {
        count(Math.round((frames * 1000) / elapsed));
        frames = elapsed = 0;
      }
    });
    return () => {
      stop();
      w.dispose();
      world.current = null;
    };
  }, [scene, mode, settings]);
  function pause() {
    const w = world.current!;
    w.release(false);
    w.paused = !w.paused;
    run(!w.paused);
    compare(false);
  }
  function gravity() {
    const w = world.current!;
    if (!w.gravityOn) return;
    w.reverse();
    reverse(w.engine.gravity.y < 0);
  }
  function toggleGravity() {
    const w = world.current!;
    w.setGravity(!w.gravityOn);
    enableGravity(w.gravityOn);
    if (!w.gravityOn) {
      w.paused = true;
      run(false);
    } else if (active.length && !photo) {
      w.paused = false;
      run(true);
    }
  }
  function reset() {
    mark([]);
    world.current!.reset(mode, settings);
    run(false);
    reverse(false);
    compare(false);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        e.repeat ||
        e.ctrlKey ||
        e.altKey ||
        e.metaKey ||
        (e.target as Element)?.matches(
          "input,select,textarea,[contenteditable]",
        )
      )
        return;
      const fn = (
        {
          " ": pause,
          r: reset,
          g: gravity,
          f: toggleGravity,
          d: () => outline((v) => !v),
        } as Record<string, () => void>
      )[e.key.toLowerCase()];
      if (fn && !(e.key === " " && !world.current?.gravityOn)) {
        e.preventDefault();
        fn();
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  function pointer(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return fit(r.width, r.height, scene.width, scene.height).invert(
      e.clientX - r.left,
      e.clientY - r.top,
    );
  }
  const item = settings[selected];
  return (
    <div className={"workspace " + (collapsed ? "wide" : "")}>
      <div className="stage">
        <div className="view">
          <canvas
            ref={ref}
            aria-label="Physics scene"
            onPointerDown={(e) => {
              if (!e.isPrimary || photo || e.button !== 0) return;
              const w = world.current!;
              if (w.grab(pointer(e))) {
                e.currentTarget.setPointerCapture(e.pointerId);
                run(w.gravityOn);
                mark(w.actors.flatMap((_, i) => (w.isActive(i) ? [i] : [])));
                pick(w.actors.findIndex((a) => a.body === w.drag!.bodyB));
              }
            }}
            onPointerMove={(e) => {
              if (e.isPrimary) world.current?.move(pointer(e));
            }}
            onLostPointerCapture={() => world.current?.release(false)}
            onPointerCancel={() => world.current?.release(false)}
            onPointerUp={() => world.current?.release()}
          />
          <span className="badge">
            <i className={running ? "green" : ""} />
            {photo ||
              (!gravityOn ? "Gravity off" : running ? "Playing" : "Paused")}
          </span>
          <div className="overlay">
            <button
              className={photo === "Original" ? "active" : ""}
              title="Compare original"
              onClick={() => {
                if (running) pause();
                compare(photo === "Original" ? false : "Original");
              }}
            >
              <Photo />
            </button>
            <button
              title="Preview clean background"
              className={photo === "Background" ? "active" : ""}
              onClick={() => {
                if (running) pause();
                compare(photo === "Background" ? false : "Background");
              }}
            >
              <Layers />
            </button>
            <button
              title="Fullscreen"
              onClick={() =>
                document.fullscreenElement
                  ? document.exitFullscreen()
                  : ref.current?.parentElement?.requestFullscreen()
              }
            >
              <Maximize />
            </button>
          </div>
        </div>
        <div className="toolbar">
          <button className="primary" disabled={!gravityOn} onClick={pause}>
            {running ? <Pause /> : <Play fill="currentColor" />}
            {running ? "Pause" : "Play"} <kbd>Space</kbd>
          </button>
          <button onClick={reset}>
            <RotateCcw />
            Reset <kbd>R</kbd>
          </button>
          <b />
          <button
            aria-pressed={!gravityOn}
            className={!gravityOn ? "active" : ""}
            onClick={toggleGravity}
            title="Toggle gravity (F)"
          >
            <Magnet /> {gravityOn ? "Gravity on" : "Gravity off"}
          </button>
          <button
            className={up ? "active" : ""}
            disabled={!gravityOn}
            onClick={gravity}
            title="Reverse gravity"
          >
            {up ? <ArrowUp /> : <ArrowDown />}Reverse <kbd>G</kbd>
          </button>
          <button
            className={outlines ? "active" : ""}
            onClick={() => outline(!outlines)}
          >
            <Scan />
            Outlines <kbd>D</kbd>
          </button>
        </div>
        <footer>
          <span>
            <MousePointer2 />
            {gravityOn
              ? "Drag to activate an object. Untouched objects stay fixed."
              : "Drag to place. Objects stay where you release them."}
          </span>
          <span>
            <Activity />
            {fps} FPS
          </span>
        </footer>
      </div>
      {collapsed ? (
        <button
          className="open"
          title="Show inspector"
          onClick={() => collapse(false)}
        >
          <PanelRightOpen />
        </button>
      ) : (
        <aside>
          <h3>
            <SlidersHorizontal /> Inspector
            <button title="Hide inspector" onClick={() => collapse(true)}>
              <PanelRightClose />
            </button>
          </h3>
          <section>
            <h4>
              Scene objects <small>{scene.objects.length}</small>
              {edit && <button onClick={edit}>Edit masks</button>}
            </h4>
            {scene.objects.map((o, i) => (
              <button
                className={"row " + (i === selected ? "active" : "")}
                key={o.id}
                onClick={() => pick(i)}
              >
                <img src={o.sprite_url} />
                {o.label}
                <span>
                  {active.includes(i) && gravityOn ? (
                    <Unlock aria-label="Free" />
                  ) : (
                    <LockKeyhole aria-label="Fixed" />
                  )}
                  {settings[i].mass} kg
                </span>
              </button>
            ))}
            <button
              className="outline full"
              disabled={!gravityOn || active.length === scene.objects.length}
              onClick={() => {
                world.current!.releaseAll();
                mark(scene.objects.map((_, i) => i));
                compare(false);
                run(true);
              }}
            >
              <ChevronsDown />
              Release all
            </button>
          </section>
          <section>
            <h4>Background</h4>
            <div className="segmented">
              {(["Photo", "Grid", "Paper"] as const).map((bg) => (
                <button
                  key={bg}
                  aria-pressed={bg === backdrop}
                  onClick={() => {
                    compare(false);
                    changeBackdrop(bg);
                  }}
                >
                  {bg}
                </button>
              ))}
            </div>
          </section>
          <section>
            <h4>Physical properties</h4>
            {(["mass", "friction", "restitution"] as const).map((k) => (
              <label key={k}>
                {k.charAt(0).toUpperCase() + k.slice(1)}
                <output>
                  {item[k]}
                  {k === "mass" ? " kg" : ""}
                </output>
                <input
                  type="range"
                  min={k === "mass" ? 0.1 : 0}
                  max={k === "mass" ? 10 : 1}
                  step={k === "mass" ? 0.1 : 0.01}
                  value={item[k]}
                  onChange={(e) =>
                    update(
                      settings.map((s, i) =>
                        i === selected ? { ...s, [k]: +e.target.value } : s,
                      ),
                    )
                  }
                />
              </label>
            ))}
          </section>
          <section>
            <h4>
              <Layers />
              Collision shape
            </h4>
            <div className="select">
              <select
                aria-label="Collision shape"
                value={mode}
                onChange={(e) => shape(e.target.value as Mode)}
              >
                <option value="box">Bounding box</option>
                <option value="hull">Convex hull</option>
                <option value="contour">Simplified contour</option>
              </select>
              <ChevronDown />
            </div>
            {fallback && <p role="alert">Hull fallback for {fallback}</p>}
            <p>Changing physics settings resets the scene.</p>
          </section>
        </aside>
      )}
    </div>
  );
}
