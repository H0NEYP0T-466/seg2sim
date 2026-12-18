# Seg2Sim

*From pixels to physics.*

A computer vision-powered physics sandbox that transforms real-world photographs into interactive 2D simulations using image segmentation, contour extraction, and rigid-body dynamics.

![Seg2Sim sandbox](docs/sandbox.png)

## Run locally

Tested on Linux with Python 3.12.13, uv 0.11.31, Node 22.23.1 and npm 10.9.8. Run from the repository root. Install once with internet access.

```sh
(cd backend && uv sync --locked --python 3.12)
(cd frontend && npm ci && npx playwright install chromium)
```

Chromium installation is only needed for automated browser tests. In two terminals start the local services. No internet access or model download is required after setup.

```sh
cd backend
.venv/bin/uvicorn app.main:app --host 127.0.0.1 --port 8000
```

```sh
cd frontend
npm run dev -- --host 127.0.0.1 --port 5173 --strictPort
```

Visit http://127.0.0.1:5173/ for the synthetic mug and book example. Bookmark the resulting URL including the hash to reopen that prepared scene. The root URL creates a fresh example. Keep both servers local. Uploaded photos, masks and immutable assets accumulate under ignored `data/<scene id>/`. There is no authentication or automatic cleanup. Stop the API before removing unwanted scene directories.

## Controls

Space plays or pauses. G flips gravity, R resets and D toggles the actual collision pieces. Dragging starts playback. Release an off-center grab for spin. The picture button pauses for an original-image comparison. The adjacent layers button previews the clean or repaired background. Use the inspector to change shape, mass, friction and restitution. Property changes rebuild the world in its starting pose. Switching tabs also restarts the sandbox. Download trial data before switching tabs.

## Bring a photo

1. Use New scene. Shoot an empty desk and then the objects on the same desk. Fix camera position, focus, exposure and lighting. Upload the shot with objects as source. JPEG and PNG are supported up to 16 MiB and 12 million pixels per file. Smaller images near 960 × 600 work best.
2. Select a point or box in Photo difference mode. This baseline labels connected pixels with a maximum absolute RGB channel difference above 30. A box keeps the largest changed component inside it. Camera shake, matching colors and cast shadows can spoil the result. Retry with a tighter box or import a full-resolution black and white PNG for each object. Match dimensions after EXIF rotation. Use white foreground, black background, no antialiasing. A disconnected mask must be corrected before import.
3. Name and accept each proposal. Remove unwanted masks before preparing. If masks overlap the API refuses preparation and the editor keeps your selections. Saved scenes retain the latest prepared objects. Draft edits are local to the editor.
4. Single photo mode needs SAM or PNG masks. The backend dilates the union by two pixels and applies Telea inpainting once with radius 3 to the original image. Move objects to inspect repairs. Inpainting invents texture and may leave shadows. For a clean reference, prefer the empty plate.

## Optional segmentation

The adapter targets the original Segment Anything Python interface. Supply a trusted compatible SAM v1 checkpoint and matching torch / torchvision builds for your machine. In the backend directory, for example:

```sh
uv pip install torch torchvision segment-anything
export SAM_MODEL=vit_b SAM_DEVICE=cpu SAM_CHECKPOINT=/absolute/path/to/sam_vit_b.pth
.venv/bin/uvicorn app.main:app
```

These optional dependencies are outside the base lock. A subsequent exact uv sync may remove them. Restart after changing weights. See `.env.example` for variables. GET /api/health checks package presence and the checkpoint file, then reports device and checkpoint SHA-256. Loading happens on first prompt. Model failures return 503 and leave imports available. Inference and SAM 3.1 compatibility remain unverified. API documentation lives at http://127.0.0.1:8000/docs. With the API running use `cd frontend && npm run types` after schema changes.

## Verify

```sh
(cd backend && .venv/bin/pytest -q)
(cd frontend && npm test && npm run build && npm run e2e)
```

Playwright starts both services if needed. Set CHROME to an installed Chromium executable to override the Playwright browser. For the full synthetic run use `cd frontend && FULL=1 npm run e2e`. This replaces docs/results.csv and three contact captures. See [experiment](docs/experiment.md), [demo](docs/demo.md) and [verification](docs/verification.md).

## Implementation notes

* FastAPI sync endpoints run outside the event loop. Scene manifests are replaced atomically. Prompt cache entries are scene-local and include normalized image hash, dimensions, prompt, model, checkpoint and processing revision. Prepared masks remain independent of inference.
* Canvas coordinates are image pixels. Letterboxing affects pointer mapping and device pixel ratio affects drawing only. Matter.js centers each polygon on its area centroid. The renderer subtracts the rotated local offset to recover the mask centroid, then draws at the negative crop pivot.
* Matter.js advances in fixed 1/60 s steps with at most five steps of accumulated time per frame. Gravity reversal wakes sleeping bodies. Reset replaces the world and reuses decoded assets. Extremely fast throws can tunnel through discrete contacts.
* The contour is an exterior approximation. Transparent holes stay visible while collisions fill them. Invalid contours or failed decomposition use the hull with a warning. Geometry checks include polygon validity, convexity of parts and area preservation.
* The fixture PNGs are checked in. To regenerate on Linux with DejaVu Serif installed, run `backend/.venv/bin/python fixtures/generate.py`, `backend/.venv/bin/python fixtures/references.py` and `backend/.venv/bin/python backend/sample.py`. The last script refreshes Vitest geometry.
