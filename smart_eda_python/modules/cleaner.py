"""Data cleaning, preprocessing, and IQR outlier treatment module."""

from __future__ import annotations

import re
from typing import Dict, Tuple

import numpy as np
import pandas as pd


def _try_numeric(val: object) -> float:
    if isinstance(val, (int, float, np.number)) and not isinstance(val, bool):
        return float(val) if np.isfinite(val) else np.nan
    if not isinstance(val, str):
        return np.nan
    cleaned = re.sub(r"[$£€₹¥,]", "", val.strip()).rstrip("%").strip()
    if re.fullmatch(r"-?\d+(?:\.\d+)?", cleaned):
        return float(cleaned)
    return np.nan


def clean_dataset(
    raw_df: pd.DataFrame,
    remove_duplicates: bool = True,
    trim_whitespace: bool = True,
    normalize_casing: bool = False,
    convert_types: bool = True,
    missing_strategy: str = "keep",
    outlier_treatment: str = "keep",
) -> Tuple[pd.DataFrame, Dict]:
    """Apply preprocessing steps and return cleaned DataFrame with before/after summary."""
    df = raw_df.copy()
    raw_rows = len(df)
    missing_before = int(df.isna().sum().sum())
    actions = []

    if trim_whitespace or normalize_casing:
        for col in df.select_dtypes(include=["object"]).columns:
            def _norm(v):
                if not isinstance(v, str):
                    return v
                s = re.sub(r"\s+", " ", v).strip() if trim_whitespace else v
                if s.lower() in {"", "n/a", "na", "null", "none", "nan", "-"}:
                    return np.nan
                if normalize_casing and len(s) <= 45 and not s.startswith(("http://", "https://")):
                    s = s.title()
                return s
            df[col] = df[col].map(_norm)
        actions.append("Normalized whitespace and missing-value tokens.")

    duplicates_removed = 0
    if remove_duplicates:
        before = len(df)
        df = df.drop_duplicates()
        duplicates_removed = before - len(df)
        if duplicates_removed > 0:
            actions.append(f"Removed {duplicates_removed} duplicate record(s).")

    converted = []
    if convert_types:
        for col in df.select_dtypes(include=["object"]).columns:
            non_null = df[col].notna().sum()
            if non_null == 0:
                continue
            parsed = df[col].map(_try_numeric)
            if parsed.notna().sum() / non_null >= 0.7:
                df[col] = parsed
                converted.append(col)
        if converted:
            actions.append(f"Converted numeric columns: {', '.join(converted)}.")

    rows_dropped_missing = 0
    if missing_strategy == "drop":
        before = len(df)
        df = df.dropna()
        rows_dropped_missing = before - len(df)
        actions.append(f"Dropped {rows_dropped_missing} row(s) containing missing values.")
    elif missing_strategy in {"median_mode", "mean_mode"}:
        for col in df.columns:
            if pd.api.types.is_numeric_dtype(df[col]):
                fill_val = df[col].median() if missing_strategy == "median_mode" else df[col].mean()
                if pd.notna(fill_val):
                    df[col] = df[col].fillna(fill_val)
            else:
                modes = df[col].mode()
                df[col] = df[col].fillna(modes.iloc[0] if not modes.empty else "Unknown")
        actions.append(f"Imputed missing cells using {missing_strategy.replace('_', '/')}.")

    # IQR outlier detection & optional treatment
    num_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    outliers_detected = 0
    outliers_capped = 0
    outlier_rows_removed = 0
    fences = {}
    for col in num_cols:
        series = df[col].dropna()
        if len(series) < 4:
            continue
        q1, q3 = series.quantile(0.25), series.quantile(0.75)
        iqr = q3 - q1
        if iqr == 0:
            continue
        low, high = q1 - 1.5 * iqr, q3 + 1.5 * iqr
        fences[col] = (low, high)
        outliers_detected += int(((series < low) | (series > high)).sum())

    if outlier_treatment == "cap" and fences:
        for col, (low, high) in fences.items():
            mask = (df[col] < low) | (df[col] > high)
            outliers_capped += int(mask.sum())
            df[col] = df[col].clip(lower=low, upper=high)
        if outliers_capped:
            actions.append(f"Capped {outliers_capped} IQR outlier value(s) at fences.")
    elif outlier_treatment == "remove" and fences:
        keep_mask = pd.Series(True, index=df.index)
        for col, (low, high) in fences.items():
            keep_mask &= df[col].isna() | ((df[col] >= low) & (df[col] <= high))
        outlier_rows_removed = int((~keep_mask).sum())
        df = df[keep_mask]
        if outlier_rows_removed:
            actions.append(f"Removed {outlier_rows_removed} row(s) containing IQR outliers.")

    df = df.reset_index(drop=True)
    return df, {
        "raw_rows": int(raw_rows),
        "cleaned_rows": int(len(df)),
        "duplicates_removed": int(duplicates_removed),
        "rows_dropped_missing": int(rows_dropped_missing),
        "missing_before": missing_before,
        "missing_after": int(df.isna().sum().sum()),
        "outliers_detected": int(outliers_detected),
        "outliers_capped": int(outliers_capped),
        "outlier_rows_removed": int(outlier_rows_removed),
        "converted_columns": converted,
        "actions": actions or ["Dataset passed enabled checks without modifications."],
    }
