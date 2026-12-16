"""Confronto pandas e DuckDB su CSV di dimensioni crescenti: tempo e memoria.

Uso dalla radice del progetto:
    python -m data_agents.benchmark                      # da 1.620 a 1.620.000 righe
    python -m data_agents.benchmark --sizes 1620,162000  # dimensioni scelte
Ogni misura parte in un processo nuovo, così la memoria di un motore non falsa l'altro.
Il risultato viene stampato e salvato in docs/benchmark.md.
"""

import argparse
import csv
import json
import os
import subprocess
import sys
import tempfile
import time
from pathlib import Path

from .schema import DIMENSIONS, METRICS

ROOT = Path(__file__).resolve().parents[1]
BASE_CSV = ROOT / "data" / "richieste_supporto_nesso.csv"
DEFAULT_SIZES = (1_620, 16_200, 162_000, 1_620_000)
ENGINES = ("pandas", "duckdb")
WARM_QUERIES = [(m, d) for m in METRICS for d in DIMENSIONS][:12]


def peak_memory_mb():
    try:
        import resource
        peak = resource.getrusage(resource.RUSAGE_SELF).ru_maxrss
        return peak / (1024 * 1024) if sys.platform == "darwin" else peak / 1024
    except ImportError:  # Windows
        try:
            import psutil
            return psutil.Process().memory_info().peak_wset / (1024 * 1024)
        except (ImportError, AttributeError):
            return None


def make_csv(path, rows):
    """Replica le righe del CSV demo con ticket_id nuovi, mantenendo la stessa quota di duplicati."""
    with BASE_CSV.open(newline="", encoding="utf-8") as handle:
        reader = csv.DictReader(handle)
        base = list(reader)
        fields = reader.fieldnames
    with open(path, "w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        for index in range(rows):
            row = dict(base[index % len(base)])
            row["ticket_id"] = f"{row['ticket_id']}-{index // len(base)}"
            writer.writerow(row)


def child(engine_name, path):
    """Misura in questo processo il primo calcolo (carica e pulisce) e quelli successivi."""
    from .analysis import create_engine
    engine = create_engine(engine_name)
    info = Path(path).stat()
    stamp = (info.st_mtime_ns, info.st_size)
    started = time.perf_counter()
    first = engine.compute(path, stamp, *WARM_QUERIES[0])
    cold = time.perf_counter() - started
    started = time.perf_counter()
    for metric, dimension in WARM_QUERIES[1:]:
        engine.compute(path, stamp, metric, dimension)
    warm = (time.perf_counter() - started) / (len(WARM_QUERIES) - 1)
    print(json.dumps({"cold_s": cold, "warm_s": warm, "peak_mb": peak_memory_mb(), "valid_rows": first["valid_rows"]}))


def measure(engine_name, path, cache):
    env = {**os.environ, "NESSO_DATA_CACHE_DIR": str(cache)}
    run = subprocess.run([sys.executable, "-X", "utf8", "-m", "data_agents.benchmark", "--child", engine_name, str(path)],
                         cwd=ROOT, capture_output=True, text=True, env=env)
    if run.returncode != 0:
        return {"error": (run.stderr.strip().splitlines() or ["errore"])[-1]}
    return json.loads(run.stdout.strip().splitlines()[-1])


def fmt(value, digits=2):
    return "n.d." if value is None else f"{value:.{digits}f}"


def main():
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--sizes", default=",".join(map(str, DEFAULT_SIZES)), help="numero di righe, separate da virgola")
    parser.add_argument("--child", nargs=2, metavar=("MOTORE", "CSV"), help=argparse.SUPPRESS)
    parser.add_argument("--no-save", action="store_true", help="non scrivere docs/benchmark.md")
    args = parser.parse_args()
    if args.child:
        child(*args.child)
        return

    lines = ["| Righe | File (MB) | Motore | Primo avvio: carica e pulisce (s) | Riavvio del worker (s) | Query successiva (s) | Memoria massima (MB) |", "| ---: | ---: | --- | ---: | ---: | ---: | ---: |"]
    with tempfile.TemporaryDirectory() as folder:
        for rows in (int(value) for value in args.sizes.split(",")):
            path = Path(folder) / f"ticket_{rows}.csv"
            make_csv(path, rows)
            size_mb = path.stat().st_size / (1024 * 1024)
            checks = set()
            for engine_name in ENGINES:
                cache = Path(folder) / f"cache_{rows}_{engine_name}"
                result = measure(engine_name, path, cache)  # primo avvio: nessuna cache
                restart = measure(engine_name, path, cache) if "error" not in result else result  # stessa cache di prima
                if "error" in result or "error" in restart:
                    message = (result if "error" in result else restart)["error"]
                    lines.append(f"| {rows:,} | {size_mb:.1f} | {engine_name} | errore: {message} | | | |".replace(",", "."))
                else:
                    checks.add(result["valid_rows"])
                    lines.append(f"| {rows:,} | {size_mb:.1f} | {engine_name} | {fmt(result['cold_s'])} | {fmt(restart['cold_s'])} | {fmt(result['warm_s'], 3)} | {fmt(result['peak_mb'], 0)} |".replace(",", "."))
                print(lines[-1], flush=True)
            if len(checks) > 1:
                raise SystemExit(f"I motori danno risultati diversi con {rows} righe: {checks}")
            path.unlink()

    report = "\n".join(lines)
    print("\n" + report)
    if not args.no_save:
        target = ROOT / "docs" / "benchmark.md"
        target.write_text("# Benchmark pandas e DuckDB\n\nGenerato da `python -m data_agents.benchmark`. "
                          "I ticket sono replicati dal CSV demo (stessa quota di duplicati e anomalie). "
                          "«Primo avvio» è la prima richiesta senza cache; «riavvio del worker» è la stessa richiesta in un processo nuovo: DuckDB riapre il file persistente, pandas deve rileggere e ripulire il CSV; «query successiva» è la media di 11 aggregazioni sugli stessi dati già caricati. "
                          "La memoria è il picco del processo, interprete e librerie compresi.\n\n" + report + "\n", encoding="utf-8")
        print(f"\nSalvato in {target.relative_to(ROOT)}")


if __name__ == "__main__":
    main()
