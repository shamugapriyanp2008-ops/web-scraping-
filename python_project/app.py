"""Streamlit entry point for the Web Scraping and Exploratory Data Analysis Dashboard."""

from __future__ import annotations

import os

import streamlit as st
from dotenv import load_dotenv

from modules.ai_insights import generate_ai_insights
from modules.cleaner import clean_dataframe
from modules.eda import run_eda
from modules.exporter import build_markdown_report, to_csv_bytes, to_excel_bytes, to_json_bytes
from modules.scraper import scrape_website
from modules.visualizer import (
    build_bar_chart,
    build_correlation_heatmap,
    build_histogram,
    build_line_chart,
    build_pie_chart,
    build_scatter_plot,
)

load_dotenv()
st.set_page_config(page_title="Web Scraping & EDA Dashboard", layout="wide")

st.sidebar.title("Scrape & EDA Lab")
section = st.sidebar.radio(
    "Navigation",
    ["Web Scraping", "Data Cleaning", "EDA Statistics", "Visualizations", "AI Insights", "Export & Report"],
)

url_input = st.sidebar.text_input("Public Website URL", value="https://books.toscrape.com/")
mode = st.sidebar.selectbox("Extraction Mode", ["auto", "table", "catalog", "headings"])
max_pages = st.sidebar.slider("Pages to fetch", min_value=1, max_value=3, value=1)

if st.sidebar.button("Scrape Website", type="primary"):
    with st.spinner("Checking robots.txt and extracting structured data..."):
        try:
            raw_df, meta = scrape_website(url_input, max_pages=max_pages, mode=mode)
            st.session_state["raw_df"] = raw_df
            st.session_state["meta"] = meta
            st.session_state["insights"] = None
            st.sidebar.success(f"Extracted {len(raw_df)} rows from {meta['page_title']}.")
        except Exception as exc:
            st.sidebar.error(str(exc))

if "raw_df" not in st.session_state:
    st.title("Web Scraping and Exploratory Data Analysis Dashboard")
    st.write(
        "Enter a publicly accessible URL in the sidebar (for example `https://books.toscrape.com/`, "
        "`https://quotes.toscrape.com/`, or a Wikipedia table page) and click **Scrape Website** to begin."
    )
    st.stop()

raw_df = st.session_state["raw_df"]
meta = st.session_state["meta"]

st.sidebar.markdown("---")
st.sidebar.subheader("Cleaning Options")
opt_dups = st.sidebar.checkbox("Remove duplicates", value=True)
opt_ws = st.sidebar.checkbox("Trim whitespace", value=True)
opt_special = st.sidebar.checkbox("Strip stray symbols", value=True)
opt_types = st.sidebar.checkbox("Auto-convert numeric types", value=True)
opt_missing = st.sidebar.selectbox("Missing values", ["keep", "fill", "drop"])

clean_df, cleaning_summary = clean_dataframe(
    raw_df,
    remove_duplicates=opt_dups,
    trim_whitespace=opt_ws,
    strip_special_chars=opt_special,
    convert_types=opt_types,
    missing_strategy=opt_missing,
)
eda = run_eda(clean_df)

if section == "Web Scraping":
    st.header("Extracted Raw Dataset")
    col1, col2, col3, col4 = st.columns(4)
    col1.metric("Raw Rows", meta["raw_rows"])
    col2.metric("Columns", meta["raw_columns"])
    col3.metric("Pages Fetched", meta["pages_fetched"])
    col4.metric("Method", meta["strategy"])
    st.caption(f"Source: {meta['url']} · {meta['robots_status']}")
    st.dataframe(raw_df, use_container_width=True)

elif section == "Data Cleaning":
    st.header("Data Cleaning & Preprocessing")
    col1, col2, col3, col4 = st.columns(4)
    col1.metric("Rows Before", cleaning_summary["raw_rows"])
    col2.metric("Rows After", cleaning_summary["cleaned_rows"])
    col3.metric("Duplicates Removed", cleaning_summary["duplicates_removed"])
    col4.metric("Missing After", cleaning_summary["missing_after"])
    for action in cleaning_summary["actions"]:
        st.write(f"- {action}")
    st.subheader("Cleaned Dataset Preview")
    st.dataframe(clean_df, use_container_width=True)

