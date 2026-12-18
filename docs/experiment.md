# Collision geometry in Seg2Sim

How does a collision boundary affect silhouette accuracy, visible contact and runtime? This pilot isolates geometry using **synthetic** fixtures. It makes no claims about real camera performance or SAM.

## Reproduction

Install as in the README. From frontend run `FULL=1 npm run e2e` with Chromium available. Alternatively load New scene → Three-object lab → Experiment → Load example labels → 5 repeats → Run trials. Save the CSV and images. Run `python docs/summarize.py` from the root to validate the 135 rows and reproduce the summary. Opaque scene and mask IDs change each run.

The inputs are fixtures/source.png, empty.png and the three named binary masks. Separate polygon labels in fixtures/references.py were manually plotted from a half-size source preview, including the mug opening. These are approximate author annotations, without a second annotator. The input masks stay fixed across all modes. IoU uses the full-size reference against either the input mask or a Canvas union of actual engine pieces before repositioning. Red channel ≥128 indicates foreground. A failed contour is excluded.

For real data repeat with a fixed camera, mug, book and irregular object. Trace full-size reference PNGs independently of the model outputs and preserve holes. Upload them individually in Experiment. Archive original photos, inputs, scene directory, device, checkpoint, display refresh rate and browser with the CSV. Inspect shadows and texture separately from the fit metrics.

## Protocol

* Linux, Intel Core i7-6500U 2.50 GHz, four logical processors, HeadlessChrome 153.0.8010.12, Playwright, 960 × 600. There was no physical display in this run. The observed animation cadence was approximately 60 Hz.
* Simplification tolerance 1% of perimeter. Matter.js 0.20, mass 2, friction 0.65, restitution 0.24, default downward gravity (1, scale 0.001), zero initial speed and rotation, fixed 1/60 s. The trial runner uses its own settings independent of the inspector.
* For each object and mode, center the crop horizontally with the top at 10% of image height. Drop from rest or apply a single horizontal force of 0.025 at the mask centroid shifted upward by 35% of crop height. Different inertia and center offsets can change the resulting spin. The stress scenario starts 16 copies in a four-by-four tiled world with shared walls.
* Warm up 40 physics steps per condition. Each of five fresh trials runs 125 steps in groups of five per rendered frame. Timing brackets engine steps using performance.now. FPS uses animation frame timestamps, omitting the interval with contact readback. The stress renderer draws scaled sprites without outlines. FPS is capped and timing is noisy, especially for one body. Compare within scenarios.
* At the first floor collision read the pose immediately after the solver step. Rasterize the sprite past the floor and subtract the bottom edge of its last opaque row (alpha ≥128) from floor Y. Positive means a visible gap. Negative means penetration. The exported screenshot clips at the floor. Contact is discrete and includes solver effects.

## Observations

Means across five trials, with sample SD for stress timing. Gaps are in pixels, step times in ms. All 135 runs used the requested shape. [Raw measurements](results.csv) contain per-trial timing for every scenario.

| Object | Method | Parts | Mask IoU | Shape IoU | Drop gap | Throw gap | Stress step | Stress FPS |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| Mug | box | 1 | 0.989 | 0.794 | 0.0 | 25.0 | 0.053 ± 0.022 | 60.004 ± 0.008 |
| Mug | hull | 1 | 0.989 | 0.908 | -1.0 | -1.0 | 0.120 ± 0.035 | 59.998 ± 0.006 |
| Mug | contour | 2 | 0.989 | 0.906 | -2.0 | -2.0 | 0.042 ± 0.005 | 60.004 ± 0.008 |
| Book | box | 1 | 0.988 | 0.986 | 0.0 | -1.0 | 0.026 ± 0.006 | 59.544 ± 1.033 |
| Book | hull | 1 | 0.988 | 0.974 | -1.0 | -1.0 | 0.028 ± 0.001 | 60.010 ± 0.000 |
| Book | contour | 1 | 0.988 | 0.9 | -1.0 | -10.0 | 0.022 ± 0.005 | 60.004 ± 0.008 |
| Star | box | 1 | 0.972 | 0.438 | 0.0 | 19.0 | 0.031 ± 0.011 | 59.082 ± 1.270 |
| Star | hull | 1 | 0.972 | 0.655 | -4.0 | -3.0 | 0.040 ± 0.008 | 60.010 ± 0.000 |
| Star | contour | 4 | 0.972 | 0.963 | -4.0 | -3.0 | 0.073 ± 0.017 | 60.007 ± 0.006 |

The star gained 0.308 IoU going from hull to contour. Four parts cost more per stress step but kept near the browser frame cap. The box left a 19 px throw gap. The book favored a box. At this tolerance contour simplification cut the book corners enough to produce 10 px of penetration on the throw. For the mug a hull and contour gave similar overlap and neither could fit the interior hole. Its box visibly suspended the tilted sprite.

Use **simplified contour** as the general sandbox default for irregular silhouettes. Choose a box for near-rectangular books and try the hull for rounded objects. Tune tolerance on fresh photos before generalizing. Repeated deterministic poses test reproducibility, not the distribution of real throws.

### Mug at first floor contact

[Box](box.png) · [Hull](hull.png) · [Contour](contour.png)

### First mug–book contact from the original scene

Run `CONTACT=1 npm run e2e` in frontend to refresh these close-ups. The test steps the two-body example until the first active non-wall pair, draws the actual vertices, and crops the contact region. No drag input is involved.

[Box](contact-box.png) · [Hull](contact-hull.png) · [Contour](contact-contour.png)

In the box and hull views the flat mug base appears flush with the book. The box extends into the empty area below the handle and the hull spans diagonally from the handle to the base. The contour tracks the notch, but leaves a visible overlap along the tilted book edge where simplification cuts into the blue cover. These observations are qualitative.
