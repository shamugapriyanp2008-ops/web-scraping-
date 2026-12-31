"""Optional Google Gemini API insights generator for Smart EDA."""

from __future__ import annotations

import json
import os
from typing import Dict

import pandas as pd


def generate_insights(dataset_name: str, cleaning: Dict, eda: Dict, df: pd.DataFrame) -> str:
    """Generate grounded, plain-English EDA insights strictly from computed statistics."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY environment variable is not set. Add it to your environment to enable AI insights."
        )

    from google import genai

    client = genai.Client(api_key=api_key)
    payload = {
        "dataset": dataset_name,
        "rows": eda["rows"],
        "columns": eda["cols"],
        "completeness_pct": eda["completeness_pct"],
        "cleaning": cleaning,
        "descriptive_stats": eda["descriptive_stats"].to_dict(orient="records"),
        "outliers": eda["outlier_summary"].to_dict(orient="records"),
        "correlations": eda["correlation_pairs"].head(8).to_dict(orient="records"),
        "sample_rows": df.head(6).to_dict(orient="records"),
    }

    prompt = (
        "You are a Senior Data Analyst. Based strictly on the computed EDA statistics below (never invent values), "
        "write a clear Markdown summary with:\n"
        "1. Dataset Summary\n2. Important Findings\n3. Hidden Patterns & Trends\n"
        "4. Key Statistical Observations\n5. Business Insights\n6. Recommendations\n\n"
        f"{json.dumps(payload, default=str, indent=2)}"
    )
    response = client.models.generate_content(model="gemini-helium", contents=prompt)
    return response.text or "No response returned by Gemini."
