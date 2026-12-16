# Benchmark pandas e DuckDB

Generato da `python -m data_agents.benchmark`. I ticket sono replicati dal CSV demo (stessa quota di duplicati e anomalie). «Primo avvio» è la prima richiesta senza cache; «riavvio del worker» è la stessa richiesta in un processo nuovo: DuckDB riapre il file persistente, pandas deve rileggere e ripulire il CSV; «query successiva» è la media di 11 aggregazioni sugli stessi dati già caricati. La memoria è il picco del processo, interprete e librerie compresi.

| Righe | File (MB) | Motore | Primo avvio: carica e pulisce (s) | Riavvio del worker (s) | Query successiva (s) | Memoria massima (MB) |
| ---: | ---: | --- | ---: | ---: | ---: | ---: |
| 1.620 | 0.1 | pandas | 0.02 | 0.02 | 0.003 | 100 |
| 1.620 | 0.1 | duckdb | 0.10 | 0.03 | 0.002 | 129 |
| 16.200 | 1.2 | pandas | 0.10 | 0.11 | 0.010 | 112 |
| 16.200 | 1.2 | duckdb | 0.15 | 0.02 | 0.003 | 131 |
| 162.000 | 11.8 | pandas | 0.99 | 0.87 | 0.096 | 212 |
| 162.000 | 11.8 | duckdb | 0.47 | 0.03 | 0.005 | 186 |
| 1.620.000 | 119.3 | pandas | 8.96 | 9.11 | 1.077 | 1173 |
| 1.620.000 | 119.3 | duckdb | 2.55 | 0.04 | 0.016 | 608 |
