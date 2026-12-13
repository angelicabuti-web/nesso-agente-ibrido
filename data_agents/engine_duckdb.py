"""Motore DuckDB: legge il CSV con SQL, pulisce in una tabella e aggrega in SQL.

I dati non passano da oggetti Python: DuckDB lavora a colonne, in parallelo e può
scrivere su disco se la memoria non basta. Per questo scala meglio di pandas.
"""

import duckdb

from .schema import (AREAS, COLUMNS, MAX_FIRST_RESPONSE, MAX_RESOLUTION, METRICS,
                     TOP_GROUPS, validate)

AREA_CASE = " ".join(f"WHEN '{area.casefold()}' THEN '{area}'" for area in AREAS)
CLEAN_SQL = f"""
CREATE OR REPLACE TABLE tickets AS
WITH raw AS (
    SELECT *, row_number() OVER () AS line FROM read_csv(?, all_varchar = true, header = true)
), unique_rows AS (
    SELECT * FROM raw QUALIFY row_number() OVER (PARTITION BY ticket_id ORDER BY line) = 1
), typed AS (
    SELECT
        trim(campus) AS campus,
        CASE lower(trim(area_prodotto)) {AREA_CASE} ELSE trim(area_prodotto) END AS area_prodotto,
        lower(trim(canale)) AS canale,
        trim(categoria) AS categoria,
        lower(trim(stato)) AS stato,
        coalesce(try_strptime(data_apertura, '%Y-%m-%d'), try_strptime(data_apertura, '%d/%m/%Y')) AS date,
        try_cast(prima_risposta_ore AS DOUBLE) AS prima_raw,
        try_cast(risoluzione_ore AS DOUBLE) AS risoluzione_raw,
        try_cast(soddisfazione AS DOUBLE) AS soddisfazione_raw
    FROM unique_rows
)
SELECT
    campus, area_prodotto, canale, categoria, stato, date,
    CASE WHEN prima_raw BETWEEN 0 AND {MAX_FIRST_RESPONSE} THEN prima_raw END AS prima_risposta_ore,
    CASE WHEN stato = 'risolta' AND risoluzione_raw BETWEEN 0 AND {MAX_RESOLUTION} THEN risoluzione_raw END AS risoluzione_ore,
    CASE WHEN soddisfazione_raw BETWEEN 1 AND 5 THEN soddisfazione_raw END AS soddisfazione,
    prima_raw, risoluzione_raw,
    strftime(date, '%Y-%m') AS month
FROM typed
"""


class DuckDBEngine:
    name = "duckdb"

    def __init__(self):
        self._connection = duckdb.connect()
        self._key = None
        self._quality = None

    def _load(self, path):
        connection = self._connection
        connection.execute(CLEAN_SQL, [str(path)])
        original = connection.execute("SELECT count(*) FROM read_csv(?, all_varchar = true, header = true)", [str(path)]).fetchone()[0]
        kept, bad_dates, first_out, resolution_out, first_missing = connection.execute(f"""
            SELECT count(*), count(*) FILTER (date IS NULL),
                   count(*) FILTER (prima_raw < 0 OR prima_raw > {MAX_FIRST_RESPONSE}),
                   count(*) FILTER (risoluzione_raw < 0 OR risoluzione_raw > {MAX_RESOLUTION}),
                   count(*) FILTER (prima_risposta_ore IS NULL)
            FROM tickets""").fetchone()
        self._quality = {
            "righe_originali": original,
            "duplicati_eliminati": original - kept,
            "date_non_valide": bad_dates,
            "prima_risposta_negativa_o_fuori_scala": first_out,
            "risoluzione_negativa_o_fuori_scala": resolution_out,
            "prima_risposta_mancante": first_missing,
        }

    def compute(self, path, stamp, metric, dimension):
        validate(metric, dimension)
        if self._key != (path, stamp):
            self._load(path)
            self._key = (path, stamp)
        connection = self._connection
        start, end = connection.execute("SELECT min(date), max(date) FROM tickets WHERE date IS NOT NULL").fetchone()
        group = "month" if dimension == "month" else COLUMNS[dimension]
        column = METRICS[metric][1]
        conditions = ["date IS NOT NULL"]
        if metric == "mean_resolution":
            conditions.append("stato = 'risolta'")
        if column:
            conditions.append(f"{column} IS NOT NULL")
        value = f"avg({column})" if column else "count(*)"
        order = "ORDER BY label" if dimension == "month" else f"ORDER BY value DESC, label LIMIT {TOP_GROUPS}"
        rows = connection.execute(f"""
            SELECT {group} AS label, {value} AS value, count(*) AS n FROM tickets
            WHERE {' AND '.join(conditions)} GROUP BY label {order}""").fetchall()
        valid_rows = connection.execute(f"SELECT count(*) FROM tickets WHERE {' AND '.join(conditions)}").fetchone()[0]
        return {
            "labels": [str(label) for label, _, _ in rows],
            "values": [float(v) for _, v, _ in rows],
            "valid_rows": valid_rows,
            "period": (start.date().isoformat(), end.date().isoformat()),
            "cleaning": dict(self._quality),
        }