elif section == "EDA Statistics":
    st.header("Exploratory Data Analysis")
    col1, col2, col3, col4 = st.columns(4)
    col1.metric("Rows", eda["rows"])
    col2.metric("Columns", eda["cols"])
    col3.metric("Completeness", f"{eda['completeness_pct']}%")
    col4.metric("Missing Cells", eda["missing_cells"])
    st.subheader("Column Profile & Missing Values")
    st.dataframe(eda["missing_profile"], use_container_width=True)
    if not eda["descriptive_stats"].empty:
        st.subheader("Descriptive Statistics")
        st.dataframe(eda["descriptive_stats"], use_container_width=True)

elif section == "Visualizations":
    st.header("Interactive Visualizations")
    num_cols = eda["numeric_columns"]
    cat_cols = [c for c in clean_df.columns if c not in num_cols and "link" not in c.lower()] or list(clean_df.columns)

    c1, c2 = st.columns(2)
    with c1:
        b_cat = st.selectbox("Bar category", cat_cols, key="b_cat")
        b_metric = st.selectbox("Bar metric", ["Count"] + num_cols, key="b_met")
        st.plotly_chart(build_bar_chart(clean_df, b_cat, b_metric), use_container_width=True)
    with c2:
        p_col = st.selectbox("Pie category", cat_cols, key="p_col")
        st.plotly_chart(build_pie_chart(clean_df, p_col), use_container_width=True)

    if num_cols:
        c3, c4 = st.columns(2)
        with c3:
            l_col = st.selectbox("Line column", num_cols, key="l_col")
            st.plotly_chart(build_line_chart(clean_df, l_col), use_container_width=True)
        with c4:
            h_col = st.selectbox("Histogram column", num_cols, key="h_col")
            st.plotly_chart(build_histogram(clean_df, h_col), use_container_width=True)

    if len(num_cols) >= 2:
        c5, c6 = st.columns(2)
        with c5:
            sx = st.selectbox("Scatter X", num_cols, index=0)
            sy = st.selectbox("Scatter Y", num_cols, index=1)
            st.plotly_chart(build_scatter_plot(clean_df, sx, sy), use_container_width=True)
        with c6:
            st.pyplot(build_correlation_heatmap(eda["correlation_matrix"]))

elif section == "AI Insights":
    st.header("AI-Powered Insights (Google Gemini)")
    if not os.getenv("GEMINI_API_KEY"):
        st.info("Set the GEMINI_API_KEY environment variable to generate AI analytical insights.")
    if st.button("Generate Insights"):
        with st.spinner("Analyzing dataset summary with Gemini..."):
            try:
                text = generate_ai_insights(meta, cleaning_summary, eda, clean_df)
                st.session_state["insights"] = text
            except Exception as exc:
                st.error(str(exc))
    if st.session_state.get("insights"):
        st.markdown(st.session_state["insights"])

elif section == "Export & Report":
    st.header("Export Datasets & Report")
    st.download_button("Download Raw CSV", to_csv_bytes(raw_df), "raw_dataset.csv", "text/csv")
    st.download_button("Download Cleaned CSV", to_csv_bytes(clean_df), "cleaned_dataset.csv", "text/csv")
    st.download_button(
        "Download Excel Workbook (.xlsx)",
        to_excel_bytes(raw_df, clean_df, eda),
        "eda_analysis.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    st.download_button(
        "Download Analysis JSON",
        to_json_bytes(meta, cleaning_summary, eda, clean_df, st.session_state.get("insights")),
        "eda_results.json",
        "application/json",
    )
    report_md = build_markdown_report(meta, cleaning_summary, eda, st.session_state.get("insights"))
    st.download_button("Download Analytical Report (.md)", report_md, "analytical_report.md", "text/markdown")
    st.code(report_md, language="markdown")
