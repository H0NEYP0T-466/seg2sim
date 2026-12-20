import { HandLandmarker } from "@mediapipe/tasks-vision";
import wasmLoaderPath from "@mediapipe/tasks-vision/vision_wasm_module_internal.js?url";
import wasmBinaryPath from "@mediapipe/tasks-vision/vision_wasm_module_internal.wasm?url";

let detector: HandLandmarker;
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
              "/hand/hand_landmarker.task",
              self.location.href,
            ).href,
            delegate: "CPU",
          },
          numHands: 2,
          runningMode: "VIDEO",
          minHandDetectionConfidence: 0.55,
        },
      );
      self.postMessage({ ready: true });
    } else {
      const result = detector.detectForVideo(data.frame, data.time);
      self.postMessage({ hands: result.landmarks });
    }
  } catch (error) {
    self.postMessage({ error: String(error) });
  } finally {
    data.frame?.close();
  }
};
