import { copyFile, mkdir } from "node:fs/promises";
import { build } from "vite";

// Publish only the web app and its examples. Never copy user scenes or Python files.
await build({ mode: "pages", base: "/seg2sim/", publicDir: false });
for (const photo of [
  "pair",
  "source",
  "empty",
  "Mug",
  "Book",
  "Star",
  "ref-Mug",
  "ref-Book",
  "ref-Star",
]) {
  await copyFile(`public/${photo}.png`, `dist/${photo}.png`);
}
await mkdir("dist/hand", { recursive: true });
await copyFile(
  "public/hand/hand_landmarker.task",
  "dist/hand/hand_landmarker.task",
);
await copyFile("../docs/demo.mp4", "dist/demo.mp4");
