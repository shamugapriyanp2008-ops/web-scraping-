"""Responsible web scraping module using Requests and BeautifulSoup."""

from __future__ import annotations

import ipaddress
import re
import socket
import time
from typing import Dict, List, Optional, Tuple
from urllib.parse import urljoin, urlparse
from urllib.robotparser import RobotFileParser

import pandas as pd
import requests
from bs4 import BeautifulSoup

USER_AGENT = "WebScrapingEDABot/1.0 (+educational-analytics-dashboard)"
TIMEOUT_SECONDS = 12
POLITE_DELAY_SECONDS = 0.6


def _is_public_url(raw_url: str) -> Tuple[bool, str]:
    """Validate scheme and ensure target host resolves to a public IP."""
    try:
        parsed = urlparse(raw_url.strip())
    except Exception:
        return False, "Please enter a valid URL starting with http:// or https://."

    if parsed.scheme not in {"http", "https"} or not parsed.hostname:
        return False, "Only publicly accessible http:// and https:// URLs are supported."

    if parsed.username or parsed.password:
        return False, "URLs containing credentials are not permitted."

    host = parsed.hostname.lower().strip(".")
    if host == "localhost" or host.endswith((".local", ".internal", ".localhost")):
        return False, "Local or internal hostnames cannot be scraped."

    try:
        addr_info = socket.getaddrinfo(host, None)
        for item in addr_info:
            ip = ipaddress.ip_address(item[4][0])
            if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved or ip.is_multicast:
                return False, "Target address resolves to a private or reserved network."
    except socket.gaierror:
        return False, f"Could not resolve domain '{host}'."

    return True, ""


def check_robots_txt(url: str) -> Tuple[bool, str]:
    """Check robots.txt rules for the target URL before scraping."""
    parsed = urlparse(url)
    robots_url = f"{parsed.scheme}://{parsed.netloc}/robots.txt"
    rp = RobotFileParser()
    try:
        resp = requests.get(robots_url, headers={"User-Agent": USER_AGENT}, timeout=5)
        if resp.status_code >= 400:
            return True, f"No robots.txt restriction found (HTTP {resp.status_code})."
        rp.parse(resp.text.splitlines())
        allowed = rp.can_fetch(USER_AGENT, url) and rp.can_fetch("*", url)
        return allowed, "Allowed by robots.txt." if allowed else "Blocked by robots.txt policy."
    except requests.RequestException:
        return True, "robots.txt unreachable; proceeding with polite crawl delay."


def _parse_rating_word(classes: List[str]) -> Optional[int]:
    lookup = {"one": 1, "two": 2, "three": 3, "four": 4, "five": 5}
    for cls in classes:
        if cls.lower() in lookup:
            return lookup[cls.lower()]
    return None


def _clean_text(text: Optional[str]) -> str:
    return re.sub(r"\s+", " ", (text or "")).strip()


def _extract_tables(soup: BeautifulSoup, base_url: str) -> List[Dict]:
    results = []
    for idx, table in enumerate(soup.find_all("table")):
        rows = table.find_all("tr")
        if len(rows) < 3:
            continue
        header_row = table.find("thead").find("tr") if table.find("thead") else rows[0]
        headers = [_clean_text(th.get_text()) or f"col_{i+1}" for i, th in enumerate(header_row.find_all(["th", "td"]))]
        if len(headers) < 2:
            continue
        data = []
        body_rows = table.find("tbody").find_all("tr") if table.find("tbody") else rows[1:]
        for tr in body_rows:
            cells = tr.find_all(["th", "td"])
            if len(cells) < 2:
                continue
            record = {}
            for i, col in enumerate(headers):
                cell_text = _clean_text(cells[i].get_text()) if i < len(cells) else ""
                record[col] = cell_text
            link_tag = tr.find("a", href=True)
            if link_tag:
                record["source_link"] = urljoin(base_url, link_tag["href"])
            data.append(record)
        if len(data) >= 2:
            results.append({"index": idx, "df": pd.DataFrame(data)})
    return results


def _extract_catalog(soup: BeautifulSoup, base_url: str) -> List[Dict]:
    items = soup.select("article.product_pod, .product-card, .product-item")
    records = []
    for idx, el in enumerate(items, start=1):
        title_el = el.select_one("h3 a, h2 a, .product-title")
        title = _clean_text(title_el.get("title") or title_el.get_text()) if title_el else ""
        price = _clean_text(el.select_one(".price_color, .price").get_text()) if el.select_one(".price_color, .price") else ""
        avail = _clean_text(el.select_one(".availability, .instock").get_text()) if el.select_one(".availability, .instock") else ""
        star_el = el.select_one(".star-rating")
        rating = _parse_rating_word(star_el.get("class", [])) if star_el else None
        link_el = el.find("a", href=True)
        records.append({
            "rank": idx,
            "title": title,
            "price": price,
            "rating": rating,
            "availability": avail,
            "title_length": len(title),
            "link": urljoin(base_url, link_el["href"]) if link_el else "",
        })
    return records


