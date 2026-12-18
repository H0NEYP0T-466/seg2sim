import { useEffect, useRef, useState } from "react";
import { Trash2, Upload } from "lucide-react";
import { api, fixture, load, prepare, type Mask, type Scene } from "./api";
import type { components } from "./schema";
type Open = (task: Promise<Scene>, title: string) => Promise<void>;
export function Create({ open }: { open: Open }) {
  const [pair, toggle] = useState(true);
  return (
    <form
      className="card setup"
      onSubmit={(e) => {
        e.preventDefault();
        const f = new FormData(e.currentTarget);
        const name = (f.get("source") as File).name.replace(/\.[^.]+$/, "");
        open(api<Scene>("", f), name);
      }}
    >
      <h2>Create scene</h2>
      <select name="mode" onChange={(e) => toggle(e.target.value === "pair")}>
        <option value="pair">Two photos</option>
        <option value="single">Single photo</option>
      </select>
      <p>
        {pair
          ? "Keep the camera, lighting and framing fixed. Matching dimensions alone cannot guarantee alignment."
          : "Inpainting estimates missing pixels. Textures and shadows may remain."}
      </p>
      <label>
        Source photo
        <input
          required
          name="source"
          type="file"
          accept="image/png,image/jpeg"
        />
      </label>
      {pair && (
        <label>
          Empty background
          <input
            required
            name="background"
            type="file"
            accept="image/png,image/jpeg"
          />
        </label>
      )}
      <button className="primary">
        <Upload />
        Preview photo
      </button>
      <h4>Examples with saved masks</h4>
      <div className="actions">
        <button type="button" onClick={() => open(fixture(), "Desktop study")}>
          Mug & book
        </button>
        <button
          type="button"
          onClick={() => open(fixture(["Mug", "Book", "Star"]), "Shape study")}
        >
          Three-object lab
        </button>
      </div>
    </form>
  );
}
export function Edit({ s, open }: { s: Scene; open: Open }) {
  const [masks, set] = useState<Mask[]>(
    () =>
      s.manifest?.objects.map((o) => ({
        mask_id: o.mask_id,
        label: o.label,
        preview_url: o.mask_url,
        cached: true,
        warnings: [],
      })) || [],
  );
  const [current, preview] = useState<Mask>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [eps, tolerance] = useState((s.manifest?.epsilon_ratio ?? 0.01) * 100);
  const [health, setHealth] = useState<components["schemas"]["Health"]>();
  const [chosen, choose] = useState<string>();
  const method =
    chosen ?? (health?.available || s.mode === "single" ? "sam" : "difference");
  useEffect(() => {
    const control = new AbortController();
    fetch("/api/health", { signal: control.signal })
      .then((r) => (r.ok ? r.json() : undefined))
      .then(setHealth)
      .catch(() => {});
    return () => control.abort();
  }, []);
  const c = useRef<HTMLCanvasElement>(null);
  const start = useRef<number[] | null>(null);
  const [rect, box] = useState<number[]>();
  useEffect(() => {
    let live = true;
    const all = current ? [...masks, current] : masks;
    Promise.all(all.map((m) => load(m.preview_url)))
      .then((images) => {
        if (!live) return;
        const ctx = c.current!.getContext("2d")!;
        ctx.clearRect(0, 0, s.width, s.height);
        images.forEach((img, i) => {
          const temp = document.createElement("canvas");
          temp.width = s.width;
          temp.height = s.height;
          const buffer = temp.getContext("2d")!;
          buffer.drawImage(img, 0, 0);
          const data = buffer.getImageData(0, 0, s.width, s.height);
          const a = data.data;
          for (let j = 0; j < a.length; j += 4) {
            a[j + 3] = a[j] ? 135 : 0;
            a[j] = 24;
            a[j + 1] = i === masks.length ? 110 : 226;
            a[j + 2] = i === masks.length ? 255 : 147;
          }
          buffer.putImageData(data, 0, 0);
          ctx.drawImage(temp, 0, 0);
        });
      })
      .catch(() => fail("Could not load mask preview."));

    return () => {
      live = false;
    };
  }, [masks, current, s]);
  function point(e: React.PointerEvent<HTMLCanvasElement>) {
    const r = e.currentTarget.getBoundingClientRect();
    return [
      Math.min(
        s.width - 1,
        Math.max(0, Math.floor(((e.clientX - r.left) * s.width) / r.width)),
      ),
      Math.min(
        s.height - 1,
        Math.max(0, Math.floor(((e.clientY - r.top) * s.height) / r.height)),
      ),
    ];
  }
  async function propose(data: FormData | object) {
    if (busy) return;
    wait(true);
    fail("");
    try {
      const result = await api<Omit<Mask, "label">>(
        "/" +
          s.id +
          "/masks" +
          (data instanceof FormData ? "/import" : "?method=" + method),
        data,
      );
      preview({ ...result, label: "Object " + (masks.length + 1) });
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="workspace">
      <div className="card">
        <h3>Selection mode</h3>
        <div className="preview">
          <img src={s.preview_url} />
          <canvas
            width={s.width}
            height={s.height}
            ref={c}
            onPointerDown={(e) => {
              if (!busy) {
                start.current = point(e);
                e.currentTarget.setPointerCapture(e.pointerId);
              }
            }}
            onPointerMove={(e) => {
              if (start.current) {
                const [x, y] = start.current,
                  [r, b] = point(e);
                box([
                  Math.min(x, r),
                  Math.min(y, b),
                  Math.abs(x - r),
                  Math.abs(y - b),
                ]);
              }
            }}
            onPointerCancel={() => {
              start.current = null;
              box(undefined);
            }}
            onPointerUp={(e) => {
              if (!start.current) return;
              const [x, y] = start.current,
                [r, b] = point(e);
              start.current = null;
              box(undefined);
              propose(
                Math.abs(r - x) < 4 || Math.abs(b - y) < 4
                  ? { type: "point", xy: [x, y], label: 1 }
                  : {
                      type: "box",
                      xyxy: [
                        Math.min(x, r),
                        Math.min(y, b),
                        Math.max(x, r) + 1,
                        Math.max(y, b) + 1,
                      ],
                    },
              );
            }}
          />
          {rect && (
            <div
              style={{
                position: "absolute",
                pointerEvents: "none",
                border: "2px solid blue",
                left: (rect[0] * 100) / s.width + "%",
                top: (rect[1] * 100) / s.height + "%",
                width: (rect[2] * 100) / s.width + "%",
                height: (rect[3] * 100) / s.height + "%",
              }}
            />
          )}
        </div>
        <p>
          Click inside an object or drag a box. Blue shows the proposal. Green
          marks accepted objects.
        </p>
      </div>
      <aside>
        <section>
          <h4>Select an object</h4>
          <select
            aria-label="Segmentation method"
            disabled={busy}
            value={method}
            onChange={(e) => choose(e.target.value)}
          >
            {s.mode === "pair" && (
              <option value="difference">Photo difference</option>
            )}
            <option value="sam">
              Local SAM
              {health?.available
                ? " · " + health.model + " · " + health.device
                : ""}
            </option>
          </select>
          <label>
            Import binary PNG
            <input
              type="file"
              accept="image/png"
              disabled={busy}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const f = new FormData();
                  f.append("mask", file);
                  propose(f);
                  e.target.value = "";
                }
              }}
            />
          </label>
          {method === "sam" && health && !health.available && (
            <p>Local SAM unavailable. Check the weights or import a PNG.</p>
          )}
          {busy && (
            <p>
              {method === "sam"
                ? "Running SAM. The first selection can take longer on CPU…"
                : "Finding mask…"}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {current && (
            <>
              <label>
                Object name
                <input
                  value={current.label}
                  maxLength={50}
                  onChange={(e) =>
                    preview({ ...current, label: e.target.value })
                  }
                />
              </label>
              <p>
                {current.cached ? "Cached mask. " : ""}Select again to retry.
              </p>
              <div className="actions">
                <button
                  className="primary"
                  disabled={!current.label.trim() || busy}
                  onClick={() => {
                    set([...masks, current]);
                    preview(undefined);
                  }}
                >
                  Accept
                </button>
                <button onClick={() => preview(undefined)}>Cancel</button>
              </div>
            </>
          )}
        </section>
        <section>
          <h4>Accepted masks</h4>
          {masks.map((m, i) => (
            <button
              key={i}
              className="row"
              onClick={() => set(masks.filter((_, j) => j !== i))}
            >
              {m.label}
              <span>
                <Trash2 />
              </span>
            </button>
          ))}
          <label>
            Contour tolerance (%)
            <input
              type="number"
              min=".01"
              max="10"
              step=".01"
              value={eps}
              onChange={(e) => tolerance(+e.target.value)}
            />
          </label>
          <button
            className="primary"
            disabled={!masks.length || busy || !!current}
            onClick={() =>
              open(
                prepare(s, masks, eps / 100).then((manifest) => ({
                  ...s,
                  manifest,
                })),
                localStorage.getItem(s.id)!,
              )
            }
          >
            Prepare scene
          </button>
        </section>
      </aside>
    </div>
  );
}
