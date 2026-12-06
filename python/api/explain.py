# python/api/explain.py — a model of the cells, and Shapley explanations of it
import threading
import numpy as np
import shapiq
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split


class CellModel:
    """Predicts the cluster of a cell from a panel of genes, and explains its predictions."""

    def __init__(self, adata, genes, seed=0):
        self.genes = list(genes)
        X = adata.raw[:, self.genes].X
        self.X = (X.toarray() if hasattr(X, "toarray") else np.asarray(X)).astype(np.float32)
        self.y = adata.obs["cluster"].cat.codes.to_numpy()
        self.labels = [str(c) for c in adata.obs["cluster"].cat.categories]
        Xtr, Xte, ytr, yte = train_test_split(self.X, self.y, test_size=0.25,
                                               stratify=self.y, random_state=seed)
        self.model = RandomForestClassifier(n_estimators=100, max_depth=8,
                                            random_state=seed).fit(Xtr, ytr)
        self.accuracy = float(self.model.score(Xte, yte))
        self._explainers = {}
        self._lock = threading.Lock()

    def _explainer(self, cls, index, order):
        key = (cls, index, order)
        if key not in self._explainers:
            self._explainers[key] = shapiq.TreeExplainer(
                model=self.model, index=index, max_order=order, class_index=cls)
        return self._explainers[key]

    def shapley_values(self, cells, cls):
        """Shapley values of every gene, for P(cluster = cls), for each cell in `cells`."""
        with self._lock:
            ex = self._explainer(cls, "SV", 1)
            return [np.round(ex.explain(self.X[i]).get_n_order_values(1), 4).tolist() for i in cells]

    def explain_cell(self, i, top_pairs=15):
        """Main effects and pairwise interactions (k-SII) for the cluster the model predicts for cell i."""
        with self._lock:
            proba = self.model.predict_proba(self.X[i:i + 1])[0]
            cls = int(np.argmax(proba))
            iv = self._explainer(cls, "k-SII", 2).explain(self.X[i])
        main = iv.get_n_order_values(1)
        pair = iv.get_n_order_values(2)
        iu = np.triu_indices(len(self.genes), 1)
        vals = pair[iu]
        strongest = np.argsort(-np.abs(vals))[:top_pairs]
        return {
            "cell": int(i), "cluster": self.labels[cls], "cluster_code": cls,
            "true_cluster": self.labels[self.y[i]], "probability": float(proba[cls]),
            "baseline": float(iv.baseline_value), "genes": self.genes,
            "main": np.round(main, 4).tolist(),
            "pairs": [[int(iu[0][k]), int(iu[1][k]), round(float(vals[k]), 4)] for k in strongest],
        }
