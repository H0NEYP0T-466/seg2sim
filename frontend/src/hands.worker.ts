import { HandLandmarker } from "@mediapipe/tasks-vision";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_module_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url";

let detector: HandLandmarker;

// A palm that fills the frame can be too large for the detector. After two
// misses, try the next framing on the next frame, keeping one inference per
// frame. Stay at the successful framing while the hand remains visible.
const scales = [1, 0.88, 0.5];
let framing = 0,
  misses = 0;
let padded: OffscreenCanvas | undefined;
function track(frame: ImageBitmap, time: number) {
  const scale = scales[framing],
    margin = (1 - scale) / 2;
  let input: ImageBitmap | OffscreenCanvas = frame;
  if (scale !== 1) {
    const { width, height } = frame;
    if (!padded || padded.width !== width || padded.height !== height) {
      padded = new OffscreenCanvas(width, height);
    }
    const ctx = padded.getContext("2d")!;
    ctx.fillStyle = "#555";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(
      frame,
      margin * width,
      margin * height,
      scale * width,
      scale * height,
    );
    input = padded;
  }
  const { landmarks } = detector.detectForVideo(input, time);
  if (landmarks.length) misses = 0;
  else if (++misses >= 2) {
    misses = 0;
    framing = (framing + 1) % scales.length;
  }
  // Return coordinates in the unpadded camera frame for controls and overlay.
  return landmarks.map((hand) =>
    hand.map(({ x, y }) => ({
      x: (x - margin) / scale,
      y: (y - margin) / scale,
    })),
  );
}
self.onmessage = async ({
  data,
}: {
  data: { frame?: ImageBitmap; time: number };
}) => {
  try {
    if (!data.frame) {
      detector = await HandLandmarker.createFromOptions(
        {
          wasmLoaderPath: new URL(wasmLoaderPath, self.location.href).href,
          wasmBinaryPath: new URL(wasmBinaryPath, self.location.href).href,
        },
        {
          baseOptions: {
            modelAssetPath: new URL(
              import.meta.env.BASE_URL + "hand/hand_landmarker.task",
              self.location.href,
            ).href,
            delegate: "CPU",
          },
          numHands: 2,
          runningMode: "VIDEO",
          minHandDetectionConfidence: 0.4,
          minHandPresenceConfidence: 0.4,
          minTrackingConfidence: 0.4,
        },
      );
      self.postMessage({ ready: true });
    } else {
      self.postMessage({ hands: track(data.frame, data.time) });
    }
  } catch (error) {
    self.postMessage({ error: String(error) });
  } finally {
    data.frame?.close();
  }
};
