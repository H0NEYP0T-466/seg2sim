import * as T from "three";
import { contours } from "d3-contour";
import simplify from "simplify-js";
import type { Item, Manifest } from "./world";
import type { Images } from "./Play";

export type Tool = "Move" | "Rotate" | "Zoom";
export type Pose = {
  x: number;
  y: number;
  pitch: number;
  yaw: number;
  roll: number;
  zoom: number;
  depth: number;
};
export function initialPose(i: number, count: number): Pose {
  const cols = Math.min(count, Math.ceil(Math.sqrt(count * 1.4)));
  const rows = Math.ceil(count / cols);
  const row = Math.floor(i / cols);
  const n = Math.min(cols, count - row * cols);
  return {
    x: (((i % cols) + 0.5) / n - 0.5) * 0.88,
    y: ((row + 0.5) / rows - 0.5) * 0.8,
    pitch: 0.15,
    yaw: -0.37,
    roll: 0,
    zoom: 1,
    depth: 0.2,
  };
}
export function clamp(value: number, min: number, max: number) {
  return Math.max(min, Math.min(value, max));
}
export function transform(
  p: Pose,
  tool: Tool,
  dx: number,
  dy: number,
  scale = 1,
  twist = 0,
): Pose {
  return {
    ...p,
    x: clamp(p.x + (tool === "Move" ? dx : 0), -0.4, 0.4),
    y: clamp(p.y + (tool === "Move" ? dy : 0), -0.38, 0.38),
    pitch: p.pitch + (tool === "Rotate" ? dy * 5 : 0),
    yaw: p.yaw + (tool === "Rotate" ? dx * 6 : 0),
    zoom: clamp(
      p.zoom * scale * (tool === "Zoom" ? Math.exp(-dy * 3) : 1),
      0.22,
      3,
    ),
    roll: p.roll - twist,
  };
}

