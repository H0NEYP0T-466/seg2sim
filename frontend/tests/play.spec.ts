declare const process: { env: Record<string, string | undefined> };
import { test, expect } from "@playwright/test";
test("two-photo sandbox", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") errors.push(m.text());
  });
  await page.goto("/");
  await expect(page.getByText("Paused")).toBeVisible({ timeout: 15000 });
  await page.waitForTimeout(800);
  await page.screenshot({ path: "/tmp/segplay.png" });
  const c = page.locator("canvas"),
    r = (await c.boundingBox())!;
  const start = await c.screenshot();
  await page.mouse.move(r.x + r.width * 0.32, r.y + r.height * 0.31);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.48, r.y + r.height * 0.22, {
    steps: 16,
  });
  await page.mouse.up();
  await expect(page.getByText("Playing")).toBeVisible();
  await page.keyboard.press("g");
  await expect(page.getByTitle("Reverse gravity")).toHaveClass(/active/);
  await page.waitForTimeout(450);
  expect((await c.screenshot()).equals(start)).toBe(false);
  await page.keyboard.press("r");
  await expect(page.getByText("Paused")).toBeVisible();
  await page.waitForTimeout(100);
  expect((await c.screenshot()).equals(start)).toBe(true);
  await page.reload();
  await expect(page.getByText("Paused")).toBeVisible();
  expect(errors).toEqual([]);
});
test("lab export", async ({ page }) => {
  test.setTimeout(420000);
  page.on("pageerror", (e) => console.error(e));
  await page.goto("/");
  await page.getByText("Paused").waitFor();
  await page.getByText("New scene").click();
  await page.getByText("Three-object lab").click();
  await page.getByText("Shape study").waitFor();
  await page.getByText("Experiment", { exact: true }).click();
  await page.getByText("Load example labels").click();
  await expect(page.locator("label").filter({ hasText: "✓" })).toHaveCount(3);
  if (!process.env.FULL) await page.locator("select").selectOption("1");
  await page.getByText("Run trials").click();
  await page.getByText("Download CSV").waitFor({ timeout: 390000 });
  const download = page.waitForEvent("download");
  await page.getByText("Download CSV").click();
  const file = await download;
  await file.saveAs(
    process.env.FULL ? "../docs/results.csv" : "test-results/check.csv",
  );
  await expect(page.locator("tbody tr")).toHaveCount(27);
  if (process.env.FULL) {
    for (const mode of ["box", "hull", "contour"]) {
      const shot = page.waitForEvent("download");
      await page.getByText("Mug-" + mode + "-throw", { exact: true }).click();
      await (await shot).saveAs("../docs/" + mode + ".png");
    }
  }
});
test("editor accepts differences, imported masks and single photo", async ({
  page,
}) => {
  test.setTimeout(90000);
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto("/");
  await page.getByText("Paused").waitFor();
  for (const pair of [true, false]) {
    await page.getByText("New scene").click();
    if (!pair) await page.locator("select").selectOption("single");
    await page.locator("[name=source]").setInputFiles("../fixtures/pair.png");
    if (pair)
      await page
        .locator("[name=background]")
        .setInputFiles("../fixtures/empty.png");
    await page.getByText("Preview photo").click();
    await page.getByText("Selection mode").waitFor();
    if (pair)
      await page.getByLabel("Segmentation method").selectOption("difference");
    const canvas = page.locator("canvas");
    for (const name of ["Mug", "Book"]) {
      if (pair) {
        const r = (await canvas.boundingBox())!;
        if (name === "Mug")
          await canvas.click({
            position: { x: r.width * 0.32, y: r.height * 0.3 },
          });
        else {
          await page.getByRole("button", { name: "Box", exact: true }).click();
          await page.mouse.move(r.x + r.width * 0.16, r.y + r.height * 0.65);
          await page.mouse.down();
          await page.mouse.move(r.x + r.width * 0.8, r.y + r.height * 0.9, {
            steps: 4,
          });
          await page.mouse.up();
        }
      } else
        await page
          .locator("input[type=file]")
          .setInputFiles("../fixtures/" + name + ".png");
      await page.getByLabel("Object name").fill(name);
      await page.getByText("Accept", { exact: true }).click();
    }
    await page.getByText("Prepare scene").click();
    await page.getByText("Paused").waitFor();
    await page.getByTitle("Preview clean background").click();
    await expect(page.locator(".badge")).toHaveText("Background");
    await page.getByTitle("Preview clean background").click();
    await page.setViewportSize({ width: 710, height: 950 });
    await page.keyboard.press("d");
    await expect(page.getByText("Outlines")).toHaveClass(/active/);
    await page.setViewportSize({ width: 1360, height: 900 });
  }
  await page.context().setOffline(true);
  // Compare the actual drawing buffer after resize, excluding hover states
  // of the floating toolbar and the playback status badge.
  const scene = page.getByLabel("Physics scene");
  const pixels = () =>
    scene.evaluate((el: HTMLCanvasElement) => el.toDataURL());
  await expect
    .poll(() =>
      scene.evaluate(
        (el: HTMLCanvasElement) =>
          el.width === Math.round(el.clientWidth * devicePixelRatio) &&
          el.height === Math.round(el.clientHeight * devicePixelRatio),
      ),
    )
    .toBe(true);
  const initial = await pixels();
  await page.getByText("Release all").click();
  await expect.poll(async () => (await pixels()) !== initial).toBe(true);
  await page.keyboard.press("Space");
  await expect(page.locator(".badge")).toHaveText("Paused");
  await page.keyboard.press("r");
  await expect.poll(async () => (await pixels()) === initial).toBe(true);
  expect(errors).toEqual([]);
});
test("capture first mug and book contact", async ({ page }) => {
  await page.goto("/");
  await page.getByText("Paused").waitFor();
  for (const mode of ["box", "hull", "contour"]) {
    await page.evaluate(async (mode) => {
      const moduleAt = (url: string) => import(url);
      const { World } = await moduleAt("/src/world.ts");
      const { assets } = await moduleAt("/src/api.ts");
      const { paint } = await moduleAt("/src/canvas.ts");
      const scene = await (
        await fetch("/api/scenes/" + location.hash.slice(1))
      ).json();
      const images = await assets(scene);
      const w = new World(scene.manifest, mode);
      w.releaseAll();
      for (let i = 0; i < 140; i++) {
        w.step();
        if (
          w.engine.pairs.list.some(
            (p: {
              isActive: boolean;
              bodyA: { isStatic: boolean };
              bodyB: { isStatic: boolean };
            }) => p.isActive && !p.bodyA.isStatic && !p.bodyB.isStatic,
          )
        ) {
          const canvas = document.createElement("canvas");
          canvas.width = 960;
          canvas.height = 600;
          paint(canvas.getContext("2d"), w, images, true);
          const close = document.createElement("canvas");
          close.width = 600;
          close.height = 210;
          close
            .getContext("2d")!
            .drawImage(canvas, 180, 440, 360, 126, 0, 0, 600, 210);
          document.body.replaceChildren(close);
          w.dispose();
          return;
        }
      }
      throw Error("No contact");
    }, mode);
    await page.locator("canvas").screenshot({
      path:
        (process.env.CONTACT ? "../docs/" : "test-results/") +
        "contact-" +
        mode +
        ".png",
    });
  }
});

