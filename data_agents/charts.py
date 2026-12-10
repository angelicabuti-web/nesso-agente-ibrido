"""Grafico PNG delle aggregazioni sui ticket dimostrativi."""

import base64
import io

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt


def make_chart(labels, values, metric_label, dimension_label, n, *, is_count):
    plt.rcParams.update({"font.family": "DejaVu Sans", "font.size": 10})
    fig, ax = plt.subplots(figsize=(8.5, max(3.3, len(labels) * .47 + 1.4)), dpi=115)
    fig.patch.set_facecolor("#ffffff")
    ax.set_facecolor("#ffffff")
    positions = list(range(len(labels)))
    ax.barh(positions, values, color="#648d82", height=.67)
    ax.set_yticks(positions, labels=labels)
    ax.invert_yaxis()
    ax.set_xlabel(metric_label, color="#18384c")
    ax.set_title(f"{metric_label} per {dimension_label.lower()}", loc="left", color="#18384c", weight="bold", pad=16)
    ax.spines[:].set_visible(False)
    ax.xaxis.grid(True, color="#e4ebed")
    ax.set_axisbelow(True)
    ax.tick_params(length=0, colors="#18384c")
    ax.set_xlim(0, max(values) * 1.22 if max(values) else 1)
    for position, value in zip(positions, values):
        label = str(int(value)) if is_count else f"{value:.1f}"
        ax.text(value + max(values) * .025, position, label, va="center", color="#18384c", fontsize=9)
    fig.text(.12, .015, f"Dati sintetici · {n} ticket validi per la metrica", fontsize=8, color="#526a79")
    fig.tight_layout(rect=(0, .04, 1, 1))
    output = io.BytesIO()
    fig.savefig(output, format="png", facecolor="white")
    plt.close(fig)
    return "data:image/png;base64," + base64.b64encode(output.getvalue()).decode("ascii")
