<p align="center">
  <a href="https://h0neyp0t-466.github.io/seg2sim/"><img src="docs/seg2sim.svg" width="100%" alt="Seg2Sim — From pixels to physics. Open the interactive sandbox." /></a>
</p>

<h1 align="center">Seg2Sim · Interactive physics from photographs</h1>

<p align="center">
  <a href="LICENSE"><img alt="MIT License" src="https://img.shields.io/github/license/H0NEYP0T-466/seg2sim?style=for-the-badge&amp;color=00a481" /></a>
  <a href="https://github.com/H0NEYP0T-466/seg2sim/stargazers"><img alt="GitHub stars" src="https://img.shields.io/github/stars/H0NEYP0T-466/seg2sim?style=for-the-badge&amp;color=e3a21a" /></a>
  <a href="https://github.com/H0NEYP0T-466/seg2sim/forks"><img alt="Forks" src="https://img.shields.io/github/forks/H0NEYP0T-466/seg2sim?style=for-the-badge&amp;color=3963db" /></a>
  <a href="https://github.com/H0NEYP0T-466/seg2sim/issues"><img alt="Open issues" src="https://img.shields.io/github/issues/H0NEYP0T-466/seg2sim?style=for-the-badge&amp;color=c94c46" /></a>
  <a href="https://github.com/H0NEYP0T-466/seg2sim/pulls"><img alt="Open pull requests" src="https://img.shields.io/github/issues-pr/H0NEYP0T-466/seg2sim?style=for-the-badge&amp;color=df711d" /></a>
  <a href="CONTRIBUTING.md"><img alt="Contributions welcome" src="https://img.shields.io/badge/Contributions-Welcome-brightgreen?style=for-the-badge&amp;color=0c927b" /></a>
</p>

<p align="center">
  Turn photos into interactive 2D physics scenes and textured 3D models with SAM, Matter.js and Three.js.
</p>

## 🔗 Links

<p align="center">
  <a href="https://h0neyp0t-466.github.io/seg2sim/"><strong>Open sandbox</strong></a> ·
  <a href="https://h0neyp0t-466.github.io/seg2sim/demo.mp4"><strong>Watch the full demo</strong></a> ·
  <a href="docs/guide.md">Docs</a> ·
  <a href="https://github.com/H0NEYP0T-466/seg2sim/issues">Issues</a> ·
  <a href="CONTRIBUTING.md">Contributing</a>
</p>

**Try this first.** Grab the orange mug, move it over the book, then let go. The book stays locked. Press **G** to send the mug toward the ceiling and **R** to put it back. Turn on **D** to see what actually made contact.

<p align="center">
  <a href="https://h0neyp0t-466.github.io/seg2sim/demo.mp4"><img src="docs/preview.gif" width="820" alt="Recorded sandbox preview. The mug drops onto the book, lifts under reversed gravity and resets. Click to watch the complete video." /></a>
  <br/>
  <a href="https://h0neyp0t-466.github.io/seg2sim/demo.mp4">▶ Watch all 35 seconds</a> · <a href="docs/demo.mp4">Original MP4</a> · <a href="docs/demo.md">Follow the walkthrough</a>
</p>

