# Verification log

Run commands from the root on Linux. Installation and version details are in the README. The browser executable used for the recorded run was set with

```sh
export CHROME="$HOME/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell"
```

1. `(cd backend && /tmp/segtest/bin/pytest -q)` and `(cd frontend && npm test)` each passed one initial test. Mug crop [234, 98, 252, 189], binary alpha, centroid, hull alignment, off-center rotation and rest were checked. The temporary environment used cached OpenCV 5.0.0.93 while the locked dependency downloaded. Use .venv/bin/pytest in a fresh checkout.
2. `(cd frontend && npm test && npm run build && npm run e2e)` passed four physics tests, the build and one initial Chromium test. The first TypeScript check required an explicit test-fixture tuple cast. Verified compound offsets at 0, π/2 and 0.71 radians, letterbox mapping, contacts, gravity, pause, drag, reset, shape switch and reload.
3. Backend pytest passed two tests after point and box selection, cache reuse, scene isolation, overlap rejection and unavailable-SAM behavior were added. No compatible general SAM weights were found. No actual neural inference was run.
4. Backend pytest passed four tests after single-photo inpainting and rejection cases. A spy verified one combined repair call. Repeated with the locked OpenCV 5.1.0.95 environment using `(cd backend && .venv/bin/pytest -q)`.
5. `(cd frontend && FULL=1 npm run e2e)` passed the two tests then present, including a full lab run. `python docs/summarize.py` validated 135 rows, five per group, zero fallbacks. The timing report uses the recorded CSV. Later refactoring made step counts explicit.
6. `(cd frontend && CONTACT=1 npm run e2e)` passed four tests, including the 27-row quick export, both upload modes, point and box selection, PNG import, resize, offline playback and the three mug–book contact captures. Offline playback was tested by disabling the browser network after loading. The server process itself was not killed during this test.

The final verification commands are

```sh
(cd backend && .venv/bin/pytest -q)
(cd frontend && npm test && npm run build && npm run e2e)
python docs/summarize.py
```

Known warnings include a Starlette test-client deprecation for httpx and Vite's handling of Lucide's client directives. Updating Vitest and Vite cleared the initial npm audit findings. The repo includes both dependency locks. A live OpenAPI refresh failed once after server shutdown. The final generated types came directly from app.openapi() via openapi-typescript.

Manual review covered the synthetic canvas, handle transparency, initial layout, floor and object contact images. The synthetic source has no natural shadows. Camera alignment, edge halos, shadow cleanup, performance on real photos, model loading and physical display refresh rates need a separate check.

Final run passed 5 pytest tests, 6 Vitest tests, 4 Playwright tests and the strict TypeScript production build. The generated schema matched a fresh OpenAPI export.

## SAM ViT-B follow-up

Installed the optional SAM group with `cd backend && uv sync --locked --extra sam`. The local CPU build uses torch 2.14.1+cpu, torchvision 0.29.1+cpu and segment-anything 1.0. The 375 MB checkpoint was fetched from Meta. SHA-256 matched `ec2df62732614e57411cdcf32a23ffdf28910380d03139ee0f4fcbe91eb8c912`. The installer is idempotent and the checkpoint is excluded from Git.

`TEST_SAM=1 .venv/bin/pytest -qs tests/test_sam.py` passed both tests in 50.16 seconds including startup. On fixtures/pair.png the positive point at (280, 160) returned mug IoU 0.9950 and the box (202, 415, 685, 505) returned book IoU 0.9987. These compare the neural masks to the synthetic generator masks. The 135-trial study above used the original fixed segmentation and independent polygon labels. It has not been replaced by the inference test.

After the earlier dev servers stopped mid-run, the fresh Playwright-managed run passed all five browser tests. Reproduce in frontend with `TEST_SAM=1 npm run e2e`. The SAM test used a fresh upload, confirmed automatic model selection and two uncached API responses, then prepared a two-body scene. The synthetic test does not establish accuracy on camera images. Six Vitest tests, six base backend tests and the production build passed. The optional inference test runs separately as shown above.

## SAM 2.1 and explicit prompt tools

