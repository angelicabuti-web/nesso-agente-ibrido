"""Il file DuckDB persistente: riuso al riavvio, aggiornamento quando il CSV cambia, lettori in parallelo."""

import shutil
import tempfile
import unittest
from pathlib import Path

from .analysis import CSV
from .engine_duckdb import DuckDBEngine


def stamp_of(path):
    info = Path(path).stat()
    return (info.st_mtime_ns, info.st_size)


class PersistentCache(unittest.TestCase):
    def setUp(self):
        self.folder = Path(tempfile.mkdtemp())
        self.cache = self.folder / "cache"
        self.csv = self.folder / "ticket.csv"
        shutil.copy(CSV, self.csv)

    def tearDown(self):
        shutil.rmtree(self.folder, ignore_errors=True)

    def run_engine(self, engine, metric="count", dimension="area"):
        return engine.compute(str(self.csv), stamp_of(self.csv), metric, dimension)

    def test_il_riavvio_riusa_il_file_senza_rileggere_il_csv(self):
        first = DuckDBEngine(self.cache)
        result = self.run_engine(first)
        self.assertFalse(first.cache_hit)
        self.assertEqual(len(list(self.cache.glob("tickets-*.duckdb"))), 1)

        # Nuovo oggetto = nuovo worker. Anche senza il CSV, i dati puliti restano disponibili.
        original = self.csv.read_bytes()
        stamp = stamp_of(self.csv)
        self.csv.unlink()
        second = DuckDBEngine(self.cache)
        again = second.compute(str(self.csv), stamp, "count", "area")
        self.assertTrue(second.cache_hit)
        self.assertEqual(again, result)
        self.csv.write_bytes(original)

    def test_se_il_csv_cambia_la_cache_si_aggiorna_e_quella_vecchia_sparisce(self):
        engine = DuckDBEngine(self.cache)
        before = self.run_engine(engine)
        old_files = set(self.cache.glob("tickets-*.duckdb"))

        text = self.csv.read_text(encoding="utf-8")
        columns = text.splitlines()[0].split(",")
        row = text.splitlines()[-1].split(",")
        row[columns.index("ticket_id")] = "T-NUOVO-999"
        with self.csv.open("a", encoding="utf-8", newline="") as handle:
            handle.write(("" if text.endswith("\n") else "\n") + ",".join(row) + "\n")

        after = self.run_engine(engine)
        self.assertFalse(engine.cache_hit)
        self.assertEqual(after["cleaning"]["righe_originali"], before["cleaning"]["righe_originali"] + 1)
        new_files = set(self.cache.glob("tickets-*.duckdb"))
        self.assertEqual(len(new_files), 1)
        self.assertTrue(old_files.isdisjoint(new_files))

    def test_piu_worker_leggono_insieme_lo_stesso_file(self):
        builder = DuckDBEngine(self.cache)
        expected = self.run_engine(builder)
        readers = [DuckDBEngine(self.cache) for _ in range(3)]
        for reader in readers:
            self.assertEqual(self.run_engine(reader), expected)
            self.assertTrue(reader.cache_hit)

    def test_un_file_temporaneo_rimasto_a_meta_non_blocca_il_caricamento(self):
        self.cache.mkdir()
        (self.cache / "tickets-abc.duckdb.1.tmp").write_bytes(b"non e un database")
        engine = DuckDBEngine(self.cache)
        self.assertEqual(self.run_engine(engine)["cleaning"]["righe_originali"], 1620)


if __name__ == "__main__":
    unittest.main()
