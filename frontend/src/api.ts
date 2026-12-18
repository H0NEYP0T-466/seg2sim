import type { components } from "./schema";
import type { Manifest } from "./world";
type Types = components["schemas"];
export type Scene = Types["Scene"];
export type Mask = Types["Candidate"] & { label: string };
export async function api<T>(
  path: string,
  data?: FormData | object,
): Promise<T> {
  const r = await fetch(
    "/api/scenes" + path,
    !data
      ? {}
      : data instanceof FormData
        ? { method: "POST", body: data }
        : {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(data),
          },
  );
  if (!r.ok) {
    const msg = (await r.json().catch(() => ({}))).detail;
    throw Error(
      typeof msg === "string"
        ? msg
        : msg?.[0]?.msg || "Check the local API and try again.",
    );
  }
  return r.json();
}
export async function load(url: string) {
  const img = new Image();
  img.src = url;
  await img.decode();
  return img;
}
export async function assets(s: Scene) {
  const m = s.manifest;
  const urls = [
    s.preview_url,
    ...(m
      ? [
          m.background_url,
          ...m.objects.flatMap((o) => [o.sprite_url, o.mask_url]),
        ]
      : []),
  ];
  return new Map(
    await Promise.all(urls.map(async (url) => [url, await load(url)] as const)),
  );
}
export function prepare(s: Scene, masks: Mask[], eps: number) {
  return api<Manifest>("/" + s.id + "/prepare", {
    objects: masks.map(({ label, mask_id }) => ({ label, mask_id })),
    epsilon_ratio: eps,
  });
}
export async function fixture(names = ["Mug", "Book"]) {
  const file = async (name: string) =>
    new File([await (await fetch("/" + name + ".png")).blob()], name + ".png", {
      type: "image/png",
    });
  const f = new FormData();
  f.append("mode", "pair");
  f.append("source", await file(names.length === 3 ? "source" : "pair"));
  f.append("background", await file("empty"));
  const s = await api<Scene>("", f);
  const masks = await Promise.all(
    names.map(async (label) => {
      const form = new FormData();
      form.append("mask", await file(label));
      return {
        ...(await api<Types["Candidate"]>("/" + s.id + "/masks/import", form)),
        label,
      };
    }),
  );
  s.manifest = await prepare(s, masks, 0.01);
  return s;
}
