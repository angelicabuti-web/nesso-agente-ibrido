"""Motore pandas: carica tutto il CSV in memoria, lo pulisce e aggrega."""

import pandas as pd

from .schema import (AREAS, COLUMNS, MAX_FIRST_RESPONSE, MAX_RESOLUTION, METRICS,
                     TOP_GROUPS, validate)

AREA_BY_FOLD = {value.casefold(): value for value in AREAS}


class PandasEngine:
    name = "pandas"

    def __init__(self):
        self._key = None
        self._data = None

    def _clean(self, path):
        original = pd.read_csv(path, dtype=str, keep_default_na=False)
        unique = original.drop_duplicates("ticket_id", keep="first")
        records = unique.copy()
        for column in COLUMNS.values():
            records[column] = records[column].str.strip()
        records["area_prodotto"] = records["area_prodotto"].map(lambda value: AREA_BY_FOLD.get(value.casefold(), value))
        for column in ("canale", "stato"):
            records[column] = records[column].str.lower()

        iso = pd.to_datetime(records["data_apertura"], format="%Y-%m-%d", errors="coerce")
        local = pd.to_datetime(records["data_apertura"], format="%d/%m/%Y", errors="coerce")
        records["date"] = iso.fillna(local)
        for column, maximum in (("prima_risposta_ore", MAX_FIRST_RESPONSE), ("risoluzione_ore", MAX_RESOLUTION)):
            values = pd.to_numeric(records[column], errors="coerce")
            records[column] = values.where(values.ge(0) & values.le(maximum))
        satisfaction = pd.to_numeric(records["soddisfazione"], errors="coerce")
        records["soddisfazione"] = satisfaction.where(satisfaction.ge(1) & satisfaction.le(5))
        records.loc[records["stato"] != "risolta", "risoluzione_ore"] = float("nan")

        def out_of_range(column, maximum):
            values = pd.to_numeric(unique[column], errors="coerce")
            return int((values.lt(0) | values.gt(maximum)).sum())

        quality = {
            "righe_originali": len(original),
            "duplicati_eliminati": len(original) - len(records),
            "date_non_valide": int(records["date"].isna().sum()),
            "prima_risposta_negativa_o_fuori_scala": out_of_range("prima_risposta_ore", MAX_FIRST_RESPONSE),
            "risoluzione_negativa_o_fuori_scala": out_of_range("risoluzione_ore", MAX_RESOLUTION),
            "prima_risposta_mancante": int(records["prima_risposta_ore"].isna().sum()),
        }
        return records, quality

    def compute(self, path, stamp, metric, dimension):
        validate(metric, dimension)
        if self._key != (path, stamp):
            self._data = self._clean(path)
            self._key = (path, stamp)
        records, quality = self._data
        dated = records[records["date"].notna()].copy()
        start = dated["date"].min().date().isoformat()
        end = dated["date"].max().date().isoformat()
        dated["group"] = dated["date"].dt.strftime("%Y-%m") if dimension == "month" else dated[COLUMNS[dimension]]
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
            # A parità di valore l'etichetta decide l'ordine, così i motori coincidono.
            grouped = grouped.reset_index().set_axis(["group", "value"], axis=1)
            grouped = grouped.sort_values(["value", "group"], ascending=[False, True]).head(TOP_GROUPS)
            grouped = grouped.set_index("group")["value"]
        return {
            "labels": [str(label) for label in grouped.index],
            "values": [float(value) for value in grouped.values],
            "valid_rows": len(dated), "period": (start, end), "cleaning": quality,
        }