test("default SAM 2 Base Plus selects two objects on a fresh upload", async ({
  page,
}) => {
  test.skip(
    process.env.TEST_SAM !== "1",
    "Requires original SAM 2 Base Plus weights",
  );
  test.setTimeout(240000);
  await page.goto("/");
  await page.getByText("Paused").waitFor();
  await page.getByText("New scene").click();
  await page.locator("[name=source]").setInputFiles("../fixtures/pair.png");
  await page
    .locator("[name=background]")
    .setInputFiles("../fixtures/empty.png");
  await page.getByText("Preview photo").click();
  await expect(page.getByLabel("Segmentation method")).toHaveValue("sam2", {
    timeout: 15000,
  });
  const c = page.locator("canvas");
  const r = (await c.boundingBox())!;
  for (const label of ["Mug", "Book"]) {
    const response = page.waitForResponse(
      (res) => res.url().endsWith("/masks?method=sam2"),
      { timeout: 160000 },
    );
    const x = (u: number) => r.x + (r.width * u) / 960;
    const y = (v: number) => r.y + (r.height * v) / 600;
    if (label === "Mug") {
      await page.mouse.click(x(280.5), y(160.5));
    } else {
      await page.getByRole("button", { name: "Box", exact: true }).click();
      await page.mouse.move(x(202.5), y(415.5));
      await page.mouse.down();
      await page.mouse.move(x(684.5), y(504.5), { steps: 4 });
      await page.mouse.up();
    }
    const res = await response;
    expect(res.status(), await res.text()).toBe(200);
    expect((await res.json()).cached).toBe(false);
    if (label === "Mug") {
      const multi = page.waitForResponse(
        (res) =>
          res.url().endsWith("/masks?method=sam2") &&
          res.request().postDataJSON().points?.length === 3,
      );
      await page.mouse.click(x(370.5), y(226.5));
      await page.keyboard.down("Shift");
      await page.mouse.click(x(400.5), y(460.5));
      await page.keyboard.up("Shift");
      const prediction = await multi;
      expect(prediction.ok(), await prediction.text()).toBe(true);
      expect(
        prediction
          .request()
          .postDataJSON()
          .points.map((p: { label: number }) => p.label),
      ).toEqual([1, 1, 0]);
      await page.screenshot({
        path: "test-results/points.png",
        fullPage: true,
      });
      await page.getByRole("button", { name: "Mask", exact: true }).click();
      const refined = page.waitForResponse((r) =>
        r.url().endsWith("/masks?method=sam2"),
      );
      await page.getByText("Refine preview").click();
      const answer = await refined;
      expect(answer.status(), await answer.text()).toBe(200);
      expect(answer.request().postDataJSON().type).toBe("mask");
      await page.getByRole("button", { name: "Point", exact: true }).click();
    }
    await page.getByLabel("Object name").fill(label);
    await page.getByText("Accept", { exact: true }).click();
  }
  await page.getByText("Prepare scene").click();
  await expect(page.getByText("Paused")).toBeVisible({ timeout: 15000 });
  await expect(page.locator(".row")).toHaveCount(2);
  expect(await (await page.request.get("/api/models")).json()).toEqual({
    sam: false,
    sam2: true,
    sam2_tiny: false,
  });
});

