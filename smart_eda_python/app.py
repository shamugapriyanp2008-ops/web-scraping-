"""Smart EDA – Interactive Data Analysis Dashboard (Streamlit)."""

from __future__ import annotations

import os

import streamlit as st
from dotenv import load_dotenv

from modules.ai_insights import generate_insights
from modules.cleaner import clean_dataset
from modules.eda import compute_eda, cross_tab, group_summary
from modules.loader import dataset_understanding, load_uploaded_file
from modules.report import to_csv_bytes, to_excel_bytes, to_pdf_bytes
from modules.visualizer import (
    bar_chart,
    box_plot_plotly,
    correlation_heatmap_mpl,
    count_plot_mpl,
    fig_to_png_bytes,
    histogram_chart,
    line_chart,
    pair_plot_mpl,
    pie_chart,
    scatter_plot,
)

load_dotenv()
st.set_page_config(page_title="Smart EDA – Interactive Data Analysis Dashboard", layout="wide")

st.sidebar.title("Smart EDA")
page = st.sidebar.radio(
    "Navigation",
    [
        "Dataset Upload",
        "Data Cleaning",
        "Statistical EDA",
        "Visualizations",
        "Outliers & Correlation",
        "AI Insights",
        "Download Reports",
    ],
)

uploaded = st.sidebar.file_uploader("Upload CSV or Excel", type=["csv", "tsv", "xlsx", "xls"])

if uploaded is None:
    st.title("Smart EDA – Interactive Data Analysis Dashboard")
    st.write(
        "Upload any CSV, TSV, or Excel dataset in the sidebar to inspect its structure, clean missing values and duplicates, "
        "perform univariate, bivariate, and multivariate EDA, detect IQR outliers, visualize patterns, and download PDF/Excel/CSV reports."
    )
    st.stop()

try:
    raw_df, sheets = load_uploaded_file(uploaded)
    if len(sheets) > 1:
        selected_sheet = st.sidebar.selectbox("Worksheet", sheets)
        raw_df, _ = load_uploaded_file(uploaded, sheet_name=selected_sheet)
except Exception as exc:
    st.error(str(exc))
    st.stop()

st.sidebar.markdown("---")
st.sidebar.subheader("Cleaning Controls")
c_dups = st.sidebar.checkbox("Remove duplicates", value=True)
c_ws = st.sidebar.checkbox("Trim whitespace", value=True)
c_case = st.sidebar.checkbox("Normalize casing", value=False)
c_types = st.sidebar.checkbox("Auto-convert numeric types", value=True)
c_missing = st.sidebar.selectbox("Missing values", ["keep", "median_mode", "mean_mode", "drop"])
c_outlier = st.sidebar.selectbox("IQR outlier treatment", ["keep", "cap", "remove"])

clean_df, cleaning = clean_dataset(
    raw_df,
    remove_duplicates=c_dups,
    trim_whitespace=c_ws,
    normalize_casing=c_case,
    convert_types=c_types,
    missing_strategy=c_missing,
    outlier_treatment=c_outlier,
)
understanding = dataset_understanding(raw_df)
eda = compute_eda(clean_df)

if page == "Dataset Upload":
    st.header("Data Understanding & Preview")
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Rows", understanding["rows"])
    c2.metric("Columns", understanding["cols"])
    c3.metric("Numeric", len(understanding["numeric_columns"]))
    c4.metric("Categorical", len(understanding["categorical_columns"]))
    st.subheader("Column Info & Data Types")
    st.dataframe(understanding["column_info"], use_container_width=True)
    st.subheader("First 5 Records (Head)")
    st.dataframe(understanding["head"], use_container_width=True)
    st.subheader("Last 5 Records (Tail)")
    st.dataframe(understanding["tail"], use_container_width=True)

elif page == "Data Cleaning":
    st.header("Before & After Cleaning Summary")
    c1, c2, c3, c4 = st.columns(4)
    c1.metric("Rows (Before → After)", f"{cleaning['raw_rows']} → {cleaning['cleaned_rows']}")
    c2.metric("Duplicates Removed", cleaning["duplicates_removed"])
    c3.metric("Missing (Before → After)", f"{cleaning['missing_before']} → {cleaning['missing_after']}")
    c4.metric("IQR Outliers Detected", cleaning["outliers_detected"])
    for action in cleaning["actions"]:
        st.write(f"- {action}")
    st.dataframe(clean_df.head(50), use_container_width=True)

