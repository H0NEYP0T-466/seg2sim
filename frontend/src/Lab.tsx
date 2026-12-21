import { useState, useRef, useEffect } from "react";
import type { Manifest } from "./world";
import type { Images } from "./Play";
import { load } from "./api";
import { run, csv, type Rows } from "./trials";
function stats(values: (number | null)[]) {
  const nums = values.filter((v): v is number => v != null);
  if (!nums.length) return "—";
  const mean = nums.reduce((a, b) => a + b, 0) / nums.length;
  const sd = Math.sqrt(
    nums.reduce((s, x) => s + (x - mean) ** 2, 0) /
      Math.max(nums.length - 1, 1),
  );
  return mean.toFixed(3) + " ± " + sd.toFixed(3);
}
function Summary({ rows }: { rows: Rows }) {
  const groups = new Map<string, Rows>();
  for (const row of rows) {
    const k = row.id + row.mode + row.scenario;
    if (!groups.has(k)) groups.set(k, []);
    groups.get(k)!.push(row);
  }
  return (
    <div className="card report">
      <h2>Results</h2>
      <a
        download="seg2sim.csv"
        href={"data:text/csv;charset=utf-8," + encodeURIComponent(csv(rows))}
      >
        Download CSV
      </a>
      <p>
        Mean ± sample standard deviation. Negative gaps indicate penetration. A
        dash means no measurement.
      </p>
      <table>
        <thead>
          <tr>
            {[
              "Object",
              "Shape",
              "Scenario",
              "Mask IoU",
              "Shape IoU",
              "Gap (px)",
              "FPS",
              "Step (ms)",
            ].map((h) => (
              <th key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {[...groups].map(([k, g]) => (
            <tr key={k}>
              <td>{g[0].object}</td>
              <td>{g[0].mode}</td>
              <td>{g[0].scenario}</td>
              <td>{g[0].mask_iou?.toFixed(3)}</td>
              <td>{g[0].shape_iou?.toFixed(3)}</td>
              {(["gap_px", "mean_fps", "mean_step_ms"] as const).map((p) => (
                <td key={p}>{stats(g.map((r) => r[p]))}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
export function Lab({ scene, images }: { scene: Manifest; images: Images }) {
  const canvas = useRef<HTMLCanvasElement>(null),
    controller = useRef<AbortController | null>(null);
  const [progress, status] = useState(""),
    [rows, set] = useState<Rows>([]),
    [error, fail] = useState(""),
    [refs, labels] = useState<Images>(new Map()),
    [shots, snap] = useState<Record<string, string>>({}),
    [n, repeats] = useState(5);
  useEffect(() => {
    canvas
      .current!.getContext("2d")!
      .drawImage(images.get(scene.background_url)!, 0, 0);
    return () => controller.current?.abort();
  }, []);
  async function start() {
    const c = (controller.current = new AbortController());
    fail("");
    set([]);
    snap({});
    status("Warming up");
    try {
      set(
        await run(
          scene,
          images,
          refs,
          canvas.current!,
          c.signal,
          status,
          (key, url) => snap((last) => ({ ...last, [key]: url })),
          n,
        ),
      );
    } catch (e) {
      if (!c.signal.aborted) fail((e as Error).message);
    } finally {
      status("");
    }
  }
  async function reference(id: string, url: string) {
    try {
      const img = await load(url);
      if (img.width !== scene.width || img.height !== scene.height)
        throw Error("Reference size mismatch.");
      labels((prev) => new Map(prev).set(id, img));
      fail("");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      if (url.startsWith("blob:")) URL.revokeObjectURL(url);
    }
  }
  return (
    <>
      <div className="workspace">
        <div className="card">
          <h3>{progress || "Collision geometry experiment"}</h3>
          <canvas
            ref={canvas}
            width={scene.width}
            height={scene.height}
            style={{ height: "auto", cursor: "default" }}
          />
          <p>
            All three shapes · Drop, off-center throw and 16-body stress test ·
            Fixed lab properties
          </p>
          {error && <p role="alert">{error}</p>}
        </div>
        <aside>
          <section>
            <h4>Reference masks</h4>
            <p>
              Upload independent binary PNGs for IoU. Leave blank to measure
              contact and runtime only.
            </p>
            {scene.objects.map((o) => (
              <label key={o.id}>
                {o.label} {refs.has(o.id) ? "✓" : ""}
                <input
                  disabled={!!progress}
                  type="file"
                  accept="image/png"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) reference(o.id, URL.createObjectURL(file));
                  }}
                />
              </label>
            ))}
            {scene.width === 960 &&
              scene.height === 600 &&
              scene.objects.every((o) =>
                ["Mug", "Book", "Star"].includes(o.label),
              ) && (
                <button
                  disabled={!!progress}
                  onClick={() =>
                    scene.objects.forEach((o) =>
                      reference(
                        o.id,
                        import.meta.env.BASE_URL + "ref-" + o.label + ".png",
                      ),
                    )
                  }
                >
                  Load example labels
                </button>
              )}
          </section>
          <section>
            <label>
              Repeats per condition
              <select
                disabled={!!progress}
                value={n}
                onChange={(e) => repeats(+e.target.value)}
              >
                <option value={1}>1 · Quick check</option>
                <option value={5}>5 · Full trial</option>
              </select>
            </label>
            {progress ? (
              <button
                className="primary"
                onClick={() => controller.current?.abort()}
              >
                Stop
              </button>
            ) : (
              <button className="primary" onClick={start}>
                Run trials
              </button>
            )}
            <p>Keep this tab visible. Download results before leaving.</p>
          </section>
        </aside>
      </div>
      {!!rows.length && <Summary rows={rows} />}
      {!!Object.keys(shots).length && (
        <div className="card">
          <h3>First floor contact</h3>
          <div className="actions">
            {Object.entries(shots).map(([k, url]) => (
              <a key={k} href={url} download={k + ".png"}>
                <img width="210" src={url} />
                <br />
                {k}
              </a>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
