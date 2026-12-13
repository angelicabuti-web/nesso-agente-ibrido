"""Metriche, dimensioni e soglie di pulizia condivise dai motori dati."""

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
AREAS = ["Chat IA", "Schede", "Diario", "Supporto umano", "Account"]
MAX_FIRST_RESPONSE = 240
MAX_RESOLUTION = 720
TOP_GROUPS = 12


def validate(metric, dimension):
    if metric not in METRICS or dimension not in DIMENSIONS:
        raise ValueError("Metrica o dimensione non supportata")
