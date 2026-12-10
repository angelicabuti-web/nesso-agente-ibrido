"""Pulizia, aggregazione e cache dei ticket sintetici."""

from functools import lru_cache
from pathlib import Path

import pandas as pd

from .charts import make_chart


CSV = Path(__file__).resolve().parents[1] / "data" / "richieste_supporto_nesso.csv"
DIMENSIONS = {
    "month": "Mese",
    "area": "Area del prodotto",
    "campus": "Campus fittizio",
    "channel": "Canale",
    "status": "Stato",
    "category": "Categoria",
}
METRICS = {
    "count": ("Ticket", None),
    "mean_first_response": ("Prima risposta media (ore)", "prima_risposta_ore"),
    "mean_resolution": ("Risoluzione media (ore)", "risoluzione_ore"),
    "mean_satisfaction": ("Soddisfazione media (1–5)", "soddisfazione"),
}
COLUMNS = {"area": "area_prodotto", "campus": "campus", "channel": "canale", "status": "stato", "category": "categoria"}
AREAS = {value.casefold(): value for value in ["Chat IA", "Schede", "Diario", "Supporto umano", "Account"]}


@lru_cache(maxsize=2)
def clean_data(mtime_ns, size):
    original = pd.read_csv(CSV, dtype=str, keep_default_na=False)
    unique = original.drop_duplicates("ticket_id", keep="first")
    records = unique.copy()
    for column in COLUMNS.values():
        records[column] = records[column].str.strip()
    records["area_prodotto"] = records["area_prodotto"].map(lambda value: AREAS.get(value.casefold(), value))
    for column in ("canale", "stato"):
        records[column] = records[column].str.lower()

    iso = pd.to_datetime(records["data_apertura"], format="%Y-%m-%d", errors="coerce")
    local = pd.to_datetime(records["data_apertura"], format="%d/%m/%Y", errors="coerce")
    records["date"] = iso.fillna(local)
    for column, maximum in (("prima_risposta_ore", 240), ("risoluzione_ore", 720)):
        values = pd.to_numeric(records[column], errors="coerce")
        records[column] = values.where(values.ge(0) & values.le(maximum))
    satisfaction = pd.to_numeric(records["soddisfazione"], errors="coerce")
    records["soddisfazione"] = satisfaction.where(satisfaction.ge(1) & satisfaction.le(5))
    records.loc[records["stato"] != "risolta", "risoluzione_ore"] = float("nan")
    quality = {
        "righe_originali": len(original),
        "duplicati_eliminati": len(original) - len(records),
        "date_non_valide": int(records["date"].isna().sum()),
        "prima_risposta_negativa_o_fuori_scala": int(pd.to_numeric(unique["prima_risposta_ore"], errors="coerce").pipe(lambda s: (s.lt(0) | s.gt(240))).sum()),
        "risoluzione_negativa_o_fuori_scala": int(pd.to_numeric(unique["risoluzione_ore"], errors="coerce").pipe(lambda s: (s.lt(0) | s.gt(720))).sum()),
        "prima_risposta_mancante": int(records["prima_risposta_ore"].isna().sum()),
    }
    return records, quality


@lru_cache(maxsize=32)
def analyze_cached(metric, dimension, mtime_ns, size):
    if metric not in METRICS or dimension not in DIMENSIONS:
        raise ValueError("Metrica o dimensione non supportata")
    records, quality = clean_data(mtime_ns, size)
    dated = records[records["date"].notna()].copy()
    start = dated["date"].min().date().isoformat()
    end = dated["date"].max().date().isoformat()
    if dimension == "month":
        dated["group"] = dated["date"].dt.strftime("%Y-%m")
    else:
        dated["group"] = dated[COLUMNS[dimension]]
    column = METRICS[metric][1]
    if metric == "mean_resolution":
        dated = dated[dated["stato"] == "risolta"]
    if column:
        dated = dated[dated[column].notna()]
        grouped = dated.groupby("group")[column].mean()
    else:
        grouped = dated.groupby("group").size()
    if dimension == "month":
        grouped = grouped.sort_index()
    else:
        grouped = grouped.sort_values(ascending=False).head(12)
    if grouped.empty:
        raise ValueError("Nessun ticket valido per questa analisi")
    labels = [str(label) for label in grouped.index]
    values = [round(float(value), 2) for value in grouped.values]
    chart = make_chart(labels, values, METRICS[metric][0], DIMENSIONS[dimension], len(dated), is_count=metric == "count")
    return {
        "metric": metric, "dimension": dimension, "metric_label": METRICS[metric][0],
        "dimension_label": DIMENSIONS[dimension], "period": {"from": start, "to": end},
        "valid_rows": len(dated), "cleaning": quality,
        "points": [{"label": label, "value": value} for label, value in zip(labels, values)],
        "chart": chart,
        "note": "Ticket sintetici; sono esclusi i duplicati e le date non valide. Per le medie sono esclusi i valori assenti e fuori scala. La risoluzione media considera soltanto ticket risolti.",
    }


def analyze(request):
    if not isinstance(request, dict):
        raise ValueError("Richiesta non valida")
    info = CSV.stat()
    return analyze_cached(request.get("metric", "count"), request.get("dimension", "month"), info.st_mtime_ns, info.st_size)
