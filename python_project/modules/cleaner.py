"""Data cleaning and preprocessing module powered by Pandas and NumPy."""

from __future__ import annotations

import re
from typing import Dict, Tuple

import numpy as np
import pandas as pd


def _parse_numeric_string(val: object) -> float:
    if isinstance(val, (int, float, np.number)) and not isinstance(val, bool):
        return float(val) if np.isfinite(val) else np.nan
    if not isinstance(val, str):
        return np.nan
    s = val.strip()
    if not s or s.startswith(("http://", "https://")):
        return np.nan
    s = re.sub(r"\[[^\]]*\]", "", s)
    s = re.sub(r"[$£€₹¥,]", "", s)
    s = s.rstrip("%").strip()
    if re.fullmatch(r"-?\d+(?:\.\d+)?", s):
        return float(s)
    return np.nan


def clean_dataframe(
    raw_df: pd.DataFrame,
    remove_duplicates: bool = True,
    trim_whitespace: bool = True,
    strip_special_chars: bool = True,
    convert_types: bool = True,
    missing_strategy: str = "keep",
) -> Tuple[pd.DataFrame, Dict]:
    """Clean, normalize, deduplicate, and type-convert a scraped DataFrame."""
    df = raw_df.copy()
    raw_rows = len(df)
    missing_before = int(df.isna().sum().sum())
    actions = []

    if trim_whitespace or strip_special_chars:
        for col in df.select_dtypes(include=["object"]).columns:
            def _norm(v):
                if not isinstance(v, str):
                    return v
                out = v
                if trim_whitespace:
                    out = re.sub(r"\s+", " ", out).strip()
                if strip_special_chars and not out.startswith(("http://", "https://")):
                    out = re.sub(r"\[\d+\]", "", out)
                    out = re.sub(r"[\x00-\x1f\x7f-\x9f]", "", out).strip()
                return np.nan if out.lower() in {"", "n/a", "na", "null", "none", "-"} else out
            df[col] = df[col].map(_norm)
        actions.append("Normalized text whitespace and removed stray control/citation characters.")

    # Remove rows where >75% of cells are missing
    min_non_null = max(1, int(len(df.columns) * 0.25))
    before_invalid = len(df)
    df = df.dropna(thresh=min_non_null)
    invalid_removed = before_invalid - len(df)
    if invalid_removed > 0:
        actions.append(f"Removed {invalid_removed} invalid/mostly empty row(s).")

    duplicates_removed = 0
    if remove_duplicates:
        before_dup = len(df)
        df = df.drop_duplicates()
        duplicates_removed = before_dup - len(df)
        if duplicates_removed > 0:
            actions.append(f"Removed {duplicates_removed} duplicate record(s).")

    converted_cols = []
    if convert_types:
        for col in list(df.columns):
            if df[col].dtype == "object":
                parsed = df[col].map(_parse_numeric_string)
                non_null = df[col].notna().sum()
                if non_null > 0 and parsed.notna().sum() / non_null >= 0.7:
                    df[col] = parsed
                    converted_cols.append(col)
        if converted_cols:
            actions.append(f"Converted numeric columns: {', '.join(converted_cols)}.")

    rows_dropped_missing = 0
    if missing_strategy == "drop":
        before_drop = len(df)
        df = df.dropna()
        rows_dropped_missing = before_drop - len(df)
        actions.append(f"Dropped {rows_dropped_missing} row(s) with missing values.")
    elif missing_strategy == "fill":
        for col in df.columns:
            if pd.api.types.is_numeric_dtype(df[col]):
                median_val = df[col].median()
                if pd.notna(median_val):
                    df[col] = df[col].fillna(median_val)
            else:
                modes = df[col].mode()
                fill_val = modes.iloc[0] if not modes.empty else "Unknown"
                df[col] = df[col].fillna(fill_val)
        actions.append("Imputed missing cells with column median (numeric) or mode (categorical).")

    df = df.reset_index(drop=True)
    summary = {
        "raw_rows": int(raw_rows),
        "cleaned_rows": int(len(df)),
        "duplicates_removed": int(duplicates_removed),
        "invalid_removed": int(invalid_removed),
        "rows_dropped_missing": int(rows_dropped_missing),
        "missing_before": missing_before,
        "missing_after": int(df.isna().sum().sum()),
        "converted_columns": converted_cols,
        "actions": actions,
    }
    return df, summary