// Trace the sprite alpha independently of the coarser 2D collision shape.
// Coordinates are normalized so the longer dimension spans one scene unit.
function solid(item: Item, image: HTMLImageElement) {
  const canvas = document.createElement("canvas");
  const ratio = Math.min(
    1,
    1536 / Math.max(image.naturalWidth, image.naturalHeight),
  );
  const w = (canvas.width = Math.max(
    1,
    Math.round(image.naturalWidth * ratio),
  ));
  const h = (canvas.height = Math.max(
    1,
    Math.round(image.naturalHeight * ratio),
  ));
  const size = Math.max(w, h);
  const ctx = canvas.getContext("2d")!;
  ctx.drawImage(image, 0, 0, w, h);
  const rgba = ctx.getImageData(0, 0, w, h).data;
  const alpha = new Array<number>(w * h);
  let r = 0,
    g = 0,
    b = 0,
    n = 0;
  for (let i = 0; i < alpha.length; i++) {
    alpha[i] = rgba[4 * i + 3];
    if (alpha[i] >= 128) {
      r += rgba[4 * i];
      g += rgba[4 * i + 1];
      b += rgba[4 * i + 2];
      n++;
    }
  }
  const polygons = contours().size([w, h]).contour(alpha, 127.5).coordinates;
  const shapes: T.Shape[] = [];
  function loop(ring: number[][]) {
    const raw = ring.map(([x, y]) => ({ x, y }));
    let nodes = simplify(raw, Math.min(1, size / 450), true);
    if (nodes.length < 4) nodes = raw;
    return nodes
      .slice(0, -1)
      .map(({ x, y }) => new T.Vector2((x - w / 2) / size, (h / 2 - y) / size));
  }
  for (const [outer, ...holes] of polygons) {
    const shape = new T.Shape(loop(outer));
    shape.holes = holes.map((hole) => new T.Path(loop(hole)));
    shapes.push(shape);
  }
  if (!shapes.length || !n)
    throw Error("No visible pixels for " + item.label + ". Try a larger mask.");
  const geometry = new T.ExtrudeGeometry(shapes, {
    depth: 1,
    bevelEnabled: false,
    steps: 1,
  });
  geometry.translate(0, 0, -0.5);
  const { position, uv } = geometry.attributes;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(
      i,
      0.5 + (position.getX(i) * size) / w,
      0.5 + (position.getY(i) * size) / h,
    );
  }
  const texture = new T.CanvasTexture(canvas);
  texture.colorSpace = T.SRGBColorSpace;
  const edgeColor = new T.Color().setRGB(
    r / n / 255,
    g / n / 255,
    b / n / 255,
    T.SRGBColorSpace,
  );
  const mesh = new T.Mesh(geometry, [
    new T.MeshStandardMaterial({ map: texture, roughness: 0.76 }),
    new T.MeshStandardMaterial({ color: edgeColor, roughness: 0.56 }),
  ]);
  mesh.name = item.label;
  mesh.castShadow = true;
  return mesh;
}
export const backgrounds = {
  Graphite: { grid: 0x545663, bg: 0x191a20 },
  Blueprint: { grid: 0x5c86b6, bg: 0x173660 },
  Porcelain: { grid: 0xb8bac4, bg: 0xf3f4f5 },
};
export type Background = keyof typeof backgrounds;
export class Stage {
  private renderer?: T.WebGLRenderer;
  private world = new T.Scene();
  private camera = new T.PerspectiveCamera(32, 1, 0.1, 60);
  private grid = new T.GridHelper(36, 72);
  private ground = new T.Mesh(
    new T.PlaneGeometry(36, 36),
    new T.ShadowMaterial({ opacity: 0.33 }),
  );
  private models: ReturnType<typeof solid>[] = [];
  private observer: ResizeObserver;
  private index = 0;
  private poses: Pose[] = [];
  private all = false;
  get supported() {
    return !!this.renderer;
  }
  constructor(
    private canvas: HTMLCanvasElement,
    scene: Manifest,
    images: Images,
  ) {
    this.models = scene.objects.map((o) => solid(o, images.get(o.sprite_url)!));
    const gl = canvas.getContext("webgl2", { alpha: true, antialias: true });
    if (gl) {
      this.renderer = new T.WebGLRenderer({
        canvas,
        context: gl,
        alpha: true,
        antialias: true,
      });
      this.renderer.shadowMap.enabled = true;
      this.renderer.setPixelRatio(Math.min(2, window.devicePixelRatio));
    }
    this.camera.position.z = 7;
    const key = new T.DirectionalLight(0xfff7ee, 2.1);
    key.position.set(3, 6, 5);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.normalBias = 0.012;
    const rim = new T.DirectionalLight(0xc4d7ff, 1.6);
    rim.position.set(-4, 1, -4);
    this.ground.rotation.x = -Math.PI / 2;
    this.ground.position.y = -1.72;
    this.ground.receiveShadow = true;
    this.grid.position.y = -1.715;
    this.grid.material.transparent = true;
    this.grid.material.opacity = 0.32;
    this.grid.geometry.deleteAttribute("color");
    this.grid.material.vertexColors = false;
    this.world.add(
      new T.HemisphereLight(0xffffff, 0xd7d9ef, 1.65),
      key,
      rim,
      this.ground,
      this.grid,
      ...this.models,
    );
    this.observer = new ResizeObserver(() => this.render());
    this.observer.observe(canvas);
  }
  update(poses: Pose[], index: number, all: boolean, background: Background) {
    this.poses = poses;
    this.index = index;
    this.all = all;
    const theme = backgrounds[background];
    this.grid.material.color.setHex(theme.grid);
    this.world.fog = new T.Fog(theme.bg, 7.3, 15);
    this.render();
  }
  private render() {
    const w = this.canvas.clientWidth,
      h = this.canvas.clientHeight;
    if (!w || !h || !this.poses.length) return;
    const aspect = w / h;
    this.camera.aspect = aspect;
    this.camera.updateProjectionMatrix();
    if (this.renderer) {
      const dpr = this.renderer.getPixelRatio();
      if (
        this.canvas.width !== Math.floor(w * dpr) ||
        this.canvas.height !== Math.floor(h * dpr)
      )
        this.renderer.setSize(w, h, false);
    }
    const height =
      2 * this.camera.position.z * Math.tan((this.camera.fov * Math.PI) / 360);
    const count = this.all ? this.models.length : 1;
    const columns = Math.ceil(Math.sqrt(count * 1.4));
    const rows = Math.ceil(count / columns);
    const span =
      count === 1
        ? Math.min(aspect, 1) * 0.65
        : Math.min(aspect / columns, 1 / rows) * 0.66;
    this.models.forEach((m, i) => {
      const p = this.poses[i];
      m.visible = this.all || i === this.index;
      const s = span * height * p.zoom;
      m.position.set(p.x * height * aspect, -p.y * height, 0);
      m.rotation.set(p.pitch, p.yaw, p.roll, "ZXY");
      m.scale.set(s, s, s * p.depth);
      m.updateMatrixWorld();
    });
    this.renderer?.render(this.world, this.camera);
  }
  hit(x: number, y: number) {
    const ray = new T.Raycaster();
    ray.setFromCamera(new T.Vector2(x * 2 - 1, 1 - y * 2), this.camera);
    const hit = ray.intersectObjects(
      this.models.filter((m) => m.visible),
      false,
    )[0];
    return hit ? this.models.findIndex((m) => m === hit.object) : -1;
  }
  async download(all: boolean) {
    const objects = this.models
      .filter((_, i) => all || i === this.index)
      .map((m) => m.clone());
    if (!all) objects[0].position.set(0, 0, 0);
    const { GLTFExporter } =
      await import("three/addons/exporters/GLTFExporter.js");
    const bytes = await new GLTFExporter().parseAsync(objects, {
      binary: true,
    });
    if (!(bytes instanceof ArrayBuffer))
      throw Error("Could not encode binary glTF.");
    const link = document.createElement("a");
    link.href = URL.createObjectURL(
      new Blob([bytes], { type: "model/gltf-binary" }),
    );
    link.download =
      (all ? "Seg2Sim-scene" : objects[0].name.replace(/[^\w -]+/g, "_")) +
      ".glb";
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 30000);
  }
  dispose() {
    this.observer.disconnect();
    for (const m of this.models) {
      m.geometry.dispose();
      m.material.forEach((mat) => {
        mat.map?.dispose();
        mat.dispose();
      });
    }
    this.grid.dispose();
    this.ground.geometry.dispose();
    this.ground.material.dispose();
    this.world.traverse((o) => {
      if (o instanceof T.DirectionalLight) o.shadow.dispose();
    });
    this.renderer?.dispose();
  }
}
