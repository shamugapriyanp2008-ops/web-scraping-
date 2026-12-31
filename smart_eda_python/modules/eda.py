"""Univariate, Bivariate, Multivariate, Outlier, and Correlation EDA module."""

from __future__ import annotations

from typing import Dict

import numpy as np
import pandas as pd


def compute_eda(df: pd.DataFrame) -> Dict:
    """Compute descriptive stats, IQR outliers, Pearson correlations, and top pairs."""
    num_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    cat_cols = df.select_dtypes(include=["object", "category", "bool"]).columns.tolist()
    total_cells = df.shape[0] * df.shape[1]
    missing_cells = int(df.isna().sum().sum())
    missing_pct = round((missing_cells / total_cells) * 100, 1) if total_cells else 0.0

    stats_rows = []
    outlier_rows = []
    for col in num_cols:
        s = df[col].dropna()
        if s.empty:
            continue
        q1 = float(s.quantile(0.25))
        med = float(s.median())
        q3 = float(s.quantile(0.75))
        iqr = q3 - q1
        low, high = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        out_count = int(((s < low) | (s > high)).sum()) if iqr > 0 else 0
        modes = s.mode()
        stats_rows.append({
            "Column": col,
            "Count": int(s.count()),
            "Mean": round(float(s.mean()), 2),
            "Median": round(med, 2),
            "Mode": round(float(modes.iloc[0]), 2) if not modes.empty else None,
            "Std Dev": round(float(s.std(ddof=1)), 2) if len(s) > 1 else 0.0,
            "Min": round(float(s.min()), 2),
            "Q1": round(q1, 2),
            "Q3": round(q3, 2),
            "Max": round(float(s.max()), 2),
            "Skewness": round(float(s.skew()), 2) if len(s) > 2 else 0.0,
            "Outliers": out_count,
        })
        outlier_rows.append({
            "Column": col,
            "Q1": round(q1, 2),
            "Median": round(med, 2),
            "Q3": round(q3, 2),
            "IQR": round(iqr, 2),
            "Lower Fence": round(low, 2),
            "Upper Fence": round(high, 2),
            "Outlier Count": out_count,
            "Outlier %": round((out_count / len(s)) * 100, 1),
        })

    corr_matrix = df[num_cols].corr(numeric_only=True).round(3) if len(num_cols) >= 2 else pd.DataFrame()
    corr_pairs = []
    if not corr_matrix.empty:
        cols = corr_matrix.columns.tolist()
        for i in range(len(cols)):
            for j in range(i + 1, len(cols)):
                val = corr_matrix.iloc[i, j]
                if pd.notna(val):
                    corr_pairs.append({"Variable A": cols[i], "Variable B": cols[j], "Pearson r": float(val)})
        corr_pairs.sort(key=lambda x: abs(x["Pearson r"]), reverse=True)

    return {
        "rows": int(df.shape[0]),
        "cols": int(df.shape[1]),
        "numeric_columns": num_cols,
        "categorical_columns": cat_cols,
        "missing_cells": missing_cells,
        "missing_pct": missing_pct,
        "completeness_pct": round(100.0 - missing_pct, 1),
        "descriptive_stats": pd.DataFrame(stats_rows),
        "outlier_summary": pd.DataFrame(outlier_rows),
        "correlation_matrix": corr_matrix,
        "correlation_pairs": pd.DataFrame(corr_pairs),
    }


def group_summary(df: pd.DataFrame, cat_col: str, num_col: str) -> pd.DataFrame:
    """Bivariate group-by summary for categorical vs numerical columns."""
    grouped = (
        df.groupby(cat_col, dropna=False)[num_col]
        .agg(["count", "mean", "median", "min", "max"])
        .round(2)
        .sort_values("mean", ascending=False)
        .head(15)
        .reset_index()
    )
    return grouped


def cross_tab(df: pd.DataFrame, col_a: str, col_b: str) -> pd.DataFrame:
    """Bivariate cross-tabulation for two categorical columns."""
    return pd.crosstab(df[col_a].fillna("Missing"), df[col_b].fillna("Missing"), margins=True)