test("Tiny lazy selection and mask refinement", async ({ page }) => {
  test.skip(
    process.env.TEST_SAM !== "1",
    "Requires SAM 2.1 Tiny and SAM 1 checkpoints",
  );
  test.setTimeout(220000);
  const loads: string[] = [];
  page.on("request", (req) => {
    if (req.url().endsWith("/load")) loads.push(req.url());
  });
  await page.goto("/");
  await page.getByText("Paused").waitFor();
  await page.getByText("Edit masks").click();
  await page.getByRole("button", { name: "Mask", exact: true }).click();
  expect(loads).toEqual([]);
  const selected = page.waitForResponse(
    (r) => r.url().endsWith("/models/sam2_tiny/load"),
    { timeout: 90000 },
  );
  await page.getByLabel("Segmentation method").selectOption("sam2_tiny");
  const response = await selected;
  expect(response.status(), await response.text()).toBe(200);
  expect((await response.json()).model).toBe("sam2.1_hiera_tiny");
  expect(await (await page.request.get("/api/models")).json()).toEqual({
    sam: false,
    sam2: false,
    sam2_tiny: true,
  });
  const brush = page.getByLabel("Mask brush");
  const r = (await brush.boundingBox())!;
  await page.mouse.move(r.x + r.width * 0.23, r.y + r.height * 0.76);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.69, r.y + r.height * 0.76, {
    steps: 10,
  });
  await page.mouse.up();
  await expect(page.getByRole("button", { name: "Refine mask" })).toBeEnabled();
  const painted = page.waitForResponse(
    (r) => r.url().endsWith("/masks?method=sam2_tiny"),
    { timeout: 100000 },
  );
  await page.getByRole("button", { name: "Refine mask" }).click();
  const result = await painted;
  expect(result.status(), await result.text()).toBe(200);
  await expect(page.getByText("Refine preview")).toBeVisible();
  await page.screenshot({ path: "test-results/brush.png", fullPage: true });
  await page.getByText("Cancel", { exact: true }).click();
  await page.getByRole("button", { name: "Clear", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Refine mask" }),
  ).toBeDisabled();
  const mask = page.waitForResponse(
    (r) => r.url().endsWith("/masks?method=sam2_tiny"),
    { timeout: 100000 },
  );
  await page.locator("input[type=file]").setInputFiles("../fixtures/Mug.png");
  const res = await mask;
  expect(res.status(), await res.text()).toBe(200);
  expect(res.request().postDataJSON().type).toEqual("mask");
  await expect(page.getByText("Refine preview")).toBeVisible();
  expect(loads.length).toBe(1);
  const switched = page.waitForResponse(
    (r) => r.url().endsWith("/models/sam/load"),
    { timeout: 90000 },
  );
  await page.getByLabel("Segmentation method").selectOption("sam");
  expect((await switched).ok()).toBe(true);
  expect(await (await page.request.get("/api/models")).json()).toEqual({
    sam: true,
    sam2_tiny: false,
    sam2: false,
  });
});

