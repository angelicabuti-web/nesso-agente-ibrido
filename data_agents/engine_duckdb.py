"""Motore DuckDB: legge il CSV con SQL, pulisce in una tabella e aggrega in SQL.

I dati non passano da oggetti Python: DuckDB lavora a colonne, in parallelo e può
scrivere su disco se la memoria non basta. Per questo scala meglio di pandas.

Il CSV pulito è salvato in un file DuckDB persistente, usato come cache: i worker
(e i riavvii) lo aprono in sola lettura senza rileggere il CSV. Il nome del file
contiene un'impronta di sorgente (percorso, data di modifica, dimensione) e dell'SQL
di pulizia: se uno di questi cambia, si costruisce un file nuovo e quelli vecchi
vengono eliminati. Il file si costruisce con un nome temporaneo e poi si rinomina,
così due worker non si trovano mai davanti un file a metà.
"""

import hashlib
import os
from pathlib import Path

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


DEFAULT_CACHE_DIR = Path(__file__).resolve().parent / ".cache"


def cache_dir():
    return Path(os.environ.get("NESSO_DATA_CACHE_DIR") or DEFAULT_CACHE_DIR)


def cache_file(directory, path, stamp):
    """Nome del file cache: cambia quando cambiano sorgente, data, dimensione o SQL di pulizia."""
    fingerprint = f"{Path(path).resolve()}|{stamp[0]}|{stamp[1]}|{CLEAN_SQL}"
    return Path(directory) / f"tickets-{hashlib.sha256(fingerprint.encode()).hexdigest()[:16]}.duckdb"


def build_cache(path, target):
    """Legge il CSV, lo pulisce e salva tabella e statistiche di qualità in un file nuovo."""
    target.parent.mkdir(parents=True, exist_ok=True)
    temporary = target.with_name(f"{target.name}.{os.getpid()}.tmp")
    temporary.unlink(missing_ok=True)
    connection = duckdb.connect(str(temporary))
    try:
        connection.execute(CLEAN_SQL, [str(path)])
        original = connection.execute("SELECT count(*) FROM read_csv(?, all_varchar = true, header = true)", [str(path)]).fetchone()[0]
        connection.execute(f"""
            CREATE TABLE quality AS SELECT {original} AS righe_originali, {original} - count(*) AS duplicati_eliminati,
                   count(*) FILTER (date IS NULL) AS date_non_valide,
                   count(*) FILTER (prima_raw < 0 OR prima_raw > {MAX_FIRST_RESPONSE}) AS prima_risposta_negativa_o_fuori_scala,
                   count(*) FILTER (risoluzione_raw < 0 OR risoluzione_raw > {MAX_RESOLUTION}) AS risoluzione_negativa_o_fuori_scala,
                   count(*) FILTER (prima_risposta_ore IS NULL) AS prima_risposta_mancante
            FROM tickets""")
        connection.execute("CHECKPOINT")
    except Exception:
        connection.close()
        temporary.unlink(missing_ok=True)
        raise
    connection.close()
    try:
        if target.exists():  # un altro worker ha finito prima: il suo file è equivalente
            temporary.unlink(missing_ok=True)
        else:
            os.replace(temporary, target)
    except OSError:
        temporary.unlink(missing_ok=True)


def remove_old_caches(directory, keep):
    """Elimina le cache di sorgenti o versioni precedenti; se un altro worker le usa ancora, resta."""
    for old in Path(directory).glob("tickets-*.duckdb"):
        if old != keep:
            try:
                old.unlink()
            except OSError:
                pass


class DuckDBEngine:
    name = "duckdb"

    def __init__(self, directory=None):
        self._directory = Path(directory) if directory else cache_dir()
        self._connection = None
        self._key = None
        self._quality = None
        self.cache_hit = None  # True se l'ultimo caricamento ha riusato il file senza rileggere il CSV

    def _load(self, path, stamp):
        target = cache_file(self._directory, path, stamp)
        self.cache_hit = target.exists()
        if not self.cache_hit:
            build_cache(path, target)
            remove_old_caches(self._directory, target)
        if self._connection is not None:
            self._connection.close()
        self._connection = duckdb.connect(str(target), read_only=True)
        self._quality = dict(zip(
            ("righe_originali", "duplicati_eliminati", "date_non_valide", "prima_risposta_negativa_o_fuori_scala",
             "risoluzione_negativa_o_fuori_scala", "prima_risposta_mancante"),
            self._connection.execute("SELECT * FROM quality").fetchone()))

    def compute(self, path, stamp, metric, dimension):
        validate(metric, dimension)
        if self._key != (path, stamp):
            self._load(path, stamp)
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
