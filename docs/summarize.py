"""Summarize the full synthetic experiment exported by Chromium."""

import csv
from pathlib import Path
from statistics import mean, stdev

rows = list(csv.DictReader(Path(__file__).with_name("results.csv").open()))
assert len(rows) == 135 and all(r["fallback"] == "false" for r in rows)


def stats(group, k):
    values = [float(row[k]) for row in group]
    return f"{mean(values):.3f} ± {stdev(values):.3f}"


for name in ("Mug", "Book", "Star"):
    for mode in ("box", "hull", "contour"):
        group = [r for r in rows if r["object"] == name and r["mode"] == mode]
        a = group[0]

        def scenario(s):
            g = [r for r in group if r["scenario"] == s]
            assert len(g) == 5
            return g

        print(
            "|",
            name,
            "|",
            mode,
            "|",
            a["parts"],
            "|",
            round(float(a["mask_iou"]), 3),
            "|",
            round(float(a["shape_iou"]), 3),
            "|",
            mean(float(r["gap_px"]) for r in scenario("drop")),
            "|",
            mean(float(r["gap_px"]) for r in scenario("throw")),
            "|",
            stats(scenario("stress"), "mean_step_ms"),
            "|",
            stats(scenario("stress"), "mean_fps"),
            "|",
        )
