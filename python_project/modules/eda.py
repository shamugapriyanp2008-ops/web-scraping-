"""Exploratory Data Analysis (EDA) module using Pandas and NumPy."""

from __future__ import annotations

from typing import Dict

import numpy as np
import pandas as pd


def run_eda(df: pd.DataFrame) -> Dict:
    """Compute overview metrics, missing profile, descriptive stats, and correlations."""
    rows, cols = df.shape
    total_cells = rows * cols
    missing_cells = int(df.isna().sum().sum())
    missing_pct = round((missing_cells / total_cells) * 100, 1) if total_cells else 0.0

    missing_profile = pd.DataFrame({
        "Column": df.columns,
        "Data Type": [str(df[c].dtype) for c in df.columns],
        "Non-Null": [int(df[c].notna().sum()) for c in df.columns],
        "Missing": [int(df[c].isna().sum()) for c in df.columns],
        "Missing %": [round(float(df[c].isna().mean() * 100), 1) for c in df.columns],
        "Unique Values": [int(df[c].nunique(dropna=True)) for c in df.columns],
    })

    numeric_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    stats_rows = []
    for col in numeric_cols:
        series = df[col].dropna()
        if series.empty:
            continue
        q1 = float(series.quantile(0.25))
        q3 = float(series.quantile(0.75))
        iqr = q3 - q1
        outliers = int(((series < q1 - 1.5 * iqr) | (series > q3 + 1.5 * iqr)).sum())
        mode_vals = series.mode()
        mode_val = round(float(mode_vals.iloc[0]), 2) if not mode_vals.empty else None
        stats_rows.append({
            "Column": col,
            "Count": int(series.count()),
            "Mean": round(float(series.mean()), 2),
            "Median": round(float(series.median()), 2),
            "Mode": mode_val,
            "Std Dev": round(float(series.std(ddof=1)), 2) if len(series) > 1 else 0.0,
            "Min": round(float(series.min()), 2),
            "Q1": round(q1, 2),
            "Q3": round(q3, 2),
            "Max": round(float(series.max()), 2),
            "Skewness": round(float(series.skew()), 2) if len(series) > 2 else 0.0,
            "IQR Outliers": outliers,
        })
    descriptive_stats = pd.DataFrame(stats_rows)

    corr_matrix = df[numeric_cols].corr(numeric_only=True).round(3) if len(numeric_cols) >= 2 else pd.DataFrame()

    return {
        "rows": int(rows),
        "cols": int(cols),
        "total_cells": int(total_cells),
        "missing_cells": missing_cells,
        "missing_pct": missing_pct,
        "completeness_pct": round(100.0 - missing_pct, 1),
        "duplicates_remaining": int(df.duplicated().sum()),
        "numeric_columns": numeric_cols,
        "missing_profile": missing_profile,
        "descriptive_stats": descriptive_stats,
        "correlation_matrix": corr_matrix,
    }
