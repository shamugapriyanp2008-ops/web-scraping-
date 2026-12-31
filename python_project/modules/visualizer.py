"""Interactive visualization builders using Plotly, Matplotlib, and Seaborn."""

from __future__ import annotations

import matplotlib.pyplot as plt
import pandas as pd
import plotly.express as px
import seaborn as sns


def build_bar_chart(df: pd.DataFrame, category_col: str, metric_col: str | None = None):
    if metric_col and metric_col != "Count":
        grouped = df.groupby(category_col, dropna=False)[metric_col].mean().sort_values(ascending=False).head(12).reset_index()
        return px.bar(grouped, x=category_col, y=metric_col, title=f"Average {metric_col} by {category_col}")
    counts = df[category_col].fillna("Missing").value_counts().head(12).reset_index()
    counts.columns = [category_col, "Count"]
    return px.bar(counts, x=category_col, y="Count", title=f"Record Count by {category_col}")


def build_pie_chart(df: pd.DataFrame, category_col: str):
    counts = df[category_col].fillna("Missing").value_counts().head(7).reset_index()
    counts.columns = [category_col, "Count"]
    return px.pie(counts, names=category_col, values="Count", hole=0.35, title=f"Share of {category_col}")


def build_line_chart(df: pd.DataFrame, numeric_col: str):
    subset = df[[numeric_col]].dropna().head(60).copy()
    subset["Record Index"] = range(1, len(subset) + 1)
    return px.line(subset, x="Record Index", y=numeric_col, markers=True, title=f"Trend of {numeric_col}")


def build_histogram(df: pd.DataFrame, numeric_col: str):
    return px.histogram(df, x=numeric_col, nbins=15, title=f"Distribution of {numeric_col}")


def build_scatter_plot(df: pd.DataFrame, x_col: str, y_col: str):
    return px.scatter(df, x=x_col, y=y_col, title=f"{x_col} vs {y_col}")


def build_correlation_heatmap(corr_df: pd.DataFrame):
    fig, ax = plt.subplots(figsize=(7, 5))
    sns.heatmap(corr_df, annot=True, fmt=".2f", cmap="RdBu", vmin=-1, vmax=1, ax=ax, square=True)
    ax.set_title("Correlation Heatmap (Pearson r)")
    plt.tight_layout()
    return fig