def _extract_quotes(soup: BeautifulSoup, base_url: str) -> List[Dict]:
    quotes = soup.select(".quote")
    records = []
    for idx, el in enumerate(quotes, start=1):
        text = _clean_text(el.select_one(".text").get_text()) if el.select_one(".text") else ""
        author = _clean_text(el.select_one(".author").get_text()) if el.select_one(".author") else ""
        tags = [_clean_text(t.get_text()) for t in el.select(".tag")]
        link_el = el.find("a", href=True)
        if text:
            records.append({
                "id": idx,
                "quote": text.strip('“”"'),
                "author": author,
                "primary_tag": tags[0] if tags else "general",
                "tag_count": len(tags),
                "word_count": len(text.split()),
                "char_count": len(text),
                "author_link": urljoin(base_url, link_el["href"]) if link_el else "",
            })
    return records


def _extract_headings(soup: BeautifulSoup, base_url: str) -> List[Dict]:
    records = []
    seen = set()
    for idx, h in enumerate(soup.find_all(["h1", "h2", "h3", "h4"]), start=1):
        title = _clean_text(h.get_text()).replace("[edit]", "").strip()
        if not title or title.lower() in seen:
            continue
        seen.add(title.lower())
        p = h.find_next("p")
        excerpt = _clean_text(p.get_text())[:240] if p else ""
        a = h.find("a", href=True)
        records.append({
            "index": idx,
            "level": h.name.upper(),
            "title": title,
            "excerpt": excerpt,
            "title_length": len(title),
            "excerpt_words": len(excerpt.split()) if excerpt else 0,
            "link": urljoin(base_url, a["href"]) if a else "",
        })
    return records


def scrape_website(url: str, max_pages: int = 1, mode: str = "auto") -> Tuple[pd.DataFrame, Dict]:
    """Scrape a publicly accessible webpage into a Pandas DataFrame with metadata."""
    ok, err = _is_public_url(url)
    if not ok:
        raise ValueError(err)

    allowed, robots_msg = check_robots_txt(url)
    if not allowed:
        raise PermissionError(f"Scraping stopped: {robots_msg}")

    max_pages = max(1, min(3, int(max_pages)))
    current_url = url.strip()
    frames: List[pd.DataFrame] = []
    visited = set()
    page_title = ""
    strategy = "headings"
    started = time.time()

    for page_num in range(1, max_pages + 1):
        if current_url in visited:
            break
        visited.add(current_url)
        if page_num > 1:
            time.sleep(POLITE_DELAY_SECONDS)

        resp = requests.get(current_url, headers={"User-Agent": USER_AGENT}, timeout=TIMEOUT_SECONDS)
        if resp.status_code in {401, 403}:
            raise PermissionError(f"Website denied access (HTTP {resp.status_code}).")
        resp.raise_for_status()

        soup = BeautifulSoup(resp.text, "lxml")
        for tag in soup(["script", "style", "noscript", "svg"]):
            tag.decompose()

        if page_num == 1:
            page_title = _clean_text(soup.title.string) if soup.title and soup.title.string else urlparse(current_url).netloc

        df_page = pd.DataFrame()
        if mode in {"auto", "table"}:
            tables = _extract_tables(soup, current_url)
            if tables:
                best = max(tables, key=lambda t: t["df"].shape[0] * t["df"].shape[1])
                df_page = best["df"]
                strategy = "HTML Table"

        if df_page.empty and mode in {"auto", "catalog"}:
            catalog = _extract_catalog(soup, current_url)
            if len(catalog) >= 3:
                df_page = pd.DataFrame(catalog)
                strategy = "Product / Catalog Cards"

        if df_page.empty and mode == "auto":
            quotes = _extract_quotes(soup, current_url)
            if len(quotes) >= 3:
                df_page = pd.DataFrame(quotes)
                strategy = "Quotes Feed"

        if df_page.empty:
            df_page = pd.DataFrame(_extract_headings(soup, current_url))
            strategy = "Headings & Excerpts"

        if not df_page.empty:
            if max_pages > 1:
                df_page["page_number"] = page_num
            frames.append(df_page)

        next_link = soup.select_one("li.next a[href], a[rel='next']")
        if page_num < max_pages and next_link:
            current_url = urljoin(current_url, next_link["href"])
        else:
            break

    if not frames:
        raise ValueError("No structured records were found on this webpage.")

    combined = pd.concat(frames, ignore_index=True)
    meta = {
        "url": url,
        "page_title": page_title,
        "strategy": strategy,
        "robots_status": robots_msg,
        "pages_fetched": len(frames),
        "raw_rows": int(len(combined)),
        "raw_columns": int(len(combined.columns)),
        "duration_ms": int((time.time() - started) * 1000),
    }
    return combined, meta
