import { Lab } from "./Lab";
import { Edit, Create } from "./Edit";
import { lazy, Suspense, StrictMode, useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import {
  Boxes,
  Plus,
  Proportions,
  Layers,
  FlaskConical,
  Box,
  Orbit,
  LoaderCircle,
} from "lucide-react";
import { api, assets, fixture, type Scene } from "./api";
import { Sandbox, type Images } from "./Play";
import "@fontsource-variable/inter/wght.css";
import "./style.css";
const Studio = lazy(() => import("./Studio"));
const hosted = import.meta.env.MODE === "pages";
const example = (star: boolean) =>
  import("./pages").then(({ sample }) => sample(star));
let initial: Promise<Scene>;
function App() {
  const [scene, set] = useState<Scene>(),
    [images, cache] = useState<Images>(),
    [busy, wait] = useState("Loading scene"),
    [error, fail] = useState("");
  const [view, show] = useState("sandbox");
  async function open(task: Promise<Scene>, title: string) {
    wait("Preparing scene");
    fail("");
    try {
      const s = await task;
      const pics = await assets(s);
      history.replaceState(null, "", "#" + s.id);
      if (!hosted) localStorage.setItem(s.id, title);
      cache(pics);
      set(s);
      show(s.manifest ? "sandbox" : "edit");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait("");
    }
  }
  useEffect(() => {
    if (hosted) {
      const star = location.hash === "#lab";
      initial ??= example(star);
      void open(initial, star ? "Shape study" : "Desktop study");
      return;
    }
    const id = location.hash.slice(1);
    if (id && !/^[a-f0-9]{32}$/.test(id)) {
      fail("Invalid scene ID. Load an example.");
      wait("");
      return;
    }
    initial ??= id ? api<Scene>("/" + id) : fixture();
    void open(initial, localStorage.getItem(id) || "Desktop study");
  }, []);
  const m = scene?.manifest;
  return (
    <>
      <header>
        <nav>
          <strong>
            <Boxes />
            Seg2Sim
          </strong>
          {m && (
            <div className="tabs">
              {["Sandbox", "3D Studio", "Experiment"].map((s, i) => (
                <button
                  key={s}
                  className={view === s.toLowerCase() ? "current" : ""}
                  onClick={() => show(s.toLowerCase())}
                >
                  {i === 2 ? <FlaskConical /> : i === 1 ? <Orbit /> : <Box />}
                  {s}
                </button>
              ))}
            </div>
          )}
          {hosted ? (
            <div className="demo-links">
              <a href={import.meta.env.BASE_URL + "demo.mp4"}>Watch demo</a>
              <a href="https://github.com/H0NEYP0T-466/seg2sim#installation">
                Run locally
              </a>
            </div>
          ) : (
            <button className="dark" onClick={() => show("new")}>
              <Plus />
              New scene
            </button>
          )}
        </nav>
      </header>
      <main>
        {busy && (
          <div className="loading">
            <LoaderCircle />
            {busy}…
          </div>
        )}
        {error && (
          <p role="alert">
            {error}{" "}
            <button
              onClick={() =>
                open(hosted ? example(false) : fixture(), "Desktop study")
              }
            >
              Load example
            </button>
          </p>
        )}
        {view === "new" && <Create open={open} />}
        {view !== "new" && scene && images && (
          <>
            <div className="title">
              <h1>
                {hosted ? "Interactive demo" : localStorage.getItem(scene.id)}
              </h1>
              {hosted && (
                <select
                  aria-label="Example scene"
                  value={scene.id}
                  onChange={(event) => {
                    const star = event.target.value === "lab";
                    void open(
                      example(star),
                      star ? "Shape study" : "Desktop study",
                    );
                  }}
                >
                  <option value="desk">Mug &amp; book</option>
                  <option value="lab">Three-object lab</option>
                </select>
              )}
              <span>
                <Proportions /> {scene.width} × {scene.height} px
              </span>
              <span>
                <Layers />{" "}
                {scene.mode === "pair" ? "Two photos" : "Single photo"}
              </span>
            </div>
            {view === "3d studio" && m && (
              <Suspense
                fallback={
                  <div className="loading">
                    <LoaderCircle />
                    Building models…
                  </div>
                }
              >
                <Studio
                  key={m.id}
                  scene={m}
                  images={images}
                  edit={hosted ? undefined : () => show("edit")}
                />
              </Suspense>
            )}
            {view === "experiment" && m && <Lab scene={m} images={images} />}
            {view === "edit" && <Edit s={scene} open={open} />}
            {view === "sandbox" && m && (
              <Sandbox
                key={m.id}
                scene={m}
                images={images}
                original={scene.preview_url}
                edit={hosted ? undefined : () => show("edit")}
              />
            )}
          </>
        )}
      </main>
    </>
  );
}
createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
