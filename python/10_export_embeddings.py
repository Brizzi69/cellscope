"""
Part 4 — dimensionality-reduction embeddings, quality measures, and export.

Choices made (D1-D3):
  D1: input = first 30 PCs (noise-filtered, matches cluster step).
      Methods: t-SNE (perplexity 30, pca init) + UMAP n_neighbors study
      (5, 15, 50) + 2nd seed for n_neighbors=15 → satisfies R2.
  D2: trustworthiness (global, option a) + knn_preservation (per-cell,
      option b, k=15).  PCA gets no per-cell score (reference space).
  D3: Procrustes rotation to PCA reference (option b) so morphs look
      meaningful and orientations are comparable.
"""

import time
import numpy as np
import scanpy as sc
import umap as umap_lib
from sklearn.manifold import TSNE, trustworthiness
from sklearn.neighbors import NearestNeighbors
from scipy.linalg import orthogonal_procrustes

from contract import OUT, load_manifest, save_manifest
H5  = "out/03_clustered.h5ad"

# ── load ──────────────────────────────────────────────────────────────────────
adata = sc.read_h5ad(H5)
Xp    = adata.obsm["X_pca"][:, :30].astype(np.float64)
N     = Xp.shape[0]
print(f"Input: {N} cells × 30 PCs")

# ── helpers ───────────────────────────────────────────────────────────────────
def to_unit_cube(E):
    c = E.mean(axis=0); E = E - c
    s = float(np.abs(E).max())
    return E / s, c.tolist(), float(s)

def knn_arr(X, k):
    return NearestNeighbors(n_neighbors=k + 1, algorithm="ball_tree") \
           .fit(X).kneighbors(X, return_distance=False)[:, 1:]

def knn_preservation(high_idx, X_low, k=15):
    low_idx = knn_arr(X_low, k)
    return np.array([len(set(high_idx[i]) & set(low_idx[i])) / k
                     for i in range(len(high_idx))], dtype=np.float32)

def procrustes_to(E, ref):
    Ec  = E   - E.mean(axis=0)
    Rc  = ref - ref.mean(axis=0)
    R, _ = orthogonal_procrustes(Ec, Rc)
    return Ec @ R

# ── KNN in input space (for J4 comparison view) ───────────────────────────────
K = 15
print("Computing input-space KNN …")
knn_input = knn_arr(Xp, K)
knn_input.astype("<u4").tofile(f"{OUT}/knn_pca_15.u32")
print(f"  saved knn_pca_15.u32 ({N}×{K} uint32)")

# ── PCA reference (already exported; just measure quality) ────────────────────
pca_raw = adata.obsm["X_pca"][:, :3].astype(np.float64)
pca_aligned, pca_c, pca_s = to_unit_cube(pca_raw.copy())

tw_pca = float(trustworthiness(Xp, pca_aligned, n_neighbors=K))
print(f"PCA trustworthiness: {tw_pca:.4f}")

# ── Configurations to run ─────────────────────────────────────────────────────
configs = {
    "tsne_p30": {
        "method": "tsne",
        "params": {"n_components": 3, "perplexity": 30, "init": "pca", "random_state": 0},
    },
    "umap_nn5": {
        "method": "umap",
        "params": {"n_components": 3, "n_neighbors": 5,  "min_dist": 0.3, "random_state": 0},
    },
    "umap_nn15": {
        "method": "umap",
        "params": {"n_components": 3, "n_neighbors": 15, "min_dist": 0.3, "random_state": 0},
    },
    "umap_nn50": {
        "method": "umap",
        "params": {"n_components": 3, "n_neighbors": 50, "min_dist": 0.3, "random_state": 0},
    },
    "umap_nn15_s1": {
        "method": "umap",
        "params": {"n_components": 3, "n_neighbors": 15, "min_dist": 0.3, "random_state": 1},
    },
}

# ── Run embeddings ─────────────────────────────────────────────────────────────
results = {}
for name, cfg in configs.items():
    t0 = time.time()
    print(f"Running {name} …", flush=True)
    if cfg["method"] == "tsne":
        E = TSNE(**cfg["params"]).fit_transform(Xp)
    else:
        E = umap_lib.UMAP(**cfg["params"]).fit_transform(Xp)
    elapsed = time.time() - t0
    print(f"  done in {elapsed:.1f}s")

    # Procrustes-align to PCA
    E_proc = procrustes_to(E, pca_raw)
    E_norm, c, s = to_unit_cube(E_proc)

    tw = float(trustworthiness(Xp, E_norm, n_neighbors=K))
    pres = knn_preservation(knn_input, E_norm, k=K)
    print(f"  trustworthiness={tw:.4f}  pres_mean={pres.mean():.3f}")

    results[name] = {
        "E": E_norm,
        "pres": pres,
        "center": c,
        "scale": s,
        "trustworthiness": round(tw, 4),
        "params": cfg["params"],
        "method": cfg["method"],
        "runtime_s": round(elapsed, 1),
    }

# ── Load and update manifest ───────────────────────────────────────────────────
manifest = load_manifest()

manifest.setdefault("obs", {})
manifest["knn"] = {"file": "knn_pca_15.u32", "k": K, "space": "PCA, 30 PCs"}

# Update PCA entry with trustworthiness
manifest["embeddings"]["pca"]["trustworthiness"] = round(tw_pca, 4)

for name, r in results.items():
    fname = f"emb_{name}.f32"
    r["E"].astype("<f4").tofile(f"{OUT}/{fname}")

    pres_fname = f"obs_knnpres_{name}.u8"
    np.round(r["pres"] * 255).astype(np.uint8).tofile(f"{OUT}/{pres_fname}")

    manifest["embeddings"][name] = {
        "file": fname,
        "method": r["method"],
        "params": r["params"],
        "normalisation": {"center": r["center"], "scale": r["scale"]},
        "trustworthiness": r["trustworthiness"],
        "runtime_s": r["runtime_s"],
    }
    manifest["obs"][f"knnpres_{name}"] = {
        "file": pres_fname,
        "type": "float01",
        "range": [0, 1],
    }
    print(f"  exported {fname}  {pres_fname}")

save_manifest(manifest)
print("manifest.json updated")
print("Done.")
