# Smart EDA – Interactive Data Analysis Dashboard (Python / Streamlit)

A modular Exploratory Data Analysis web application built with Python, Pandas, NumPy, Matplotlib, Seaborn, Plotly, Streamlit, OpenPyXL, FPDF2, and optional Google Gemini API integration.

## Folder Structure

```text
smart_eda_python/
├── app.py                  # Streamlit dashboard
├── requirements.txt        # Python dependencies
├── README.md               # Installation & execution guide
└── modules/
    ├── __init__.py
    ├── loader.py           # CSV/Excel upload validation & data understanding
    ├── cleaner.py          # Preprocessing, casing normalization & IQR treatment
    ├── eda.py              # Univariate, bivariate, outlier & correlation stats
    ├── visualizer.py       # All 9 Plotly/Seaborn/Matplotlib visualizations + PNG
    ├── ai_insights.py      # Optional Google Gemini API insights
    └── report.py           # CSV, Excel (.xlsx) & PDF (FPDF2) report exports
```

## Setup & Execution

```bash
cd smart_eda_python
python -m venv .venv
source .venv/bin/activate     # Windows: .venv\Scripts\activate
pip install -r requirements.txt
export GEMINI_API_KEY="your_key_here"   # Optional
streamlit run app.py
```
