"""Dataset loader and initial data understanding helpers for CSV and Excel uploads."""

from __future__ import annotations

from typing import Dict, List, Tuple

import numpy as np
import pandas as pd

MAX_FILE_BYTES = 25 * 1024 * 1024
ALLOWED_EXTENSIONS = (".csv", ".tsv", ".xlsx", ".xls")


def load_uploaded_file(uploaded_file, sheet_name: str | None = None) -> Tuple[pd.DataFrame, List[str]]:
    """Validate and load a CSV, TSV, or Excel file into a Pandas DataFrame."""
    name = (uploaded_file.name or "").lower()
    if not name.endswith(ALLOWED_EXTENSIONS):
        raise ValueError("Unsupported format. Please upload a .csv, .tsv, .xlsx, or .xls file.")

    size = getattr(uploaded_file, "size", 0)
    if size and size > MAX_FILE_BYTES:
        raise ValueError("Uploaded file exceeds the 25 MB size limit.")

    if name.endswith(".csv"):
        df = pd.read_csv(uploaded_file)
        return df, ["CSV"]
    if name.endswith(".tsv"):
        df = pd.read_csv(uploaded_file, sep="\t")
        return df, ["TSV"]

    excel = pd.ExcelFile(uploaded_file)
    sheets = excel.sheet_names
    target = sheet_name if sheet_name in sheets else sheets[0]
    df = pd.read_excel(excel, sheet_name=target)
    return df, sheets


def dataset_understanding(df: pd.DataFrame) -> Dict:
    """Compute shape, dtypes, unique values, numeric/categorical counts, and important columns."""
    rows, cols = df.shape
    num_cols = df.select_dtypes(include=[np.number]).columns.tolist()
    cat_cols = df.select_dtypes(include=["object", "category", "bool"]).columns.tolist()

    col_info = pd.DataFrame({
        "Column": df.columns,
        "Data Type": [str(df[c].dtype) for c in df.columns],
        "Non-Null": [int(df[c].notna().sum()) for c in df.columns],
        "Missing": [int(df[c].isna().sum()) for c in df.columns],
        "Missing %": [round(float(df[c].isna().mean() * 100), 1) for c in df.columns],
        "Unique Values": [int(df[c].nunique(dropna=True)) for c in df.columns],
    })

    important = []
    for c in num_cols:
        if df[c].nunique(dropna=True) > 2 and df[c].isna().mean() < 0.3:
            important.append((c, "High-completeness numeric feature"))
    for c in cat_cols:
        uniq = df[c].nunique(dropna=True)
        if 2 <= uniq <= 15 and df[c].isna().mean() < 0.25:
            important.append((c, "Strong grouping category"))

    return {
        "rows": int(rows),
        "cols": int(cols),
        "numeric_columns": num_cols,
        "categorical_columns": cat_cols,
        "column_info": col_info,
        "important_columns": important[:8],
        "head": df.head(5),
        "tail": df.tail(5),
    }
