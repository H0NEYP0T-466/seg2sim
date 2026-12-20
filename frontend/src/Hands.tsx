import { useEffect, useRef, useState } from "react";
import { Camera, CameraOff } from "lucide-react";
import {
  Gestures,
  defaultSensitivity,
  type Motion,
  type Point,
} from "./gestures";

const preference = "seg2sim.pinchSensitivity";
function savedSensitivity() {
  const value = Number(localStorage.getItem(preference) ?? defaultSensitivity);
  return Number.isFinite(value) && value >= 0 && value <= 100
    ? value
    : defaultSensitivity;
}
export function Hands({
  onMotion,
  tool,
}: {
  onMotion: (motion: Motion, count: number) => void;
  tool: string;
}) {
  const [enabled, toggle] = useState(false);
  const [error, fail] = useState("");
  const [status, report] = useState("");
  const [sensitivity, setSensitivity] = useState(savedSensitivity);
  const threshold = useRef(sensitivity);
  function tune(value: number) {
    setSensitivity(value);
    threshold.current = value;
    localStorage.setItem(preference, String(value));
  }
  const video = useRef<HTMLVideoElement>(null);
  const overlay = useRef<HTMLCanvasElement>(null);
  const handler = useRef(onMotion);
  handler.current = onMotion;
  useEffect(() => {
    if (!enabled) return;
    let disposed = false,
      stream: MediaStream | undefined,
      worker: Worker | undefined,
      raf = 0;
    let busy = false,
      last = -1,
      sent = -100;
    const source = video.current!,
      canvas = overlay.current!,
      ctx = canvas.getContext("2d")!;
    const gestures = new Gestures();
    function stop() {
      disposed = true;
      cancelAnimationFrame(raf);
      stream?.getTracks().forEach((track) => track.stop());
      source.srcObject = null;
      worker?.terminate();
    }
    function problem(message: string) {
      if (disposed) return;
      stop();
      fail(message);
      toggle(false);
    }
    function frame(t: number) {
      if (disposed) return;
      raf = requestAnimationFrame(frame);
      if (
        busy ||
        source.readyState < 2 ||
        source.currentTime === last ||
        t - sent < 32
      )
        return;
      busy = true;
      last = source.currentTime;
      sent = t;
      createImageBitmap(source)
        .then((bitmap) => {
          if (disposed) {
            bitmap.close();
            return;
          }
          worker!.postMessage({ frame: bitmap, time: t }, [bitmap]);
        })
        .catch(() => problem("Cannot read the camera. Try restarting it."));
    }
    async function start() {
      if (!navigator.mediaDevices?.getUserMedia)
        return problem(
          "Use localhost or HTTPS in a browser with camera support.",
        );
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: "user",
            width: { ideal: 640 },
            height: { ideal: 480 },
          },
          audio: false,
        });
        if (disposed) {
          stop();
          return;
        }
        stream.getVideoTracks()[0].onended = () =>
          problem("Camera disconnected. Reconnect it and try again.");
        source.srcObject = stream;
        await source.play();
      } catch (e) {
        const name = (e as DOMException).name;
        return problem(
          name === "NotAllowedError"
            ? "Camera access denied. Allow the camera in site settings to try again."
            : name === "NotFoundError"
              ? "No camera found. Connect a webcam and try again."
              : "Camera unavailable. Close other camera apps and try again.",
        );
      }
      if (disposed) return;
      report("Loading hand model…");
      canvas.width = source.videoWidth;
      canvas.height = source.videoHeight;
      try {
        worker = new Worker(new URL("./hands.worker.ts", import.meta.url), {
          type: "module",
        });
        worker.onerror = () =>
          problem(
            "Cannot start the hand tracker. Try a current Chromium browser.",
          );
        worker.onmessage = ({
          data,
        }: {
          data: { ready?: boolean; hands?: Point[][]; error?: string };
        }) => {
          if (disposed) return;
          if (data.error) {
            console.error(data.error);
            return problem(
              "Hand tracking failed. Check the local hand model and browser WebGL support.",
            );
          }
          if (data.ready) {
            report("Show your hand");
            raf = requestAnimationFrame(frame);
            return;
          }
          busy = false;
          const hands = data.hands || [];
          const { count, active, motion } = gestures.read(
            hands,
            canvas.width / canvas.height,
            sent,
            threshold.current,
          );
          if (motion) handler.current(motion, count);
          report(
            count === 2
              ? "Zoom & twist"
              : count
                ? "Pinching"
                : hands.length
                  ? "Ready to pinch"
                  : "Show your hand",
          );
          ctx.clearRect(0, 0, canvas.width, canvas.height);
          ctx.lineWidth = 4;
          hands.forEach((hand, index) => {
            ctx.strokeStyle = active[index] ? "#50ffbf" : "white";
            ctx.beginPath();
            ctx.moveTo(hand[4].x * canvas.width, hand[4].y * canvas.height);
            ctx.lineTo(hand[8].x * canvas.width, hand[8].y * canvas.height);
            ctx.stroke();
            for (const i of [4, 8]) {
              ctx.beginPath();
              ctx.arc(
                hand[i].x * canvas.width,
                hand[i].y * canvas.height,
                11,
                0,
                Math.PI * 2,
              );
              ctx.stroke();
            }
          });
        };
        worker.postMessage({});
      } catch {
        problem("Cannot load the local hand tracker.");
      }
    }
    void start();
    const hide = () => {
      if (document.hidden) toggle(false);
    };
    document.addEventListener("visibilitychange", hide);
    return () => {
      document.removeEventListener("visibilitychange", hide);
      stop();
    };
  }, [enabled]);
  return (
    <div className="hands">
      <button
        className={enabled ? "active" : "outline"}
        aria-pressed={enabled}
        onClick={() => {
          fail("");
          report("Waiting for camera…");
          toggle(!enabled);
        }}
      >
        {enabled ? <CameraOff /> : <Camera />}
        {enabled ? "Stop camera" : "Hand controls"}
      </button>
      {error && <p role="alert">{error}</p>}
      {enabled && (
        <div className="feedPanel">
          <div className="feed">
            <video ref={video} muted playsInline />
            <canvas ref={overlay} />
            <span role="status">{status}</span>
          </div>
          <div>
            <h4>Control the selected object</h4>
            <div className="pinchTuning">
              <label>
                Pinch sensitivity <output>{sensitivity}%</output>
                <input
                  aria-label="Pinch sensitivity"
                  type="range"
                  min="0"
                  max="100"
                  step="5"
                  value={sensitivity}
                  onChange={(e) => tune(+e.target.value)}
                />
              </label>
              <button
                onClick={() => tune(defaultSensitivity)}
                disabled={sensitivity === defaultSensitivity}
              >
                Default
              </button>
            </div>
            <p>
              Green means pinched. Raise sensitivity for missed pinches or lower
              it for accidental grabs.
            </p>
            <p>
              Pinch thumb and index finger to {tool.toLowerCase()}
              {tool === "Zoom" ? " by moving up or down" : ""}. Open to let go.
              Switch tools for one-handed control.
            </p>
            <p>
              Pinch with both hands. Spread or close to zoom, twist to rotate.
            </p>
            <small>Processed locally · Camera stops when you leave</small>
          </div>
        </div>
      )}
    </div>
  );
}
