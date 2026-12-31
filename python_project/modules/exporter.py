"""Export helpers for CSV, Excel (.xlsx), JSON, and Markdown analytical reports."""

from __future__ import annotations

import io
import json
from typing import Dict, Optional

import pandas as pd


def to_csv_bytes(df: pd.DataFrame) -> bytes:
    return df.to_csv(index=False).encode("utf-8")


def to_excel_bytes(raw_df: pd.DataFrame, clean_df: pd.DataFrame, eda: Dict) -> bytes:
    buffer = io.BytesIO()
    with pd.ExcelWriter(buffer, engine="openpyxl") as writer:
        clean_df.to_excel(writer, sheet_name="Cleaned_Data", index=False)
        raw_df.to_excel(writer, sheet_name="Raw_Data", index=False)
        eda["missing_profile"].to_excel(writer, sheet_name="Column_Profile", index=False)
        if not eda["descriptive_stats"].empty:
            eda["descriptive_stats"].to_excel(writer, sheet_name="Numeric_Stats", index=False)
        if not eda["correlation_matrix"].empty:
            eda["correlation_matrix"].to_excel(writer, sheet_name="Correlations")
    return buffer.getvalue()


def to_json_bytes(meta: Dict, cleaning: Dict, eda: Dict, clean_df: pd.DataFrame, insights: Optional[str]) -> bytes:
    payload = {
        "source_metadata": meta,
        "cleaning_summary": cleaning,
        "overview": {
            "rows": eda["rows"],
            "columns": eda["cols"],
            "completeness_pct": eda["completeness_pct"],
            "missing_cells": eda["missing_cells"],
        },
        "descriptive_statistics": eda["descriptive_stats"].to_dict(orient="records"),
        "ai_insights": insights,
        "cleaned_data": clean_df.to_dict(orient="records"),
    }
    return json.dumps(payload, indent=2, default=str).encode("utf-8")


def build_markdown_report(meta: Dict, cleaning: Dict, eda: Dict, insights: Optional[str]) -> str:
    lines = [
        "# Web Scraping and Exploratory Data Analysis Report",
        "",
        f"**Source:** {meta.get('page_title', '')}",
        f"**URL:** {meta.get('url', '')}",
        f"**Extraction Method:** {meta.get('strategy', '')}",
        f"**Robots.txt:** {meta.get('robots_status', '')}",
        "",
        "## Dataset Overview",
        f"- Raw rows: {cleaning['raw_rows']}",
        f"- Cleaned rows: {cleaning['cleaned_rows']}",
        f"- Duplicates removed: {cleaning['duplicates_removed']}",
        f"- Completeness: {eda['completeness_pct']}%",
        "",
        "## Cleaning Actions",
        *[f"- {a}" for a in cleaning["actions"]],
        "",
    ]
    if insights:
        lines.extend(["## AI-Powered Insights", "", insights])
    return "\n".join(lines)
