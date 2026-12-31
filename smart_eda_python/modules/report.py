"""Report export helpers: Cleaned CSV, Summary CSV, Excel (.xlsx), and PDF (FPDF2)."""

from __future__ import annotations

import io
from typing import Dict, Optional

import pandas as pd
from fpdf import FPDF


def to_csv_bytes(df: pd.DataFrame) -> bytes:
    return df.to_csv(index=False).encode("utf-8")


def to_excel_bytes(raw_df: pd.DataFrame, clean_df: pd.DataFrame, eda: Dict) -> bytes:
    buf = io.BytesIO()
    with pd.ExcelWriter(buf, engine="openpyxl") as writer:
        clean_df.to_excel(writer, sheet_name="Cleaned_Data", index=False)
        raw_df.to_excel(writer, sheet_name="Raw_Data", index=False)
        if not eda["descriptive_stats"].empty:
            eda["descriptive_stats"].to_excel(writer, sheet_name="Descriptive_Stats", index=False)
        if not eda["outlier_summary"].empty:
            eda["outlier_summary"].to_excel(writer, sheet_name="IQR_Outliers", index=False)
        if not eda["correlation_matrix"].empty:
            eda["correlation_matrix"].to_excel(writer, sheet_name="Correlations")
    return buf.getvalue()


def _safe_latin1(text: str) -> str:
    return str(text).encode("latin-1", errors="replace").decode("latin-1")


def to_pdf_bytes(dataset_name: str, cleaning: Dict, eda: Dict, insights: Optional[str]) -> bytes:
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 10, _safe_latin1("Smart EDA - Analytical Report"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(0, 7, _safe_latin1(f"Dataset: {dataset_name}"), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)

    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, "1. Overview & Cleaning Summary", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9.5)
    overview_lines = [
        f"Raw rows: {cleaning['raw_rows']}  |  Cleaned rows: {cleaning['cleaned_rows']}",
        f"Columns: {eda['cols']} ({len(eda['numeric_columns'])} numeric, {len(eda['categorical_columns'])} categorical)",
        f"Completeness: {eda['completeness_pct']}%  |  Missing after clean: {eda['missing_cells']}",
        f"Duplicates removed: {cleaning['duplicates_removed']}  |  IQR outliers detected: {cleaning['outliers_detected']}",
    ]
    for line in overview_lines:
        pdf.cell(0, 6, _safe_latin1(line), new_x="LMARGIN", new_y="NEXT")
    pdf.ln(4)

    if not eda["descriptive_stats"].empty:
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, "2. Descriptive Statistics", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 8.5)
        for _, row in eda["descriptive_stats"].iterrows():
            summary = (
                f"{row['Column']}: mean={row['Mean']}, median={row['Median']}, "
                f"std={row['Std Dev']}, min={row['Min']}, max={row['Max']}, outliers={row['Outliers']}"
            )
            pdf.multi_cell(0, 5.5, _safe_latin1(summary))
        pdf.ln(3)

    if not eda["correlation_pairs"].empty:
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, "3. Top Correlations (Pearson r)", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 8.5)
        for _, row in eda["correlation_pairs"].head(10).iterrows():
            pdf.cell(
                0,
                5.5,
                _safe_latin1(f"{row['Variable A']} vs {row['Variable B']}: r = {row['Pearson r']}"),
                new_x="LMARGIN",
                new_y="NEXT",
            )
        pdf.ln(3)

    if insights:
        pdf.set_font("Helvetica", "B", 12)
        pdf.cell(0, 8, "4. AI-Powered Insights", new_x="LMARGIN", new_y="NEXT")
        pdf.set_font("Helvetica", "", 8.5)
        pdf.multi_cell(0, 5.2, _safe_latin1(insights))

    return bytes(pdf.output())
