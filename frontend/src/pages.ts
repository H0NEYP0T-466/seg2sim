// Reuse the measured fixture polygons without a hosted image-processing API.
import geometry from "../tests/scene.json";
import { load, type Scene } from "./api";
import type { Manifest } from "./world";

export async function sample(star: boolean): Promise<Scene> {
  const base = import.meta.env.BASE_URL;
  const id = star ? "lab" : "desk";
  const preview_url = base + (star ? "source.png" : "pair.png");
  const photo = await load(preview_url);
  const manifest: Manifest = {
    ...geometry,
    objects: geometry.objects.map(
      ({ crop, centroid, pivot, shapes, ...item }) => ({
        ...item,
        crop: [crop[0], crop[1], crop[2], crop[3]],
        centroid: [centroid[0], centroid[1]],
        pivot: [pivot[0], pivot[1]],
        shapes: Object.fromEntries(
          Object.entries(shapes).map(([mode, vertices]) => [
            mode,
            vertices.map(([x, y]): [number, number] => [x, y]),
          ]),
        ),
        extra_shapes: [],
      }),
    ),
  };
  manifest.id = id;
  manifest.background_url = base + "empty.png";
  if (!star)
    manifest.objects = manifest.objects.filter((o) => o.label !== "Star");
  await Promise.all(
    manifest.objects.map(async (item) => {
      item.mask_url = base + item.label + ".png";
      const mask = await load(item.mask_url);
      const [x, y, width, height] = item.crop;
      const canvas = document.createElement("canvas");
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext("2d")!;
      ctx.drawImage(mask, -x, -y);
      const alpha = ctx.getImageData(0, 0, width, height).data;
      ctx.drawImage(photo, -x, -y);
      const pixels = ctx.getImageData(0, 0, width, height);
      for (let i = 0; i < alpha.length; i += 4) pixels.data[i + 3] = alpha[i];
      ctx.putImageData(pixels, 0, 0);
      item.sprite_url = canvas.toDataURL();
    }),
  );
  return {
    id,
    width: manifest.width,
    height: manifest.height,
    mode: "pair",
    preview_url,
    manifest,
  };
}