The recording starts in the local editor with two aligned fixture images. It uses **Photo difference** to select the mug with a point and the book with a box. The [hosted frontend](https://h0neyp0t-466.github.io/seg2sim/) opens directly in the prepared sandbox. Choose **Three-object lab** to add the star. To process your own photos with FastAPI and SAM, [run locally](#installation).

<details>
<summary>Repository activity, languages and deployment</summary>

<p align="center">
  <a href="https://github.com/H0NEYP0T-466/seg2sim/commits/master"><img alt="Last commit" src="https://img.shields.io/github/last-commit/H0NEYP0T-466/seg2sim?style=for-the-badge&amp;color=7349b7" /></a>
  <a href="https://github.com/H0NEYP0T-466/seg2sim/pulse"><img alt="Monthly commits" src="https://img.shields.io/github/commit-activity/m/H0NEYP0T-466/seg2sim?style=for-the-badge&amp;color=008486" /></a>
  <a href="https://github.com/H0NEYP0T-466/seg2sim"><img alt="Repository size" src="https://img.shields.io/github/repo-size/H0NEYP0T-466/seg2sim?style=for-the-badge&amp;color=7441d8" /></a>
  <a href="https://github.com/H0NEYP0T-466/seg2sim"><img alt="Code size" src="https://img.shields.io/github/languages/code-size/H0NEYP0T-466/seg2sim?style=for-the-badge&amp;color=3b468e" /></a>
  <a href="https://github.com/H0NEYP0T-466/seg2sim"><img alt="Top language" src="https://img.shields.io/github/languages/top/H0NEYP0T-466/seg2sim?style=for-the-badge&amp;color=b74b32" /></a>
  <a href="https://github.com/H0NEYP0T-466/seg2sim"><img alt="Language count" src="https://img.shields.io/github/languages/count/H0NEYP0T-466/seg2sim?style=for-the-badge&amp;color=198963" /></a>
  <a href="https://github.com/H0NEYP0T-466/seg2sim/actions/workflows/pages.yml"><img alt="Pages build" src="https://img.shields.io/github/actions/workflow/status/H0NEYP0T-466/seg2sim/pages.yml?style=for-the-badge&amp;color=375fc2" /></a>
  <a href="docs/guide.md"><img alt="Documentation" src="https://img.shields.io/badge/Docs-Available-green?style=for-the-badge&amp;color=008477" /></a>
  <a href="LICENSE"><img alt="Open source" src="https://img.shields.io/badge/Open%20Source-%E2%9D%A4-red?style=for-the-badge&amp;color=cb4b64" /></a>
</p>

</details>

## 📑 Table of contents

[Installation](#installation) · [Usage](#usage) · [Features](#features) · [Collision study](#study) · [Folder structure](#folders) · [Submodules](#submodules) · [Contributing](#contributing) · [License](#license) · [Security](#security) · [Code of conduct](#conduct) · [Tech stack](#stack) · [Dependencies](#packages)

<a id="installation"></a>
## 🚀 Installation

For the full application, use Linux with Bash, Make, curl, Python 3.12, [uv](https://docs.astral.sh/uv/), Node.js 22 and npm. The models run on CPU. Use a browser with WebGL 2 for the live 3D viewport.

```sh
git clone https://github.com/H0NEYP0T-466/seg2sim.git
cd seg2sim
make install
make start
```

Open [localhost on port 5173](http://127.0.0.1:5173/). The first installation downloads locked dependencies, three SAM checkpoints and the hand tracker. After setup, use **`make start`** alone. Press **Ctrl+C** once to stop both services.

<details>
<summary>Lightweight setup without SAM weights</summary>

```sh
(cd backend && uv sync --locked --python 3.12)
(cd frontend && npm ci && npm run hand-model)
make start
```

Use an aligned photo pair with **Photo difference**, or import a binary PNG mask. The sample sandbox and physics loop work without neural inference.

</details>

<a id="usage"></a>
## ⚡ Usage examples

### Make a scene from a photo

1. Choose **New scene**. For the cleanest background, take two pictures from a fixed camera, one with the objects and one without. For **Single photo**, the app estimates the hidden background with inpainting.
2. Choose **Point** for multiple include and exclude clicks, **Box** for a rectangle, or **Mask** for a painted or uploaded seed. **Shift-click** adds an exclusion. Check the numbered regions before accepting.
3. Name each cutout, press **Accept**, then **Prepare scene**. Remove overlapping selections first. Bookmark the resulting local URL to reopen the scene.

| Control | In the sandbox |
| --- | --- |
| Drag and release | Activate one object. Pause briefly before release for a straight drop. |
| Release all | Unlock every cutout. |
| <kbd>F</kbd> | Toggle gravity. With gravity off, objects stay where you place them. |
| <kbd>G</kbd> | Reverse gravity for active objects. |
| <kbd>D</kbd> | Inspect the collision polygons. |
| <kbd>Space</kbd> / <kbd>R</kbd> | Pause or continue / reset the scene and its locks. |

### Create a scene through the local API

With the servers running, execute these commands from the repository root. The first request creates a scene and prints its ID. The second selects the mug without loading a model.

```sh
api=http://127.0.0.1:8000/api
sid=$(curl -fsS "$api/scenes" -F mode=pair -F source=@fixtures/pair.png -F background=@fixtures/empty.png | python3 -c 'import json,sys; print(json.load(sys.stdin)["id"])')
echo "$sid"
curl -fsS "$api/scenes/$sid/masks?method=difference" \
  -H 'Content-Type: application/json' \
  -d '{"type":"points","points":[{"xy":[280,160],"label":1}]}'
```

Use the returned `mask_id` with a label in the `objects` list for `POST /api/scenes/{sid}/prepare`. See the [interactive API](http://127.0.0.1:8000/docs), [model status](http://127.0.0.1:8000/api/models) and [command sheet](run_commands.txt).

<a id="features"></a>
## ✨ Features

| Sandbox | 3D Studio |
| :---: | :---: |
| ![Mug and book in the 2D sandbox](docs/sandbox.png) | ![Textured mug in the 3D viewport](docs/studio.png) |
| Drag, throw, pause and inspect contacts. | Rotate, scale and export [one model](docs/mug.glb) or [the playground](docs/playground.glb) as GLB. |

- **Local segmentation.** SAM 2 Hiera Base Plus loads on demand. Switch to SAM 2.1 Hiera Tiny or SAM ViT-B. Repeat prompts reuse image features. A disconnected selection can move as one body.
- **Image-aligned physics.** Each cutout keeps its mask pivot as Matter.js rotates the body. The simulation advances in fixed 1/60 s steps. Adjust mass, friction, restitution and collision geometry in the inspector.
- **Hand controls.** In 3D Studio, allow the camera, choose Move, Rotate or Zoom, and pinch. Green markers show an active pinch. Two hands can translate, scale and twist the object. MediaPipe processes frames locally.
- **Shape limits.** The 3D mesh extrudes an outline and reuses the photo on both faces. In 2D, a transparent hole can still contain solid collision geometry. [Read the implementation notes](docs/guide.md#implementation-notes).

<a id="study"></a>
### Why can a mug float above the floor?

A collision box fills the empty corner beneath the handle. When the mug tilts, that corner can hit the floor before a single visible pixel does. The green outlines below show the different contact boundaries against the book.

| Box | Convex hull | Simplified contour |
| :---: | :---: | :---: |
| ![Box extends below handle](docs/contact-box.png) | ![Hull bridges the handle and base](docs/contact-hull.png) | ![Contour follows the notch](docs/contact-contour.png) |

In the separate **135-trial synthetic study**, the tilted mug’s box left a **25 px** floor gap. A contour worked best on the star, while the book favored a box. The table compares collision-shape intersection over union (IoU) against manually traced labels. Each mode used the same input masks.

| Object | Box IoU | Hull IoU | Contour IoU |
| --- | ---: | ---: | ---: |
| Mug | 0.794 | **0.908** | 0.906 |
| Book | **0.986** | 0.974 | 0.900 |
| Star | 0.438 | 0.655 | **0.963** |

[Open the lab](https://h0neyp0t-466.github.io/seg2sim/#lab) → **Experiment** → **Load example labels** → **Run trials**. Read the [protocol and timing data](docs/experiment.md), [raw CSV](docs/results.csv) and [verification log](docs/verification.md). These results describe fixture geometry. Real-camera segmentation accuracy remains unmeasured.

<a id="folders"></a>
## 📂 Folder structure

```text
seg2sim/
├── .github/           Issue forms, PR template and Pages workflow
├── backend/
│   ├── app/           FastAPI routes, predictors and sprite extraction
│   ├── tests/         API and model checks
│   └── uv.lock        Python dependency resolutions
├── frontend/
│   ├── src/           Editor, sandbox, worker, 3D Studio and experiment
│   ├── public/        Symlink to ../fixtures
│   ├── tests/         Browser checks, unit tests and fixture geometry
│   └── build-pages.mjs  Static demo build and asset allowlist
├── fixtures/          Synthetic photos, masks, labels and generators
├── docs/              Guides, screenshots, video, GLB files and results
├── scripts/start.sh   Starts FastAPI and Vite
├── Makefile           install, start, test and build targets
└── run_commands.txt   Quick reference
```

<a id="submodules"></a>
## 📦 Submodules

No Git submodules. The Python lockfile pins the upstream [SAM 2 source revision](https://github.com/facebookresearch/sam2/tree/2b90b9f5ceec907a1c18123530e92e794ad901a4). Model files are downloaded separately.

<a id="contributing"></a>
## 🤝 Contributing

Follow the [contribution guide](CONTRIBUTING.md). Include the input mode and selected collision shape when [opening an issue](https://github.com/H0NEYP0T-466/seg2sim/issues/new/choose).

<a id="license"></a>
## 📜 License

Seg2Sim is available under the [MIT License](LICENSE). External dependencies and model checkpoints retain their respective licenses.

<a id="security"></a>
## 🛡 Security

Keep the unauthenticated API on loopback. Uploaded images and prepared scenes persist in `data/` until you remove them. See [private reporting instructions](SECURITY.md).

<a id="conduct"></a>
## 📏 Code of conduct

The [Contributor Covenant v2.1](CODE_OF_CONDUCT.md) applies to everyone participating in this project.

<a id="stack"></a>
## 🛠 Tech stack

**Languages**

![Python](https://img.shields.io/badge/Python-19233e?style=for-the-badge&logo=python&logoColor=71eed0) ![TypeScript](https://img.shields.io/badge/TypeScript-19233e?style=for-the-badge&logo=typescript&logoColor=71eed0) ![HTML](https://img.shields.io/badge/HTML-19233e?style=for-the-badge&logo=html5&logoColor=71eed0) ![CSS](https://img.shields.io/badge/CSS-19233e?style=for-the-badge&logo=css&logoColor=71eed0)

**Frameworks and libraries**

![React](https://img.shields.io/badge/React-19233e?style=for-the-badge&logo=react&logoColor=71eed0) ![FastAPI](https://img.shields.io/badge/FastAPI-19233e?style=for-the-badge&logo=fastapi&logoColor=71eed0) ![OpenCV](https://img.shields.io/badge/OpenCV-19233e?style=for-the-badge&logo=opencv&logoColor=71eed0) ![PyTorch](https://img.shields.io/badge/PyTorch-19233e?style=for-the-badge&logo=pytorch&logoColor=71eed0) ![SAM 2](https://img.shields.io/badge/SAM%202-19233e?style=for-the-badge&logo=meta&logoColor=71eed0) ![Matter.js](https://img.shields.io/badge/Matter.js-19233e?style=for-the-badge) ![Three.js](https://img.shields.io/badge/Three.js-19233e?style=for-the-badge&logo=threedotjs&logoColor=71eed0) ![MediaPipe](https://img.shields.io/badge/MediaPipe-19233e?style=for-the-badge&logo=mediapipe&logoColor=71eed0)

**Data storage**

![Local files](https://img.shields.io/badge/Local%20files-19233e?style=for-the-badge&logo=files&logoColor=71eed0) ![JSON](https://img.shields.io/badge/JSON-19233e?style=for-the-badge&logo=json&logoColor=71eed0) ![PNG](https://img.shields.io/badge/PNG-19233e?style=for-the-badge) ![GLB](https://img.shields.io/badge/GLB-19233e?style=for-the-badge) ![CSV](https://img.shields.io/badge/CSV-19233e?style=for-the-badge)

Scenes use local files. No database server is required.

**Build, testing and CI**

![Node.js](https://img.shields.io/badge/Node.js-19233e?style=for-the-badge&logo=nodedotjs&logoColor=71eed0) ![uv](https://img.shields.io/badge/uv-19233e?style=for-the-badge&logo=uv&logoColor=71eed0) ![npm](https://img.shields.io/badge/npm-19233e?style=for-the-badge&logo=npm&logoColor=71eed0) ![Vite](https://img.shields.io/badge/Vite-19233e?style=for-the-badge&logo=vite&logoColor=71eed0) ![Make](https://img.shields.io/badge/Make-19233e?style=for-the-badge&logo=gnu&logoColor=71eed0) ![pytest](https://img.shields.io/badge/pytest-19233e?style=for-the-badge&logo=pytest&logoColor=71eed0) ![Vitest](https://img.shields.io/badge/Vitest-19233e?style=for-the-badge&logo=vitest&logoColor=71eed0) ![Playwright](https://img.shields.io/badge/Playwright-19233e?style=for-the-badge) ![GitHub Actions](https://img.shields.io/badge/GitHub%20Actions-19233e?style=for-the-badge&logo=githubactions&logoColor=71eed0)

**Hosting**

![GitHub Pages](https://img.shields.io/badge/GitHub%20Pages-19233e?style=for-the-badge&logo=githubpages&logoColor=71eed0)

The [Pages workflow](.github/workflows/pages.yml) tests the frontend and publishes only its static build. The [local setup](#installation) adds the Python API and photo editor.

<a id="packages"></a>
## 📦 Dependencies & packages

Versions below come from [package-lock.json](frontend/package-lock.json) and [uv.lock](backend/uv.lock). Direct packages are grouped by use, including development tools listed in the frontend’s dependencies. The lockfiles retain transitive resolutions.

<details>
<summary><strong>Runtime dependencies</strong></summary>

**npm**

[![@fontsource-variable/inter 5.3.2](https://img.shields.io/static/v1?style=for-the-badge&label=%40fontsource-variable%2Finter&message=5.3.2&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/@fontsource-variable/inter)
[![@mediapipe/tasks-vision 1.5.0](https://img.shields.io/static/v1?style=for-the-badge&label=%40mediapipe%2Ftasks-vision&message=1.5.0&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/@mediapipe/tasks-vision)
[![d3-contour 4.0.3](https://img.shields.io/static/v1?style=for-the-badge&label=d3-contour&message=4.0.3&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/d3-contour)
[![lucide-react 1.94.0](https://img.shields.io/static/v1?style=for-the-badge&label=lucide-react&message=1.94.0&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/lucide-react)
[![matter-js 0.20.0](https://img.shields.io/static/v1?style=for-the-badge&label=matter-js&message=0.20.0&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/matter-js)
[![poly-decomp 0.3.0](https://img.shields.io/static/v1?style=for-the-badge&label=poly-decomp&message=0.3.0&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/poly-decomp)
[![react 19.3.1](https://img.shields.io/static/v1?style=for-the-badge&label=react&message=19.3.1&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/react)
[![react-dom 19.3.1](https://img.shields.io/static/v1?style=for-the-badge&label=react-dom&message=19.3.1&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/react-dom)
[![simplify-js 1.2.4](https://img.shields.io/static/v1?style=for-the-badge&label=simplify-js&message=1.2.4&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/simplify-js)
[![three 0.187.0](https://img.shields.io/static/v1?style=for-the-badge&label=three&message=0.187.0&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/three)

**Python**

[![fastapi 0.168.3](https://img.shields.io/static/v1?style=for-the-badge&label=fastapi&message=0.168.3&color=027765&labelColor=18213b)](https://pypi.org/project/fastapi)
[![numpy 2.5.5](https://img.shields.io/static/v1?style=for-the-badge&label=numpy&message=2.5.5&color=027765&labelColor=18213b)](https://pypi.org/project/numpy)
[![opencv-python-headless 5.1.0.95](https://img.shields.io/static/v1?style=for-the-badge&label=opencv-python-headless&message=5.1.0.95&color=027765&labelColor=18213b)](https://pypi.org/project/opencv-python-headless)
[![pillow 13.0.0](https://img.shields.io/static/v1?style=for-the-badge&label=pillow&message=13.0.0&color=027765&labelColor=18213b)](https://pypi.org/project/pillow)
[![python-multipart 0.0.37](https://img.shields.io/static/v1?style=for-the-badge&label=python-multipart&message=0.0.37&color=027765&labelColor=18213b)](https://pypi.org/project/python-multipart)
[![shapely 2.2.0](https://img.shields.io/static/v1?style=for-the-badge&label=shapely&message=2.2.0&color=027765&labelColor=18213b)](https://pypi.org/project/shapely)
[![uvicorn 0.58.0](https://img.shields.io/static/v1?style=for-the-badge&label=uvicorn&message=0.58.0&color=027765&labelColor=18213b)](https://pypi.org/project/uvicorn)

</details>

<details>
<summary><strong>Development, build and test dependencies</strong></summary>

**npm**

[![@playwright/test 1.66.1](https://img.shields.io/static/v1?style=for-the-badge&label=%40playwright%2Ftest&message=1.66.1&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/@playwright/test)
[![@types/d3-contour 3.0.6](https://img.shields.io/static/v1?style=for-the-badge&label=%40types%2Fd3-contour&message=3.0.6&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/@types/d3-contour)
[![@types/matter-js 0.20.2](https://img.shields.io/static/v1?style=for-the-badge&label=%40types%2Fmatter-js&message=0.20.2&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/@types/matter-js)
[![@types/react 19.3.4](https://img.shields.io/static/v1?style=for-the-badge&label=%40types%2Freact&message=19.3.4&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/@types/react)
[![@types/react-dom 19.3.0](https://img.shields.io/static/v1?style=for-the-badge&label=%40types%2Freact-dom&message=19.3.0&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/@types/react-dom)
[![@types/three 0.187.0](https://img.shields.io/static/v1?style=for-the-badge&label=%40types%2Fthree&message=0.187.0&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/@types/three)
[![gltf-validator 2.0.0-dev.3.10](https://img.shields.io/static/v1?style=for-the-badge&label=gltf-validator&message=2.0.0-dev.3.10&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/gltf-validator)
[![openapi-typescript 7.13.0](https://img.shields.io/static/v1?style=for-the-badge&label=openapi-typescript&message=7.13.0&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/openapi-typescript)
[![prettier 3.10.3](https://img.shields.io/static/v1?style=for-the-badge&label=prettier&message=3.10.3&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/prettier)
[![typescript 5.9.3](https://img.shields.io/static/v1?style=for-the-badge&label=typescript&message=5.9.3&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/typescript)
[![vite 8.4.4](https://img.shields.io/static/v1?style=for-the-badge&label=vite&message=8.4.4&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/vite)
[![vitest 5.1.2](https://img.shields.io/static/v1?style=for-the-badge&label=vitest&message=5.1.2&color=4256ae&labelColor=18213b)](https://www.npmjs.com/package/vitest)

**Python**

[![httpx 0.29.0](https://img.shields.io/static/v1?style=for-the-badge&label=httpx&message=0.29.0&color=027765&labelColor=18213b)](https://pypi.org/project/httpx)
[![pytest 9.2.0](https://img.shields.io/static/v1?style=for-the-badge&label=pytest&message=9.2.0&color=027765&labelColor=18213b)](https://pypi.org/project/pytest)
[![ruff 0.17.8](https://img.shields.io/static/v1?style=for-the-badge&label=ruff&message=0.17.8&color=027765&labelColor=18213b)](https://pypi.org/project/ruff)

</details>

<details>
<summary><strong>Optional segmentation packages</strong></summary>

**Python**

[![sam-2 1.0 @ 2b90b9f](https://img.shields.io/static/v1?style=for-the-badge&label=sam-2&message=1.0%20%40%202b90b9f&color=027765&labelColor=18213b)](https://github.com/facebookresearch/sam2/tree/2b90b9f5ceec907a1c18123530e92e794ad901a4)
[![segment-anything 1.0](https://img.shields.io/static/v1?style=for-the-badge&label=segment-anything&message=1.0&color=027765&labelColor=18213b)](https://pypi.org/project/segment-anything)
[![torch 2.14.1+cpu](https://img.shields.io/static/v1?style=for-the-badge&label=torch&message=2.14.1%2Bcpu&color=027765&labelColor=18213b)](https://pypi.org/project/torch)
[![torchvision 0.29.1+cpu](https://img.shields.io/static/v1?style=for-the-badge&label=torchvision&message=0.29.1%2Bcpu&color=027765&labelColor=18213b)](https://pypi.org/project/torchvision)

</details>

The Python `sam2` extra includes `sam`. The frontend declares no extra peer or optional packages. Model choices and file checks are in the [segmentation guide](docs/guide.md#optional-segmentation).

<p align="center">Made with ❤ by <a href="https://github.com/H0NEYP0T-466">H0NEYP0T-466</a></p>
