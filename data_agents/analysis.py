"""Analisi dei ticket sintetici: sceglie il motore dati, poi produce risultati e grafico."""

import os
from functools import lru_cache
from pathlib import Path

from .charts import make_chart
from .schema import DIMENSIONS, METRICS, validate

CSV = Path(__file__).resolve().parents[1] / "data" / "richieste_supporto_nesso.csv"
ENGINES = ("duckdb", "pandas")
_engines = {}


def create_engine(name):
    if name == "duckdb":
        from .engine_duckdb import DuckDBEngine
        return DuckDBEngine()
    if name == "pandas":
        from .engine_pandas import PandasEngine
        return PandasEngine()
    raise ValueError(f"Motore dati non supportato: {name}. Scegli tra {', '.join(ENGINES)}.")


def get_engine(name=None):
    name = name or os.environ.get("NESSO_DATA_ENGINE", "duckdb")
    if name not in _engines:
        _engines[name] = create_engine(name)
    return _engines[name]


@lru_cache(maxsize=32)
def analyze_cached(engine_name, metric, dimension, mtime_ns, size):
    result = get_engine(engine_name).compute(str(CSV), (mtime_ns, size), metric, dimension)
    if not result["labels"]:
        raise ValueError("Nessun ticket valido per questa analisi")
    labels = result["labels"]
    values = [round(value, 2) for value in result["values"]]
    chart = make_chart(labels, values, METRICS[metric][0], DIMENSIONS[dimension], result["valid_rows"], is_count=metric == "count")
    return {
        "metric": metric, "dimension": dimension, "metric_label": METRICS[metric][0],
        "dimension_label": DIMENSIONS[dimension], "period": {"from": result["period"][0], "to": result["period"][1]},
        "valid_rows": result["valid_rows"], "cleaning": result["cleaning"],
        "points": [{"label": label, "value": value} for label, value in zip(labels, values)],
        "chart": chart,
        "note": "Ticket sintetici; sono esclusi i duplicati e le date non valide. Per le medie sono esclusi i valori assenti e fuori scala. La risoluzione media considera soltanto ticket risolti.",
    }


def analyze(request):
    if not isinstance(request, dict):
        raise ValueError("Richiesta non valida")
    metric, dimension = request.get("metric", "count"), request.get("dimension", "month")
    validate(metric, dimension)
    name = os.environ.get("NESSO_DATA_ENGINE", "duckdb")
    if name not in ENGINES:
        raise ValueError(f"Motore dati non supportato: {name}. Scegli tra {', '.join(ENGINES)}.")
    info = CSV.stat()
    return analyze_cached(name, metric, dimension, info.st_mtime_ns, info.st_size)