Seg2Sim uses the [Meta SAM 2 source at revision 2b90b9f](https://github.com/facebookresearch/sam2/tree/2b90b9f5ceec907a1c18123530e92e794ad901a4). The local [SAM 2.1 Hiera Tiny checkpoint](https://huggingface.co/facebook/sam2.1-hiera-tiny/blob/main/sam2.1_hiera_tiny.pt) matched SHA-256 `7402e0d864fa82708a20fbd15bc84245c2f26dff0eb43a4b5b93452deb34be69`. CPU inference uses the upstream image predictor. Both checkpoints remain outside Git. From backend, run `.venv/bin/python download_sam.py both` to verify the installed files.

The commands `.venv/bin/pytest -q` and `TEST_SAM=1 .venv/bin/pytest -qs tests/test_sam.py` passed eight base tests and four prompt tests respectively. Two prompt tests are common to both runs. The model runs use the same 960 × 600 synthetic image, point (280, 160), book box (202, 415, 685, 505), and Mug.png as the binary seed. Each entry below is IoU against the corresponding generated mask.

| CPU predictor | Mug point | Book box | Mug mask |
|---|---:|---:|---:|
| SAM ViT-B | 0.9950 | 0.9981 | 0.9935 |
| SAM 2.1 Hiera Tiny | 0.9937 | 0.9958 | 0.9910 |

The mask test starts with the reference silhouette itself and checks coordinate conversion and prompt execution. It does not measure improvement from rough sketches. The box tool now requests one output, while a point asks for multiple proposals and chooses the highest score. See the [SAM predictor](https://github.com/facebookresearch/segment-anything/blob/main/segment_anything/predictor.py) and [SAM 2 predictor](https://github.com/facebookresearch/sam2/blob/main/sam2/sam2_image_predictor.py) for their low-resolution mask interfaces. Torch emits a deprecation warning for the upstream SAM 2 use of torch.jit.script.

In frontend, `npm test` passed six unit tests, `npm run build` passed and `TEST_SAM=1 npm run e2e` passed six Chromium tests. The last test checked that entering Mask mode did not issue a model load, switched to SAM 2, submitted a brush stroke over the book and a mug PNG, then switched back to SAM. The model status endpoint reported only the selected predictor after each switch. The brush path was verified for a successful preview, without a quantitative accuracy threshold.

## Original SAM 2 Base Plus

The default for new prompts is [Meta's original SAM 2 Base Plus](https://huggingface.co/facebook/sam2-hiera-base-plus/blob/main/sam2_hiera_base_plus.pt). Verified the 323,493,298-byte checkpoint with SHA-256 `d0bb7f236400a49669ffdd1be617959a8b1d1065081789d7bbff88eded3a8071`. SAM 2.1 Tiny retains its existing file and checksum. Run `.venv/bin/python download_sam.py all` from backend to check the three files.

On the same synthetic fixture, original SAM 2 achieved 0.9934 point IoU on the mug, 0.9972 box IoU on the book and 0.9902 mask IoU on the mug. Repeating Tiny and ViT-B tests reproduced the values above. These results cover a single synthetic scene. They cannot establish which model works best on real photos.

Backend tests passed eight base checks plus three real model cases. Reproduce with `TEST_SAM=1 .venv/bin/pytest -qs` from backend. The six frontend unit tests and the production build passed. The live API returned sam2_hiera_base_plus from /api/health with all three entries false in /api/models before inference.

The targeted browser run used `TEST_SAM=1 npm run e2e -- --grep 'Base Plus|Tiny lazy'`. A fresh upload used Base Plus by default for point selection, mask refinement and box selection, then prepared two objects. In the shared session Tiny returned a painted preview but the PNG request exceeded the test's 100-second wait. The Tiny test passed on dedicated loopback services with OMP_NUM_THREADS=1. It verified painted and PNG prompts and confirmed SAM 1 became the sole active predictor after switching back. CPU latency can vary substantially under load.

## Multiple points and disconnected regions

Run these commands from the repository root. The browser run used the local Chromium executable shown below.

```sh
(cd backend && .venv/bin/pytest -q)
(cd backend && TEST_SAM=1 .venv/bin/pytest -qs tests/test_sam.py)
(cd frontend && npm test && npm run build)
(cd frontend && TEST_SAM=1 CHROME="$HOME/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell" npm run e2e)
```

The base run passed 10 tests and skipped three model cases. The model run passed five tests including two shared with the base run, for 13 distinct backend tests. All nine frontend unit tests, seven browser tests and the production build passed.

On the synthetic pair.png fixture, a single prediction used Include points at (280, 160) and (370, 226) on the mug and an Exclude point at (400, 460) on the book. Mask IoU against Mug.png was 0.9842 for SAM 2 Base Plus, 0.9233 for SAM 2.1 Tiny and 0.9834 for SAM ViT-B. These values check the prompt path on one example. Extra clicks can change accuracy in either direction.

The browser tests checked that the SAM request contained labels [1, 1, 0]. They also exercised Undo, Clear points, suggested box selection, Keep all and reopening a prepared object with two separate regions. Physics tests checked that either region could be picked and the gap stayed empty in box, hull and contour modes.

## Dragging, 3D models and hand input

Reproduce from the repository root after installing the locked dependencies and all three SAM checkpoints. The optional camera test uses a public [MediaPipe hand image](https://storage.googleapis.com/mediapipe-assets/right_hands.jpg) in a simulated video stream. It never opens a hardware camera.

```sh
(cd frontend && npm run hand-model && npm test && npm run build)
curl -fsSL https://storage.googleapis.com/mediapipe-assets/right_hands.jpg -o /tmp/seg2sim-hands.jpg
export OMP_NUM_THREADS=1 TEST_SAM=1 HAND_PHOTO=/tmp/seg2sim-hands.jpg
export CHROME="$HOME/.cache/ms-playwright/chromium_headless_shell-1243/chrome-headless-shell-linux64/chrome-headless-shell"
(cd backend && .venv/bin/pytest -q)
(cd frontend && npm run e2e -- --workers=1 && npm run validate-glb)
```

For another Chromium installation, change CHROME or unset it to let Playwright use its default. Start with the two ports available so Playwright can manage the test services. Without HAND_PHOTO, Playwright skips the hand image case. The webcam model SHA-256 is `fbc2a30080c3c557093b5ddfc334698132eb341044ccee322ccf8bcf3607cde1`. The installer checks that value before replacing the local file.

All 13 backend tests passed including actual CPU inference for Base Plus, Tiny and ViT-B. All 13 frontend unit tests passed. New tests cover an off-center grab, movement far outside the stage, locked neighbors under normal and reversed gravity, gravity-off placement, and resuming gravity. The lab keeps dynamic starting bodies and bypasses viewport correction to retain its original measurement method. No new full performance study was run.

Gesture unit tests inject landmark coordinates to check translation directions, rotation, zoom in both directions, switching from one hand to two, order changes, release and tracking gaps. The simulated camera case exercises browser capture, the worker, local WebAssembly and actual model inference on a still photo. A physical camera and continuous human gestures were unavailable for testing.

The production build passed. Vite flagged the size of the lazy 3D Studio bundle and ignored Lucide client directives. Starlette and upstream SAM 2 code continue to emit deprecation warnings.

All 11 Chromium tests passed in the final run with both optional model checks and hand detection enabled. The offline reset check compares the canvas drawing buffer directly after resizing. The 390-pixel phone layouts for both workspaces fit without horizontal overflow. The test suite also verified camera permission denial and stopping the simulated camera.

The Khronos glTF validator reported zero errors and zero warnings on both the [mug model](mug.glb) and [two-object playground](playground.glb). Informational messages flagged unused texture coordinates on the untextured sides and texture sizes that are not powers of two. The export checks confirmed the expected mesh counts, separate face and side primitives, and embedded textures.

## Pinch detection follow-up

The browser test uses a simulated camera with real MediaPipe inference. It uses the open-hand image above and [OK Sign.jpg by Steven H. Keys](https://commons.wikimedia.org/wiki/File:OK_Sign.jpg) ([CC BY 2.5](https://creativecommons.org/licenses/by/2.5/)). The test moves the latter image horizontally in the simulated stream. Neither photo is stored in the repository.

Run from frontend with CHROME and HAND_PHOTO set as above.

```sh
curl -fsSL https://upload.wikimedia.org/wikipedia/commons/1/19/OK_Sign.jpg -o /tmp/seg2sim-pinch.jpg
export PINCH_PHOTO=/tmp/seg2sim-pinch.jpg
npm test
npm run build
npm run e2e -- studio.spec.ts --workers=1
```

Before the framing retry, the CPU detector returned no hand for the close-up pinch. After two misses the worker now tries adding a margin on the next frame, then maps landmarks back to the original camera coordinates. It continues with one inference per frame. The gesture logic checks both tips and estimated finger pads. It remembers each hand's pinch threshold for up to 300 ms through a detection gap and resets the movement baseline when tracking resumes.

All 17 unit tests, four Studio browser tests and the production build passed. The open-hand image produced a released state. At default sensitivity the close-up pinch engaged and moving it rotated the model by more than 10 degrees in the expected direction. The browser retained the slider value through reload and restored the default on request. These checks cover specific fixtures and simulated motion. Live webcam accuracy was not measured.
