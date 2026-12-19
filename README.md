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
2. For the model-free baseline, select Photo difference and click or draw a box. This baseline labels connected pixels with a maximum absolute RGB channel difference above 30. A box initially selects the largest changed region. With photo difference, Include and Exclude operate on entire connected regions. Camera shake, matching colors and cast shadows can spoil the result. Retry with a tighter box or import a full-resolution black and white PNG for each object. Match dimensions after EXIF rotation. Use white foreground, black background, no antialiasing.
3. Name and accept each proposal. Remove unwanted masks before preparing. If masks overlap the API refuses preparation and the editor keeps your selections. Saved scenes retain the latest prepared objects. Draft edits are local to the editor.
4. Single photo mode needs SAM or PNG masks. The backend dilates the union by two pixels and applies Telea inpainting once with radius 3 to the original image. Move objects to inspect repairs. Inpainting invents texture and may leave shadows. For a clean reference, prefer the empty plate.

## Optional segmentation

The default for new selections is the original [SAM 2 Hiera Base Plus](https://huggingface.co/facebook/sam2-hiera-base-plus). The model selector also offers [SAM 2.1 Hiera Tiny](https://huggingface.co/facebook/sam2.1-hiera-tiny) and [SAM ViT-B](https://github.com/facebookresearch/segment-anything#model-checkpoints). All three run locally. The sam2 extra includes the first SAM and installs the pinned upstream Meta source with its CPU dependencies. The optional CUDA extension is disabled. With Python 3.12 on Linux run from the project root

```sh
cd backend
SAM2_BUILD_CUDA=0 uv sync --locked --extra sam2
.venv/bin/python download_sam.py all
TEST_SAM=1 .venv/bin/pytest tests/test_sam.py -qs
.venv/bin/uvicorn app.main:app
```

The downloader verifies SHA-256 before installing any file under backend/weights. It checks existing files in place. Use the same extra on future syncs to retain both models. To fetch only the original Base Plus checkpoint run `.venv/bin/python download_sam.py sam2`. Use `sam2_tiny` for Tiny. The legacy `both` option still installs Tiny and ViT-B. For ViT-B alone use `--extra sam` and `download_sam.py sam`. Keep custom SAM checkpoints trusted. The checkpoint and device overrides are in .env.example. The device setting applies to both models.

### Selection tools

Open New scene, upload a photo and pick a model in the editor. A fresh API process starts with neither predictor loaded. Original SAM 2 Base Plus loads on its first uncached prompt or explicit selection. Switching the selector calls POST /api/models/{model}/load. Selecting a different predictor releases the previous predictor and its image embedding. The next prompt encodes the current photo and further prompts reuse those features. The demo scene opens from saved masks. No inference is needed for playback.

* **Point** — Click to add one or more Include points for the same object. Choose Exclude or Shift-click on unwanted areas. Undo removes the last click, and Clear points starts again. You can keep clicking during inference. The next request sends the latest complete point set. Accept starts a new object.
* **Box** — Drag a rectangle around the full object. A click alone cannot start a box prediction.
* **Mask** — Paint a rough silhouette, adjust brush size, erase mistakes and choose Refine mask. Alternatively upload a black and white PNG in Mask mode or use Refine preview on an existing proposal. The server converts the full-image seed into 256 × 256 logits (±4), with padding for SAM and square resizing for SAM 2. It passes the seed's enclosing rectangle together with the dense mask prompt. A binary seed alone gave empty SAM 1 predictions on both fixture objects. Check the result before accepting. These synthetic logits approximate a previous model output.
* For direct PNG import without inference use Point or Box mode. Photo difference supports point and box only.

### Review separate regions

When a mask has multiple meaningful regions, the editor numbers them by area. Blue marks the parts to keep and orange marks the others. In **Keep regions**, toggle individual checkboxes, use **Keep all** or restore **Suggested**. Press **Accept** to make the selected pieces one object. If the pieces are independent objects, accept one at a time in separate selections.

* Point prompts favor all regions containing Include points. A box or unmatched point defaults to the largest valid region. Imported PNGs and mask refinement start with all surviving regions checked.
* The API removes disconnected specks below the larger of 8 pixels and 0.1% of the largest region. It preserves the largest region and directly marked smaller regions if they have collision area. Isolated pixels and zero-area lines cannot form polygons. The API accepts up to 128 points or substantial regions per object.
* Each retained region gets separate box, hull and contour geometry relative to one combined foreground centroid. They share one rigid body, so dragging one part moves the others. Each collision approximation can still fill concavities or holes inside a part.

The API accepts the original single point format and a multi-point request such as

```json
{"type":"points","points":[{"xy":[280,160],"label":1},{"xy":[370,226],"label":1},{"xy":[400,460],"label":0}]}
```

A candidate's mask ID refers to the suggested selection. To override it, POST `{"ids":[1,2]}` to `/api/scenes/{sid}/masks/{mask_id}/regions`. Use the returned mask ID for preparation or further refinement. The original candidate stays available.

GET /api/models reports the active predictor. GET /api/health describes the default selection. If Base Plus is absent, the app tries Tiny and then ViT-B. Without a model, use photo difference on aligned pairs or import a mask. POST /api/scenes/{sid}/masks accepts an optional method. Omit it for the default.

| Method | Model | Local checkpoint |
|---|---|---|
| `sam2` | Original SAM 2 Hiera Base Plus | `sam2_hiera_base_plus.pt` |
| `sam2_tiny` | SAM 2.1 Hiera Tiny | `sam2.1_hiera_tiny.pt` |
| `sam` | SAM 1 ViT-B | `sam_vit_b_01ec64.pth` |
| `difference` | Photo difference | None |

Clients that previously used `method=sam2` for Tiny should now request `method=sam2_tiny`. Existing prepared scenes keep their saved masks.
For a mask prompt pass `{"type":"mask","mask_id":"…"}` with a candidate from the same scene, including drafts uploaded via /masks/import?seed=true. Model, checkpoint and prompt are included in cache keys. See http://127.0.0.1:8000/docs. To refresh the generated client schema run `cd frontend && npm run types` with the API running.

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
