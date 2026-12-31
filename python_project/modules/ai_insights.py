"""AI-powered insights module using the Google GenAI Python SDK."""

from __future__ import annotations

import json
import os
from typing import Dict

import pandas as pd


def generate_ai_insights(meta: Dict, cleaning: Dict, eda: Dict, df: pd.DataFrame) -> str:
    """Summarize real EDA results into plain-English insights using Gemini."""
    api_key = os.getenv("GEMINI_API_KEY")
    if not api_key:
        raise RuntimeError(
            "GEMINI_API_KEY is not set. Export it in your environment or .env file to enable AI insights."
        )

    from google import genai

    client = genai.Client(api_key=api_key)
    summary_payload = {
        "source": meta,
        "cleaning": cleaning,
        "rows": eda["rows"],
        "columns": eda["cols"],
        "completeness_pct": eda["completeness_pct"],
        "descriptive_stats": eda["descriptive_stats"].to_dict(orient="records"),
        "sample_rows": df.head(6).to_dict(orient="records"),
    }

    prompt = (
        "You are a Senior Data Analyst. Based strictly on the following real scraped dataset summary, "
        "write a clear, plain-English Markdown report with:\n"
        "1. Executive Summary\n2. Key Trends\n3. Pattern Explanations\n"
        "4. Business Insights\n5. Data Quality Notes\n6. Conclusion\n\n"
        f"{json.dumps(summary_payload, default=str, indent=2)}"
    )

    response = client.models.generate_content(model="gemini-helium", contents=prompt)
    return response.text or "No insights text was returned."
