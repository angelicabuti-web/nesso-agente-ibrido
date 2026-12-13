# Benchmark pandas e DuckDB

Generato da `python -m data_agents.benchmark`. I ticket sono replicati dal CSV demo (stessa quota di duplicati e anomalie). «Carica e pulisce» è la prima richiesta; «query successiva» è la media di 11 aggregazioni sugli stessi dati già caricati. La memoria è il picco del processo, interprete e librerie compresi.

| Righe | File (MB) | Motore | Carica e pulisce (s) | Query successiva (s) | Memoria massima (MB) |
| ---: | ---: | --- | ---: | ---: | ---: |
| 1.620 | 0.1 | pandas | 0.02 | 0.003 | 100 |
| 1.620 | 0.1 | duckdb | 0.06 | 0.003 | 142 |
| 16.200 | 1.2 | pandas | 0.09 | 0.009 | 112 |
| 16.200 | 1.2 | duckdb | 0.08 | 0.003 | 146 |
| 162.000 | 11.8 | pandas | 0.79 | 0.079 | 211 |
| 162.000 | 11.8 | duckdb | 0.29 | 0.006 | 203 |
| 1.620.000 | 119.3 | pandas | 8.36 | 0.920 | 1182 |
| 1.620.000 | 119.3 | duckdb | 2.02 | 0.027 | 635 |
