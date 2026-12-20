import { test, expect, type Page } from "@playwright/test";
declare const process: { env: Record<string, string | undefined> };
async function studio(page: Page) {
  page.on("pageerror", (e) => console.error(e));
  page.on("console", (m) => {
    if (m.type() === "error") console.error(m.text().slice(-500));
  });
  await page.goto("/");
  await page.getByText("3D Studio", { exact: true }).click();
  await expect(page.getByLabel("3D viewport")).toBeVisible();
}
test("3D viewer, transforms, playground and portable model downloads", async ({
  page,
}) => {
  test.setTimeout(75000);
  await studio(page);
  const view = page.getByLabel("3D viewport");
  await page.waitForTimeout(600);
  await expect(page.locator(".noGL")).toHaveCount(0);
  await page.screenshot({ path: "/tmp/segstudio.png", fullPage: true });
  const before = await view.screenshot(),
    r = (await view.boundingBox())!;
  await page.mouse.move(r.x + r.width / 2, r.y + r.height / 2);
  await page.mouse.down();
  await page.mouse.move(r.x + r.width * 0.68, r.y + r.height * 0.58, {
    steps: 6,
  });
  await page.mouse.up();
  expect((await view.screenshot()).equals(before)).toBe(false);
  await page.mouse.wheel(0, -150);
  await expect(page.locator(".poseRead")).not.toContainText("100%");
  await page.getByText("Download GLB").click({ trial: true });
  const download = async (name: string, file: string) => {
    const task = page.waitForEvent("download");
    await page.getByText(name, { exact: true }).click();
    await (await task).saveAs("test-results/" + file + ".glb");
  };
  await download("Download GLB", "mug");
  await page.getByText("Playground", { exact: true }).click();
  await page.getByLabel("Environment").selectOption("Blueprint");
  await page.screenshot({ path: "/tmp/segstage.png", fullPage: true });
  await download("Export scene GLB", "playground");
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/tmp/segphone.png", fullPage: true });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
});
test("camera denial leaves the controls usable", async ({ page }) => {
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      throw new DOMException("blocked", "NotAllowedError");
    };
  });
  await studio(page);
  await page.getByText("Hand controls").click();
  await expect(page.getByRole("alert")).toContainText("denied");
  await expect(page.getByText("Download GLB")).toBeEnabled();
});
async function simulatedCamera(page: Page, photo: string) {
  await page.route("**/sample.jpg", (route) =>
    route.fulfill({ path: photo, contentType: "image/jpeg" }),
  );
  await page.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const image = new Image();
      image.src = "/sample.jpg";
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = image.width;
      canvas.height = image.height;
      const stream = canvas.captureStream(15);
      let offset = 0;
      const timer = setInterval(() => {
        if (!stream.active) {
          clearInterval(timer);
          document.body.dataset.camera = "off";
          return;
        }
        if (document.body.dataset.slide)
          offset = Math.min(offset + 3, image.width * 0.08);
        const ctx = canvas.getContext("2d")!;
        ctx.fillStyle = "#555";
        ctx.fillRect(0, 0, canvas.width, canvas.height);
        ctx.drawImage(image, offset, 0);
      }, 70);
      return stream;
    };
  });
  await studio(page);
  await expect(page.locator("video")).toHaveCount(0);
  await page.getByText("Hand controls").click();
}
test("open hands stay released and the local camera stops", async ({
  page,
}) => {
  test.skip(!process.env.HAND_PHOTO);
  test.setTimeout(60000);
  await simulatedCamera(page, process.env.HAND_PHOTO!);
  await expect(page.locator(".feed [role=status]")).toHaveText(
    "Ready to pinch",
    { timeout: 25000 },
  );
  await page.getByText("Stop camera").click();
  await expect(page.locator("body")).toHaveAttribute("data-camera", "off");
});
test("touching fingertips engage the pinch and sensitivity is remembered", async ({
  page,
}) => {
  test.skip(!process.env.PINCH_PHOTO);
  test.setTimeout(60000);
  await simulatedCamera(page, process.env.PINCH_PHOTO!);
  await expect(page.locator(".feed [role=status]")).toHaveText("Pinching", {
    timeout: 25000,
  });
  // Slide the actual camera image to the right. The mirrored preview should
  // rotate the model left, with enough movement to rule out small jitter.
  const yaw = () =>
    page
      .locator(".poseRead")
      .evaluate((el) => Number(el.textContent?.match(/(-?\d+)°/)?.[1]));
  const start = await yaw();
  await page.evaluate(() => {
    document.body.dataset.slide = "yes";
  });
  await expect.poll(yaw, { timeout: 12000 }).toBeLessThan(start - 10);
  await expect(page.locator(".feed [role=status]")).toHaveText("Pinching");
  const slider = page.getByRole("slider", { name: "Pinch sensitivity" });
  await expect(slider).toHaveValue("50");
  await slider.press("ArrowRight");
  await expect(slider).toHaveValue("55");
  await page.screenshot({ path: "/tmp/seg-pinch-desktop.png", fullPage: true });
  await page.setViewportSize({ width: 390, height: 844 });
  await page.screenshot({ path: "/tmp/seg-pinch-mobile.png", fullPage: true });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth),
  ).toBeLessThanOrEqual(390);
  await page.reload();
  await page.getByText("3D Studio", { exact: true }).click();
  await page.getByText("Hand controls").click();
  await expect(slider).toHaveValue("55");
  await page.getByRole("button", { name: "Default", exact: true }).click();
  await expect(slider).toHaveValue("50");
  await page.getByText("Stop camera").click();
});
