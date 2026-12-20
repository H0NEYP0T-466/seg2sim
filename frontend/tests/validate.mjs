import { readFileSync } from "node:fs";
import { validateBytes } from "gltf-validator";
import { strict as assert } from "node:assert";
for (const [name, count] of [
  ["mug", 1],
  ["playground", 2],
]) {
  const bytes = readFileSync("test-results/" + name + ".glb");
  const report = await validateBytes(new Uint8Array(bytes));
  console.log(name, report.issues);
  assert.equal(report.issues.numErrors, 0);
  const json = JSON.parse(
    bytes.toString("utf8", 20, 20 + bytes.readUInt32LE(12)),
  );
  assert.equal(json.meshes.length, count);
  assert.equal(json.images.length, count);
  assert(json.images.every((im) => im.bufferView != null && !im.uri));
  assert(json.meshes.every((mesh) => mesh.primitives.length >= 2));
}
