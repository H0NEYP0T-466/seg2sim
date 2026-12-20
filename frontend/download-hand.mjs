import { createHash } from "node:crypto";
import { mkdir, readFile, rename, writeFile } from "node:fs/promises";

const url =
  "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const expected =
  "fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1";
const dir = new URL("./public/hand/", import.meta.url);
const model = new URL("hand_landmarker.task", dir);
const temporary = new URL("hand_landmarker.task.part", dir);
const valid = (buffer) =>
  createHash("sha256").update(buffer).digest("hex") === expected;

await mkdir(dir, { recursive: true });
const installed = await readFile(model).catch((error) => {
  if (error.code !== "ENOENT") throw error;
});
if (!installed || !valid(installed)) {
  console.log("Downloading the MediaPipe Hand Landmarker model…");
  const response = await fetch(url);
  if (!response.ok)
    throw Error("Model download failed (" + response.status + ")");
  const data = Buffer.from(await response.arrayBuffer());
  if (!valid(data))
    throw Error("The downloaded hand model has an unexpected checksum.");
  await writeFile(temporary, data);
  await rename(temporary, model);
}
console.log("Verified", model.pathname);
