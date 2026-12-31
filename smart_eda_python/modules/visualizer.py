"""All 9 EDA visualizations using Plotly, Matplotlib, and Seaborn."""

from __future__ import annotations

import io
from typing import List

import matplotlib.pyplot as plt
import pandas as pd
import plotly.express as px
import seaborn as sns


def fig_to_png_bytes(fig) -> bytes:
    buf = io.BytesIO()
    fig.savefig(buf, format="png", dpi=150, bbox_inches="tight")
    plt.close(fig)
    return buf.getvalue()


def bar_chart(df: pd.DataFrame, cat_col: str, metric_col: str = "Count"):
    if metric_col != "Count":
        grouped = df.groupby(cat_col, dropna=False)[metric_col].mean().sort_values(ascending=False).head(12).reset_index()
        return px.bar(grouped, x=cat_col, y=metric_col, title=f"Mean {metric_col} by {cat_col}")
    counts = df[cat_col].fillna("Missing").value_counts().head(12).reset_index()
    counts.columns = [cat_col, "Count"]
    return px.bar(counts, x=cat_col, y="Count", title=f"Counts by {cat_col}")


def pie_chart(df: pd.DataFrame, cat_col: str):
    counts = df[cat_col].fillna("Missing").value_counts().head(7).reset_index()
    counts.columns = [cat_col, "Count"]
    return px.pie(counts, names=cat_col, values="Count", hole=0.35, title=f"Share of {cat_col}")


def histogram_chart(df: pd.DataFrame, num_col: str):
    return px.histogram(df, x=num_col, nbins=18, title=f"Histogram of {num_col}")


def box_plot_plotly(df: pd.DataFrame, num_col: str):
    return px.box(df, y=num_col, points="outliers", title=f"Box Plot of {num_col}")


def scatter_plot(df: pd.DataFrame, x_col: str, y_col: str):
    return px.scatter(df, x=x_col, y=y_col, title=f"{x_col} vs {y_col}")


def line_chart(df: pd.DataFrame, num_col: str):
    subset = df[[num_col]].dropna().head(80).copy()
    subset["Index"] = range(1, len(subset) + 1)
    return px.line(subset, x="Index", y=num_col, markers=True, title=f"Trend of {num_col}")


def count_plot_mpl(df: pd.DataFrame, cat_col: str):
    top_vals = df[cat_col].fillna("Missing").value_counts().head(10).index
    fig, ax = plt.subplots(figsize=(7, 4.2))
    sns.countplot(y=df[cat_col].fillna("Missing"), order=top_vals, color="#0f766e", ax=ax)
    ax.set_title(f"Count Plot — {cat_col}")
    plt.tight_layout()
    return fig


def correlation_heatmap_mpl(corr_df: pd.DataFrame):
    fig, ax = plt.subplots(figsize=(7, 5))
    sns.heatmap(corr_df, annot=True, fmt=".2f", cmap="RdBu", vmin=-1, vmax=1, ax=ax, square=True)
    ax.set_title("Correlation Heatmap (Pearson r)")
    plt.tight_layout()
    return fig


def pair_plot_mpl(df: pd.DataFrame, num_cols: List[str]):
    subset = df[num_cols[:4]].dropna()
    if len(subset) > 250:
        subset = subset.sample(250, random_state=42)
    grid = sns.pairplot(subset, diag_kind="hist")
    grid.fig.suptitle("Multivariate Pair Plot", y=1.02)
    return grid.fig
