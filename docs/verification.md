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
