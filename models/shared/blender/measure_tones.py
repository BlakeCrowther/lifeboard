"""tone-read: how much colour and shading a model's renders carry, so a flat two-colour model shows as a number.
Usage: blender -b --factory-startup --python models/shared/blender/measure_tones.py -- <out.json> <render.png>...
Reads QA renders (qa_render.py turn_*.png or look_*.png: the model on the fixed rig's plain backdrop), masks the model
by its difference from the backdrop colour in the corners, and reports per image and as a mean:
- value_spread: CIE L* 90th minus 10th percentile on the model (0-100). Flat fills under the QA light sit low.
- tones: distinct colours covering at least 1% of the model, in CIE Lab bins 6 L* x 8 a* x 8 b* units wide.
Higher is richer on both; compare a model with itself before and after a change, not across species."""

import json
import sys

import bpy
import numpy as np

argv = sys.argv[sys.argv.index("--") + 1 :]
out_path, paths = argv[0], argv[1:]


def srgb_to_lab(rgb: np.ndarray) -> np.ndarray:
    """CIE Lab of sRGB in 0-1; its L* is check_spec.lightness() (the palette rule), vectorised."""
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    m = np.array(
        [[0.4124, 0.3576, 0.1805], [0.2126, 0.7152, 0.0722], [0.0193, 0.1192, 0.9505]]
    )
    xyz = lin @ m.T / np.array([0.95047, 1.0, 1.08883])
    f = np.where(xyz > 0.008856, np.cbrt(xyz), 7.787 * xyz + 16 / 116)
    return np.stack(
        [
            116 * f[..., 1] - 16,
            500 * (f[..., 0] - f[..., 1]),
            200 * (f[..., 1] - f[..., 2]),
        ],
        -1,
    )


def read(path: str) -> dict:
    img = bpy.data.images.load(path)
    w, h = int(img.size[0]), int(img.size[1])
    buf = np.empty(w * h * 4, np.float32)
    img.pixels.foreach_get(buf)
    px = buf.reshape(h, w, 4)[..., :3]
    bpy.data.images.remove(img)
    lab = srgb_to_lab(np.clip(px, 0, 1))
    corners = np.concatenate(
        [lab[:4, :4], lab[-4:, -4:], lab[:4, -4:], lab[-4:, :4]]
    ).reshape(-1, 3)
    bg = np.median(corners, 0)
    model = np.linalg.norm(lab - bg, axis=-1) > 12
    # drop a 2 px rim: anti-aliased edges blend into the backdrop and would read as extra tones
    inner = model.copy()
    for ax in (0, 1):
        for sh in (-2, 2):
            inner &= np.roll(model, sh, axis=ax)
    n = int(inner.sum())
    if n < 200:
        return {"path": path, "pixels": n, "value_spread": 0, "tones": 0}
    lv = lab[..., 0][inner]
    q = np.floor(lab[inner] / np.array([6, 8, 8])).astype(int)
    _, counts = np.unique(q, axis=0, return_counts=True)
    return {
        "path": path,
        "pixels": n,
        "value_spread": round(float(np.percentile(lv, 90) - np.percentile(lv, 10)), 1),
        "tones": int((counts >= 0.01 * n).sum()),
    }


rows = [read(p) for p in paths]
keys = ("value_spread", "tones")
mean = {k: round(float(np.mean([r[k] for r in rows])), 3) for k in keys}
json.dump({"mean": mean, "images": rows}, open(out_path, "w"), indent=1)
print("TONES", json.dumps(mean))