test("multi-point editing, region review and compound preparation", async ({
  page,
}) => {
  test.setTimeout(120000);
  await page.goto("/");
  await page.getByText("Paused").waitFor();
  await page.getByText("New scene").click();
  await page.locator("[name=source]").setInputFiles("../fixtures/pair.png");
  await page
    .locator("[name=background]")
    .setInputFiles("../fixtures/empty.png");
  await page.getByText("Preview photo").click();
  await page.getByLabel("Segmentation method").selectOption("difference");
  const c = page.locator(".preview canvas");
  const r = (await c.boundingBox())!;
  const click = (x: number, y: number) =>
    c.click({ position: { x: (x * r.width) / 960, y: (y * r.height) / 600 } });
  const accept = page.getByRole("button", { name: "Accept", exact: true });
  await click(270, 170);
  await click(370, 200);
  await click(420, 450);
  await expect(accept).toBeEnabled({ timeout: 15000 });
  await expect(page.locator(".promptDot")).toHaveCount(3);
  await expect(page.locator(".regionList input:checked")).toHaveCount(2);
  await page.getByRole("button", { name: "Undo" }).click();
  await expect(page.locator(".promptDot")).toHaveCount(2);
  await expect(accept).toBeEnabled();
  await page.getByText("Clear points").click();
  await expect(page.locator(".promptDot")).toHaveCount(0);
  await click(270, 170);
  await page.getByRole("button", { name: /Exclude/ }).click();
  await click(420, 450);
  await expect(accept).toBeEnabled();
  await expect(page.locator(".negative")).toHaveCount(1);
  await page.getByText("Cancel").click();
  await page.getByRole("button", { name: "Box", exact: true }).click();
  await page.mouse.move(r.x + 20, r.y + 40);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.85, r.y + r.height * 0.94, {
    steps: 5,
  });
  await page.mouse.up();
  const choices = page.locator(".regionList input");
  await expect(choices).toHaveCount(2);
  await expect(choices.nth(0)).toBeChecked();
  await expect(choices.nth(1)).not.toBeChecked();
  await page.screenshot({ path: "test-results/regions.png", fullPage: true });
  await choices.first().uncheck();
  await expect(accept).toBeDisabled();
  await page.getByText("Keep all").click();
  await page.getByLabel("Object name").fill("Joined");
  await accept.click();
  await page.getByText("Joined").waitFor();
  const prepared = page.waitForResponse((res) =>
    res.url().endsWith("/prepare"),
  );
  await page.getByText("Prepare scene").click();
  const scene = await (await prepared).json();
  expect(scene.objects).toHaveLength(1);
  expect(scene.objects[0].extra_shapes).toHaveLength(1);
  await page.getByText("Paused").waitFor();
  await page.reload();
  await page.getByText("Paused").waitFor();
  await expect(page.locator(".row")).toHaveCount(1);
});

test("zero gravity places one object and keeps the other locked", async ({
  page,
}) => {
  await page.goto("/");
  await page.getByText("Paused").waitFor();
  await page.getByTitle("Toggle gravity (F)").click();
  const c = page.getByLabel("Physics scene");
  const r = (await c.boundingBox())!;
  const start = await c.screenshot();
  await page.mouse.move(r.x + r.width * 0.32, r.y + r.height * 0.31);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 1.4, r.y - 100, { steps: 8 });
  await page.mouse.up();
  const placed = await c.screenshot();
  expect(placed.equals(start)).toBe(false);
  await page.waitForTimeout(400);
  expect((await c.screenshot()).equals(placed)).toBe(true);
  await page.keyboard.press("f");
  await expect(page.getByLabel("Free", { exact: true })).toHaveCount(1);
  await expect(page.getByLabel("Fixed", { exact: true })).toHaveCount(1);
  await page.waitForTimeout(500);
  expect((await c.screenshot()).equals(placed)).toBe(false);
  await page.keyboard.press("r");
  await expect(page.getByLabel("Fixed", { exact: true })).toHaveCount(2);
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/tmp/seg2phone.png", fullPage: true });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
