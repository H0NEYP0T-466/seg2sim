import { useEffect, useRef, useState } from "react";
import { MaskTool } from "./MaskTool";
import { Trash2, Upload } from "lucide-react";
import { api, fixture, load, prepare, type Mask, type Scene } from "./api";
import type { components } from "./schema";
type Mark = components["schemas"]["Mark"];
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
        regions: [],
      })) || [],
  );
  const [current, preview] = useState<Mask>(),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [eps, tolerance] = useState((s.manifest?.epsilon_ratio ?? 0.01) * 100);
  const [health, setHealth] = useState<components["schemas"]["ModelHealth"]>();
  const [chosen, choose] = useState<string>();
  const method =
    chosen ??
    (health && !health.available && s.mode === "pair"
      ? "difference"
      : (health?.method ?? "sam2"));
  useEffect(() => {
    const control = new AbortController();
    fetch("/api/health", { signal: control.signal })
      .then((r) => (r.ok ? r.json() : undefined))
      .then(setHealth)
      .catch(() => {});
    return () => control.abort();
  }, []);
  const [tool, selectTool] = useState<"point" | "box" | "mask">("point");
  const [loading, setLoading] = useState(false);
  const [brushKey, resetBrush] = useState(0);
  const [points, showPoints] = useState<Mark[]>([]);
  const [exclude, negative] = useState(false);
  const latest = useRef<Mark[]>([]);
  const [pointBusy, pointWait] = useState(false);
  const [pointError, invalid] = useState(false);
  const [keep, selectRegions] = useState<number[]>([]);
  const pending = busy || loading || pointBusy;
  function clearPoints() {
    latest.current = [];
    showPoints([]);
    negative(false);
    invalid(false);
  }
  function display(result: Omit<Mask, "label">) {
    preview({
      ...result,
      label: current?.label ?? "Object " + (masks.length + 1),
    });
    selectRegions(result.regions.filter((r) => r.selected).map((r) => r.id));
    resetBrush((k) => k + 1);
    invalid(false);
  }
  async function updatePoints(next: Mark[]) {
    fail("");
    if (!next.length) {
      clearPoints();
      preview(undefined);
      return;
    }
    latest.current = next;
    showPoints(next);
    if (pointBusy) return;
    pointWait(true);
    // Keep one inference in flight. Send only the latest complete point set next.
    while (latest.current.length) {
      const batch = latest.current;
      try {
        const result = await api<Omit<Mask, "label">>(
          "/" + s.id + "/masks?method=" + method,
          { type: "points", points: batch },
        );
        if (latest.current !== batch) continue;
        display(result);
      } catch (e) {
        if (latest.current !== batch) continue;
        invalid(true);
        fail((e as Error).message);
      }
      break;
    }
    pointWait(false);
  }
  async function selectedMask(mask: Mask): Promise<Mask> {
    if (
      !mask.regions.length ||
      mask.regions.every((r) => r.selected === keep.includes(r.id))
    )
      return mask;
    const result = await api<Omit<Mask, "label">>(
      "/" + s.id + "/masks/" + mask.mask_id + "/regions",
      { ids: keep },
    );
    return { ...result, label: mask.label };
  }
  async function accept(mask: Mask) {
    wait(true);
    try {
      const chosenMask = await selectedMask(mask);
      set([...masks, chosenMask]);
      preview(undefined);
      clearPoints();
      fail("");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const emptyChoice = !!current?.regions.length && !keep.length;
  async function changeModel(next: string) {
    clearPoints();
    choose(next);
    fail("");
    if (next === "difference") {
      selectTool("point");
      return;
    }
    setLoading(true);
    try {
      const response = await fetch("/api/models/" + next + "/load", {
        method: "POST",
      });
      if (!response.ok) throw Error((await response.json()).detail);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setLoading(false);
    }
  }
  const c = useRef<HTMLCanvasElement>(null);
  const start = useRef<number[] | null>(null);
  const [rect, box] = useState<number[]>();
  useEffect(() => {
    let live = true;
    const all = current ? [...masks, current] : masks;
    Promise.all(
      all.map((m) =>
        load(
          m === current && m.region_map_url ? m.region_map_url : m.preview_url,
        ),
      ),
    )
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
          const selected = new Set(keep);
          const review = i === masks.length && current?.region_map_url;
          for (let j = 0; j < a.length; j += 4) {
            if (review && a[j] && !selected.has(a[j])) {
              a[j] = 255;
              a[j + 1] = 144;
              a[j + 2] = 28;
              a[j + 3] = 120;
              continue;
            }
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
  }, [masks, current, s, keep]);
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
  async function propose(data: FormData | object, seed = false, refine?: Mask) {
    if (busy || loading) return;
    wait(true);
    fail("");
    try {
      if (refine) {
        data = { type: "mask", mask_id: (await selectedMask(refine)).mask_id };
      }
      if (seed) {
        const initial = await api<Mask>(
          "/" + s.id + "/masks/import?seed=true",
          data,
        );
        data = { type: "mask", mask_id: initial.mask_id };
      }
      const result = await api<Omit<Mask, "label">>(
        "/" +
          s.id +
          "/masks" +
          (data instanceof FormData ? "/import" : "?method=" + method),
        data,
      );
      clearPoints();
      display(result);
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  return (
    <div className="workspace">
      <div className="card">
        <div className="tools actions">
          <h3>Selection mode</h3>
          {(["point", "box", "mask"] as const).map((t) => (
            <button
              key={t}
              disabled={pending || (method === "difference" && t === "mask")}
              aria-pressed={tool === t}
              className={tool === t ? "active" : ""}
              onClick={() => selectTool(t)}
            >
              {t[0].toUpperCase() + t.slice(1)}
            </button>
          ))}
        </div>
        {tool === "point" && (
          <div className="pointBar actions">
            <button
              aria-pressed={!exclude}
              className={!exclude ? "active" : ""}
              onClick={() => negative(false)}
            >
              ＋ Include
            </button>
            <button
              aria-pressed={exclude}
              className={exclude ? "active" : ""}
              onClick={() => negative(true)}
            >
              − Exclude
            </button>
            <span>
              {points.length} {points.length === 1 ? "point" : "points"}
            </span>
            <button
              disabled={!points.length || busy || loading}
              onClick={() => updatePoints(points.slice(0, -1))}
            >
              Undo
            </button>
            <button
              disabled={!points.length || busy || loading}
              onClick={() => updatePoints([])}
            >
              Clear points
            </button>
          </div>
        )}
        <div className="preview">
          <img src={s.preview_url} />
          <canvas
            width={s.width}
            height={s.height}
            ref={c}
            onPointerDown={(e) => {
              if (
                !busy &&
                !loading &&
                e.isPrimary &&
                tool !== "mask" &&
                e.button === 0
              ) {
                start.current = point(e);
                e.currentTarget.setPointerCapture(e.pointerId);
              }
            }}
            onPointerMove={(e) => {
              if (start.current && tool === "box") {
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
              if (tool === "box" && (x === r || y === b)) {
                fail("Drag a box around the object.");
                return;
              }
              if (tool === "point") {
                const label = exclude || e.shiftKey ? 0 : 1;
                if (!label && !points.length) {
                  fail("Start with an Include point inside the object.");
                  return;
                }
                if (points.length >= 128) {
                  fail("Undo or clear points before adding more.");
                  return;
                }
                void updatePoints([...points, { xy: [x, y], label }]);
                return;
              }
              propose({
                type: "box",
                xyxy: [
                  Math.min(x, r),
                  Math.min(y, b),
                  Math.max(x, r) + 1,
                  Math.max(y, b) + 1,
                ],
              });
            }}
          />
          {tool === "point" &&
            points.map(({ xy, label }, i) => (
              <span
                key={i}
                className={"promptDot " + (label ? "positive" : "negative")}
                style={{
                  left: (xy[0] * 100) / s.width + "%",
                  top: (xy[1] * 100) / s.height + "%",
                }}
              >
                {label ? "+" : "−"}
              </span>
            ))}
          {current?.regions.map((r) => (
            <span
              key={r.id}
              className={"regionTag " + (keep.includes(r.id) ? "yes" : "")}
              style={{
                left: Math.min(96, (r.bounds[0] * 100) / s.width) + "%",
                top: Math.min(94, (r.bounds[1] * 100) / s.height) + "%",
              }}
            >
              {r.id}
            </span>
          ))}
          {tool === "mask" && (
            <MaskTool
              key={brushKey}
              scene={s}
              busy={busy || loading}
              submit={(file) => {
                const f = new FormData();
                f.append("mask", file, "brush.png");
                propose(f, true);
              }}
            />
          )}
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
          {tool === "point"
            ? "Click to add points to this object. Shift-click to exclude. Accept to start another object."
            : tool === "box"
              ? "Drag a box around an object."
              : "Paint the object in orange, then select Refine mask. You can also upload a binary mask or refine the blue preview."}{" "}
          Blue shows the proposal. Green marks accepted objects.
        </p>
      </div>
      <aside>
        <section>
          <h4>Select an object</h4>
          <select
            aria-label="Segmentation method"
            disabled={pending}
            value={method}
            onChange={(e) => changeModel(e.target.value)}
          >
            {s.mode === "pair" && (
              <option value="difference">Photo difference</option>
            )}
            <option value="sam2">SAM 2 · Base Plus</option>
            <option value="sam2_tiny">SAM 2.1 · Hiera Tiny</option>
            <option value="sam">SAM 1 · ViT-B</option>
          </select>
          {loading && (
            <p role="status">
              Loading{" "}
              {method === "sam2"
                ? "SAM 2 Base Plus"
                : method === "sam2_tiny"
                  ? "SAM 2.1 Tiny"
                  : "SAM 1"}
              …
            </p>
          )}
          <label>
            {tool === "mask" ? "Refine binary PNG" : "Import binary PNG"}
            <input
              type="file"
              accept="image/png"
              disabled={pending}
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) {
                  const f = new FormData();
                  f.append("mask", file);
                  propose(f, tool === "mask");
                  e.target.value = "";
                }
              }}
            />
          </label>
          {method !== "difference" && health && !health.available && (
            <p>Local SAM unavailable. Check the weights or import a PNG.</p>
          )}
          {(busy || pointBusy) && (
            <p>
              {method !== "difference"
                ? "Running model. The first selection can take longer on CPU…"
                : "Finding mask…"}
            </p>
          )}
          {error && <p role="alert">{error}</p>}
          {pointError && points.length > 0 && (
            <button
              disabled={pending}
              onClick={() => updatePoints([...points])}
            >
              Retry points
            </button>
          )}
          {current && (
            <>
              {current.warnings.map((w) => (
                <p key={w}>{w}</p>
              ))}
              {!!current.regions.length && (
                <div className="regionChoices">
                  <h4>Keep regions</h4>
                  <p>
                    Blue regions move together as one object. Orange regions are
                    left out.
                  </p>
                  <div className="actions">
                    <button
                      disabled={pending}
                      onClick={() =>
                        selectRegions(current.regions.map((r) => r.id))
                      }
                    >
                      Keep all
                    </button>
                    <button
                      disabled={pending}
                      onClick={() =>
                        selectRegions(
                          current.regions
                            .filter((r) => r.selected)
                            .map((r) => r.id),
                        )
                      }
                    >
                      Suggested
                    </button>
                  </div>
                  <div className="regionList">
                    {current.regions.map((r) => (
                      <label key={r.id}>
                        <input
                          type="checkbox"
                          checked={keep.includes(r.id)}
                          disabled={pending}
                          onChange={(e) =>
                            selectRegions(
                              e.target.checked
                                ? [...keep, r.id]
                                : keep.filter((i) => i !== r.id),
                            )
                          }
                        />
                        Region {r.id}
                        <small>{r.area.toLocaleString()} px</small>
                      </label>
                    ))}
                  </div>
                  {emptyChoice && <p>Select at least one region.</p>}
                </div>
              )}
              {tool === "mask" && (
                <button
                  className="active"
                  disabled={pending || emptyChoice}
                  onClick={() => propose({}, false, current)}
                >
                  Refine preview
                </button>
              )}
              <label>
                Object name
                <input
                  disabled={pending}
                  value={current.label}
                  maxLength={50}
                  onChange={(e) =>
                    preview({ ...current, label: e.target.value })
                  }
                />
              </label>
              <p>
                {current.cached ? "Cached mask. " : ""}
                {tool === "point" && points.length
                  ? "Add points to refine the selection or accept it to finish."
                  : "Accept the selection or cancel to start over."}
              </p>
              <div className="actions">
                <button
                  className="primary"
                  disabled={
                    !current.label.trim() ||
                    pending ||
                    emptyChoice ||
                    pointError
                  }
                  onClick={() => accept(current)}
                >
                  Accept
                </button>
                <button
                  disabled={busy || loading}
                  onClick={() => {
                    preview(undefined);
                    clearPoints();
                    fail("");
                  }}
                >
                  Cancel
                </button>
              </div>
            </>
          )}
        </section>
        <section>
          <h4>Accepted masks</h4>
          {masks.map((m, i) => (
            <button
              key={i}
              disabled={pending}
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
            disabled={!masks.length || pending || !!current || !!points.length}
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