elif page == "Statistical EDA":
    st.header("Univariate & Bivariate Statistical Analysis")
    tab1, tab2 = st.tabs(["Univariate", "Bivariate"])
    with tab1:
        if not eda["descriptive_stats"].empty:
            st.dataframe(eda["descriptive_stats"], use_container_width=True)
        col = st.selectbox("Inspect column", clean_df.columns)
        if col in eda["numeric_columns"]:
            st.plotly_chart(histogram_chart(clean_df, col), use_container_width=True)
        else:
            st.dataframe(clean_df[col].value_counts().head(20))
    with tab2:
        a = st.selectbox("Variable A", clean_df.columns, index=0)
        b = st.selectbox("Variable B", clean_df.columns, index=min(1, len(clean_df.columns) - 1))
        if a in eda["numeric_columns"] and b in eda["numeric_columns"]:
            st.plotly_chart(scatter_plot(clean_df, a, b), use_container_width=True)
        elif a in eda["numeric_columns"] or b in eda["numeric_columns"]:
            num_c = a if a in eda["numeric_columns"] else b
            cat_c = b if a in eda["numeric_columns"] else a
            st.dataframe(group_summary(clean_df, cat_c, num_c), use_container_width=True)
        else:
            st.dataframe(cross_tab(clean_df, a, b), use_container_width=True)

elif page == "Visualizations":
    st.header("Interactive & Statistical Visualizations")
    nums = eda["numeric_columns"]
    cats = eda["categorical_columns"] or list(clean_df.columns)
    c1, c2 = st.columns(2)
    with c1:
        bc = st.selectbox("Bar category", cats, key="bc")
        bm = st.selectbox("Bar metric", ["Count"] + nums, key="bm")
        st.plotly_chart(bar_chart(clean_df, bc, bm), use_container_width=True)
    with c2:
        pc = st.selectbox("Pie category", cats, key="pc")
        st.plotly_chart(pie_chart(clean_df, pc), use_container_width=True)

    cc = st.selectbox("Count plot column", cats, key="cc")
    cp_fig = count_plot_mpl(clean_df, cc)
    st.pyplot(cp_fig)
    st.download_button("Download Count Plot PNG", fig_to_png_bytes(cp_fig), "count_plot.png", "image/png")

    if nums:
        lc = st.selectbox("Line / Box column", nums, key="lc")
        c3, c4 = st.columns(2)
        with c3:
            st.plotly_chart(line_chart(clean_df, lc), use_container_width=True)
        with c4:
            st.plotly_chart(box_plot_plotly(clean_df, lc), use_container_width=True)

    if len(nums) >= 2:
        pp_fig = pair_plot_mpl(clean_df, nums)
        st.pyplot(pp_fig)
        st.download_button("Download Pair Plot PNG", fig_to_png_bytes(pp_fig), "pair_plot.png", "image/png")

elif page == "Outliers & Correlation":
    st.header("IQR Outlier Detection & Pearson Correlation")
    if not eda["outlier_summary"].empty:
        st.subheader("IQR Fence Summary")
        st.dataframe(eda["outlier_summary"], use_container_width=True)
    if not eda["correlation_matrix"].empty:
        st.subheader("Correlation Heatmap")
        hm_fig = correlation_heatmap_mpl(eda["correlation_matrix"])
        st.pyplot(hm_fig)
        st.download_button("Download Heatmap PNG", fig_to_png_bytes(hm_fig), "correlation_heatmap.png", "image/png")
        st.subheader("Top Correlated Pairs")
        st.dataframe(eda["correlation_pairs"], use_container_width=True)

elif page == "AI Insights":
    st.header("AI-Powered Data Insights")
    if not os.getenv("GEMINI_API_KEY"):
        st.info("Set GEMINI_API_KEY in your environment to enable optional AI-powered insights.")
    if st.button("Generate Insights"):
        with st.spinner("Analyzing computed EDA results..."):
            try:
                st.session_state["smart_eda_insights"] = generate_insights(uploaded.name, cleaning, eda, clean_df)
            except Exception as exc:
                st.error(str(exc))
    if st.session_state.get("smart_eda_insights"):
        st.markdown(st.session_state["smart_eda_insights"])

elif page == "Download Reports":
    st.header("Export Reports & Datasets")
    st.download_button(
        "Download Cleaned Dataset (CSV)",
        to_csv_bytes(clean_df),
        "cleaned_dataset.csv",
        "text/csv",
    )
    if not eda["descriptive_stats"].empty:
        st.download_button(
            "Download Statistical Summary (CSV)",
            to_csv_bytes(eda["descriptive_stats"]),
            "statistical_summary.csv",
            "text/csv",
        )
    st.download_button(
        "Download Analysis Results (Excel)",
        to_excel_bytes(raw_df, clean_df, eda),
        "smart_eda_results.xlsx",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    )
    st.download_button(
        "Download Complete EDA Report (PDF)",
        to_pdf_bytes(uploaded.name, cleaning, eda, st.session_state.get("smart_eda_insights")),
        "smart_eda_report.pdf",
        "application/pdf",
    )
