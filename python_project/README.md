# Web Scraping and Exploratory Data Analysis Dashboard

A complete, beginner-friendly Data Analytics application that scrapes real-time publicly accessible website data, cleans and preprocesses extracted records, performs Exploratory Data Analysis (EDA), renders interactive charts, generates optional AI-powered insights via Google Gemini, and exports CSV, Excel, JSON, and Markdown reports.

This repository includes:
- **Live Interactive Web Dashboard** (Root React + TypeScript + Express app running in this workspace)
- **Modular Python & Streamlit Project** (`python_project/`)

## Python Project Structure

```text
python_project/
├── app.py                  # Streamlit dashboard entry point
├── requirements.txt        # Python dependencies
├── README.md               # Setup and usage instructions
└── modules/
    ├── __init__.py
    ├── scraper.py          # Requests + BeautifulSoup scraping with robots.txt check
    ├── cleaner.py          # Pandas/NumPy cleaning, deduplication & type parsing
    ├── eda.py              # Descriptive stats, missing profile & correlations
    ├── visualizer.py       # Plotly, Matplotlib & Seaborn chart builders
    ├── ai_insights.py      # Optional Google Gemini API insights generator
    └── exporter.py         # CSV, Excel (.xlsx), JSON & Markdown report exports
```

## Setup & Execution (Python / Streamlit)

1. Navigate to the Python project folder:
   ```bash
   cd python_project
   ```

2. Create and activate a virtual environment:
   ```bash
   python -m venv .venv
   source .venv/bin/activate   # On Windows: .venv\Scripts\activate
   ```

3. Install dependencies:
   ```bash
   pip install -r requirements.txt
   ```

4. *(Optional)* Configure your Gemini API key via environment variable:
   ```bash
   export GEMINI_API_KEY="your_api_key_here"
   ```

5. Run the Streamlit dashboard:
   ```bash
   streamlit run app.py
   ```

## Recommended Public Test Sites

- `https://books.toscrape.com/` — Practice e-commerce catalog (prices, ratings, availability)
- `https://quotes.toscrape.com/` — Attributed quotes with tags and authors
- `https://en.wikipedia.org/wiki/List_of_countries_by_GDP_(nominal)` — Structured HTML tables

## Responsible Scraping Guidelines

- Checks `robots.txt` before fetching pages.
- Applies a polite crawl delay when fetching multiple pages.
- Rejects private/local network addresses and never bypasses CAPTCHAs, logins, or paywalls.
