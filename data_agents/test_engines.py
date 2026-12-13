"""Verifica che pandas e DuckDB diano gli stessi risultati sul CSV dimostrativo."""

import unittest

from .analysis import CSV
from .engine_duckdb import DuckDBEngine
from .engine_pandas import PandasEngine
from .schema import DIMENSIONS, METRICS


class EnginesAgree(unittest.TestCase):
    def test_stessi_risultati_per_ogni_metrica_e_dimensione(self):
        info = CSV.stat()
        stamp = (info.st_mtime_ns, info.st_size)
        pandas_engine, duckdb_engine = PandasEngine(), DuckDBEngine()
        for metric in METRICS:
            for dimension in DIMENSIONS:
                with self.subTest(metric=metric, dimension=dimension):
                    a = pandas_engine.compute(str(CSV), stamp, metric, dimension)
                    b = duckdb_engine.compute(str(CSV), stamp, metric, dimension)
                    self.assertEqual(a["labels"], b["labels"])
                    self.assertEqual(a["valid_rows"], b["valid_rows"])
                    self.assertEqual(a["period"], b["period"])
                    self.assertEqual(a["cleaning"], b["cleaning"])
                    for x, y in zip(a["values"], b["values"]):
                        self.assertAlmostEqual(x, y, places=9)

    def test_numeri_della_presentazione(self):
        info = CSV.stat()
        result = DuckDBEngine().compute(str(CSV), (info.st_mtime_ns, info.st_size), "mean_first_response", "month")
        self.assertEqual(result["valid_rows"], 1543)
        self.assertEqual(result["cleaning"]["righe_originali"], 1620)
        self.assertEqual(result["cleaning"]["duplicati_eliminati"], 20)
        values = result["values"]
        self.assertEqual((round(min(values), 2), round(max(values), 2)), (15.38, 17.39))


if __name__ == "__main__":
    unittest.main()
