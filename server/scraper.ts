import dns from 'node:dns/promises';
import net from 'node:net';
import * as cheerio from 'cheerio';

export type DataRecord = Record<string, string | number | boolean | null>;

export interface ScrapeMeta {
  url: string;
  finalUrl: string;
  pageTitle: string;
  pageDescription: string;
  httpStatus: number;
  fetchDurationMs: number;
  strategy: 'table' | 'catalog' | 'quotes' | 'hackernews' | 'articles' | 'headings';
  strategyLabel: string;
  pagesFetched: number;
  robotsAllowed: boolean;
  robotsSummary: string;
  totalRecords: number;
  columns: string[];
  availableTables?: Array<{ index: number; label: string; rows: number; cols: number }>;
  selectedTableIndex?: number;
  scrapedAt: string;
  notes: string[];
}

export interface ScrapeResult {
  meta: ScrapeMeta;
  records: DataRecord[];
}

const USER_AGENT =
  'WebScrapingEDABot/1.0 (+educational-data-analytics-dashboard; respects robots.txt)';
const MAX_RESPONSE_BYTES = 4 * 1024 * 1024; // 4 MB
const FETCH_TIMEOUT_MS = 12000;
const ROBOTS_TIMEOUT_MS = 4500;
const MAX_REDIRECTS = 3;
const POLITE_DELAY_MS = 550;

function isPrivateIpv4(ip: string): boolean {
  const parts = ip.split('.').map(Number);
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n) || n < 0 || n > 255)) {
    return true;
  }
  const [a, b] = parts;
  if (a === 0 || a === 10 || a === 127) return true;
  if (a === 169 && b === 254) return true;
  if (a === 172 && b >= 16 && b <= 31) return true;
  if (a === 192 && b === 168) return true;
  if (a === 100 && b >= 64 && b <= 127) return true;
  if (a >= 224) return true; // multicast & reserved
  return false;
}

function isPrivateIpv6(ip: string): boolean {
  const normalized = ip.toLowerCase();
  if (normalized === '::' || normalized === '::1') return true;
  if (normalized.startsWith('::ffff:')) {
    const mapped = normalized.slice(7);
    if (net.isIPv4(mapped)) return isPrivateIpv4(mapped);
  }
  if (normalized.startsWith('fc') || normalized.startsWith('fd')) return true;
  if (normalized.startsWith('fe80') || normalized.startsWith('fe9') || normalized.startsWith('fea') || normalized.startsWith('feb')) {
    return true;
  }
  if (normalized.startsWith('ff')) return true;
  return false;
}

function isBlockedHostname(hostname: string): boolean {
  const h = hostname.toLowerCase().trim().replace(/\.$/, '');
  if (!h) return true;
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h.endsWith('.local') ||
    h.endsWith('.internal') ||
    h === 'metadata.google.internal'
  ) {
    return true;
  }
  return false;
}

export async function validatePublicUrl(rawUrl: string): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new Error('Please enter a valid URL starting with http:// or https://.');
  }

  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    throw new Error('Only publicly accessible http:// and https:// URLs are supported.');
  }

  if (parsed.username || parsed.password) {
    throw new Error('URLs containing embedded login credentials are not allowed.');
  }

  if (isBlockedHostname(parsed.hostname)) {
    throw new Error('Local, private, and internal network addresses cannot be scraped.');
  }

  const hostIpType = net.isIP(parsed.hostname);
  if (hostIpType === 4 && isPrivateIpv4(parsed.hostname)) {
    throw new Error('Private or reserved IPv4 addresses cannot be scraped.');
  }
  if (hostIpType === 6 && isPrivateIpv6(parsed.hostname)) {
    throw new Error('Private or reserved IPv6 addresses cannot be scraped.');
  }

  if (hostIpType === 0) {
    let addresses: Array<{ address: string; family: number }>;
    try {
      addresses = await dns.lookup(parsed.hostname, { all: true, verbatim: true });
    } catch {
      throw new Error(`Could not resolve domain "${parsed.hostname}". Check the URL and try again.`);
    }
    if (!addresses.length) {
      throw new Error(`Domain "${parsed.hostname}" did not resolve to any IP address.`);
    }
    for (const addr of addresses) {
      if (addr.family === 4 && isPrivateIpv4(addr.address)) {
        throw new Error('Target domain resolves to a private network address and cannot be scraped.');
      }
      if (addr.family === 6 && isPrivateIpv6(addr.address)) {
        throw new Error('Target domain resolves to a private IPv6 address and cannot be scraped.');
      }
    }
  }

  return parsed;
}

async function fetchWithGuards(
  initialUrl: string,
  timeoutMs: number
): Promise<{ response: Response; finalUrl: string; text: string }> {
  let currentUrl = (await validatePublicUrl(initialUrl)).toString();

  for (let hop = 0; hop <= MAX_REDIRECTS; hop += 1) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);

    let res: Response;
    try {
      res = await fetch(currentUrl, {
        method: 'GET',
        redirect: 'manual',
        signal: controller.signal,
        headers: {
          'User-Agent': USER_AGENT,
          Accept: 'text/html,application/xhtml+xml,text/plain;q=0.9,*/*;q=0.5',
          'Accept-Language': 'en-US,en;q=0.9',
        },
      });
    } catch (err) {
      clearTimeout(timer);
      if (err instanceof Error && err.name === 'AbortError') {
        throw new Error('The target website took too long to respond (request timed out).');
      }
      throw new Error('Could not connect to the target website. It may be unreachable or blocking automated requests.');
    }

    if (res.status >= 300 && res.status < 400) {
      clearTimeout(timer);
      const location = res.headers.get('location');
      if (!location) {
        throw new Error('Received an invalid redirect from the target website.');
      }
      const nextUrl = new URL(location, currentUrl).toString();
      currentUrl = (await validatePublicUrl(nextUrl)).toString();
      continue;
    }

    const contentLength = Number(res.headers.get('content-length') || 0);
    if (contentLength > MAX_RESPONSE_BYTES) {
      clearTimeout(timer);
      throw new Error('The target webpage exceeds the 4 MB size limit.');
    }

    const reader = res.body?.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;

    try {
      if (reader) {
        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            totalBytes += value.byteLength;
            if (totalBytes > MAX_RESPONSE_BYTES) {
              await reader.cancel();
              throw new Error('The target webpage exceeds the 4 MB size limit.');
            }
            chunks.push(value);
          }
        }
      }
    } finally {
      clearTimeout(timer);
    }

    const combined = new Uint8Array(totalBytes);
    let offset = 0;
    for (const chunk of chunks) {
      combined.set(chunk, offset);
      offset += chunk.byteLength;
    }
    const text = new TextDecoder('utf-8', { fatal: false }).decode(combined);
    return { response: res, finalUrl: currentUrl, text };
  }

  throw new Error('Too many redirects encountered while fetching the URL.');
}

interface RobotsRule {
  allow: boolean;
  path: string;
}

function parseRobotsTxt(content: string): RobotsRule[] {
  const lines = content.split(/\r?\n/);
  const rules: RobotsRule[] = [];
  let activeAgent = false;
  let sawAnyRuleInGroup = false;

  for (const rawLine of lines) {
    const commentIdx = rawLine.indexOf('#');
    const line = (commentIdx >= 0 ? rawLine.slice(0, commentIdx) : rawLine).trim();
    if (!line) continue;

    const colonIdx = line.indexOf(':');
    if (colonIdx === -1) continue;
    const directive = line.slice(0, colonIdx).trim().toLowerCase();
    const value = line.slice(colonIdx + 1).trim();

    if (directive === 'user-agent') {
      if (sawAnyRuleInGroup) {
        activeAgent = false;
        sawAnyRuleInGroup = false;
      }
      if (value === '*' || value.toLowerCase().includes('webscrapingedabot')) {
        activeAgent = true;
      }
    } else if (activeAgent && (directive === 'disallow' || directive === 'allow')) {
      sawAnyRuleInGroup = true;
      if (value) {
        rules.push({ allow: directive === 'allow', path: value });
      }
    }
  }
  return rules;
}

function isPathAllowedByRules(pathnameAndSearch: string, rules: RobotsRule[]): { allowed: boolean; matchedRule?: string } {
  let bestMatch: RobotsRule | null = null;
  for (const rule of rules) {
    if (rule.path === '/') {
      if (!bestMatch || rule.path.length >= bestMatch.path.length) {
        bestMatch = rule;
      }
      continue;
    }
    const escaped = rule.path.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '.*');
    const pattern = escaped.endsWith('$') ? `^${escaped}` : `^${escaped}`;
    try {
      const regex = new RegExp(pattern);
      if (regex.test(pathnameAndSearch)) {
        if (!bestMatch || rule.path.length > bestMatch.path.length || (rule.path.length === bestMatch.path.length && rule.allow)) {
          bestMatch = rule;
        }
      }
    } catch {
      if (pathnameAndSearch.startsWith(rule.path)) {
        if (!bestMatch || rule.path.length >= bestMatch.path.length) {
          bestMatch = rule;
        }
      }
    }
  }
  if (!bestMatch) return { allowed: true };
  return {
    allowed: bestMatch.allow,
    matchedRule: `${bestMatch.allow ? 'Allow' : 'Disallow'}: ${bestMatch.path}`,
  };
}

async function checkRobotsTxt(targetUrl: URL): Promise<{ allowed: boolean; summary: string }> {
  const robotsUrl = `${targetUrl.origin}/robots.txt`;
  try {
    const { response, text } = await fetchWithGuards(robotsUrl, ROBOTS_TIMEOUT_MS);
    if (!response.ok || response.status >= 400) {
      return { allowed: true, summary: 'No robots.txt restriction file found (HTTP ' + response.status + ')' };
    }
    const rules = parseRobotsTxt(text);
    if (rules.length === 0) {
      return { allowed: true, summary: 'robots.txt allows access for general crawlers' };
    }
    const pathToCheck = `${targetUrl.pathname}${targetUrl.search}` || '/';
    const verdict = isPathAllowedByRules(pathToCheck, rules);
    if (!verdict.allowed) {
      return {
        allowed: false,
        summary: `Blocked by robots.txt rule (${verdict.matchedRule})`,
      };
    }
    return {
      allowed: true,
      summary: verdict.matchedRule
        ? `Allowed by robots.txt (${verdict.matchedRule})`
        : 'Allowed by robots.txt (no matching disallow rule)',
    };
  } catch {
    return { allowed: true, summary: 'robots.txt unreachable; proceeded with polite rate limit' };
  }
}

function cleanText(raw: string | undefined | null): string {
  if (!raw) return '';
  return raw.replace(/\s+/g, ' ').trim();
}

function sanitizeHref(raw: string | undefined, baseUrl: string): string {
  if (!raw) return '';
  try {
    const resolved = new URL(raw, baseUrl);
    if (resolved.protocol === 'http:' || resolved.protocol === 'https:') {
      return resolved.toString();
    }
    return '';
  } catch {
    return '';
  }
}

function parseRatingWord(classList: string | undefined): number | null {
  if (!classList) return null;
  const lower = classList.toLowerCase();
  if (lower.includes('five')) return 5;
  if (lower.includes('four')) return 4;
  if (lower.includes('three')) return 3;
  if (lower.includes('two')) return 2;
  if (lower.includes('one')) return 1;
  return null;
}

function detectAccessRestriction(html: string, status: number): string | null {
  if (status === 401) return 'This webpage requires authentication (HTTP 401). Login-protected pages cannot be scraped.';
  if (status === 403) return 'Access was denied by the website (HTTP 403). It may restrict automated access or require permission.';
  if (status === 429) return 'The website returned a rate-limit response (HTTP 429). Please wait before retrying.';
  const lower = html.toLowerCase().slice(0, 6000);
  if (
    lower.includes('cf-challenge') ||
    lower.includes('just a moment...') && lower.includes('cloudflare') ||
    lower.includes('g-recaptcha') && lower.includes('verify you are human') ||
    lower.includes('hcaptcha') && lower.includes('please verify')
  ) {
    return 'This page is protected by a CAPTCHA or bot-verification challenge and will not be bypassed.';
  }
  return null;
}

function extractColumnKey(rawHeader: string, index: number, used: Set<string>): string {
  let cleaned = cleanText(rawHeader)
    .replace(/\[[^\]]*\]/g, '')
    .trim();
  if (!cleaned) cleaned = `column_${index + 1}`;
  let key = cleaned;
  let suffix = 2;
  while (used.has(key.toLowerCase())) {
    key = `${cleaned}_${suffix}`;
    suffix += 1;
  }
  used.add(key.toLowerCase());
  return key;
}

function extractTables($: cheerio.CheerioAPI, baseUrl: string) {
  const tables: Array<{
    index: number;
    label: string;
    headers: string[];
    rows: DataRecord[];
  }> = [];

  $('table').each((tableIdx, tableEl) => {
    const $table = $(tableEl);
    // Skip nested layout tables
    if ($table.find('table').length > 2) return;
    const rawRows = $table.find('tr').toArray();
    if (rawRows.length < 3) return;

    let headers: string[] = [];
    const headerRow = $table.find('thead tr').first().length
      ? $table.find('thead tr').first()
      : $(rawRows[0]);

    const headerCells = headerRow.find('th, td').toArray();
    if (headerCells.length < 2) return;

    const used = new Set<string>();
    headers = headerCells.map((cell, i) => extractColumnKey($(cell).text(), i, used));

    const dataRows: DataRecord[] = [];
    const startIdx = $table.find('thead tr').length > 0 ? 0 : 1;
    const bodyRows = $table.find('tbody tr').length > 0 ? $table.find('tbody tr').toArray() : rawRows.slice(startIdx);

    for (const rowEl of bodyRows) {
      const cells = $(rowEl).find('th, td').toArray();
      if (cells.length < 2) continue;
      // Skip duplicate header row inside tbody
      const thCount = $(rowEl).find('th').length;
      if (thCount === cells.length && dataRows.length === 0) continue;

      const record: DataRecord = {};
      let nonEmpty = 0;
      let firstLink = '';

      headers.forEach((h, i) => {
        const cell = cells[i];
        if (!cell) {
          record[h] = '';
          return;
        }
        const $cell = $(cell);
        $cell.find('sup.reference, .mw-editsection').remove();
        const val = cleanText($cell.text());
        if (val) nonEmpty += 1;
        record[h] = val;
        if (!firstLink) {
          const href = $cell.find('a[href]').first().attr('href');
          if (href && !href.startsWith('#')) {
            firstLink = sanitizeHref(href, baseUrl);
          }
        }
      });

      if (nonEmpty >= Math.max(1, Math.floor(headers.length * 0.4))) {
        if (firstLink && !headers.some((h) => h.toLowerCase().includes('url') || h.toLowerCase().includes('link'))) {
          record.source_link = firstLink;
        }
        dataRows.push(record);
      }
    }

    if (dataRows.length >= 2) {
      const caption = cleanText($table.find('caption').first().text());
      const prevHeading = cleanText($table.prevAll('h2, h3, h4').first().text().replace(/\[edit\]/gi, ''));
      const label = caption || prevHeading || `Table ${tableIdx + 1} (${headers.slice(0, 3).join(', ')})`;
      tables.push({
        index: tableIdx,
        label: label.slice(0, 80),
        headers: dataRows[0] && 'source_link' in dataRows[0] ? [...headers, 'source_link'] : headers,
        rows: dataRows,
      });
    }
  });

  return tables;
}

function extractBooksOrCatalog($: cheerio.CheerioAPI, baseUrl: string): DataRecord[] {
  const records: DataRecord[] = [];
  const bookCategory = cleanText($('.page-header h1, .breadcrumb li.active').last().text());

  // 1) Books to Scrape & semantic product_pod pattern
  const productPods = $('article.product_pod, .product-card, .product-item, [itemtype*="Product"]');
  if (productPods.length >= 3) {
    productPods.each((idx, el) => {
      const $el = $(el);
      const titleEl = $el.find('h3 a, h2 a, h4 a, .product-title, [itemprop="name"]').first();
      const title = cleanText(titleEl.attr('title') || titleEl.text());
      const priceText = cleanText($el.find('.price_color, .price, [itemprop="price"]').first().text());
      const availability = cleanText($el.find('.availability, .instock, [itemprop="availability"]').first().text());
      const ratingClass = $el.find('.star-rating').attr('class');
      const ratingText = cleanText($el.find('[itemprop="ratingValue"], .rating').first().text());
      let rating: number | string = '';
      const wordRating = parseRatingWord(ratingClass);
      if (wordRating !== null) {
        rating = wordRating;
      } else if (ratingText) {
        rating = ratingText;
      }
      const description = cleanText($el.find('p.description, .product-description, [itemprop="description"]').first().text());
      const link = sanitizeHref($el.find('a[href]').first().attr('href'), baseUrl);
      const imgAlt = cleanText($el.find('img').first().attr('alt'));

      if (title || priceText) {
        records.push({
          rank: idx + 1,
          title: title || imgAlt || '',
          category: bookCategory || 'Catalog',
          price: priceText,
          rating: rating === '' ? null : rating,
          availability: availability || 'Listed',
          description: description || null,
          title_length: (title || imgAlt || '').length,
          link,
        });
      }
    });
  }
  return records;
}

function extractQuotes($: cheerio.CheerioAPI, baseUrl: string): DataRecord[] {
  const quoteEls = $('.quote, blockquote');
  if (quoteEls.length < 3) return [];
  const records: DataRecord[] = [];
  quoteEls.each((idx, el) => {
    const $el = $(el);
    const quoteText = cleanText($el.find('.text, [itemprop="text"], p').first().text() || $el.text())
      .replace(/^[“"]+|[”"]+$/g, '');
    const author = cleanText($el.find('.author, [itemprop="author"], cite, footer').first().text());
    const tags = $el
      .find('.tag, [rel="tag"]')
      .map((_, t) => cleanText($(t).text()))
      .get()
      .filter(Boolean);
    const authorHref = sanitizeHref($el.find('a[href*="author"], a[href]').first().attr('href'), baseUrl);
    if (quoteText && quoteText.length >= 10) {
      records.push({
        id: idx + 1,
        quote: quoteText,
        author: author || null,
        primary_tag: tags[0] || 'general',
        tags: tags.join(', ') || null,
        tag_count: tags.length,
        word_count: quoteText.split(/\s+/).filter(Boolean).length,
        char_count: quoteText.length,
        author_link: authorHref || null,
      });
    }
  });
  return records;
}

function extractHackerNews($: cheerio.CheerioAPI, baseUrl: string): DataRecord[] {
  const rows = $('tr.athing');
  if (rows.length < 5) return [];
  const records: DataRecord[] = [];
  rows.each((_, el) => {
    const $row = $(el);
    const rankRaw = cleanText($row.find('.rank').text()).replace('.', '');
    const titleAnchor = $row.find('.titleline > a').first();
    const title = cleanText(titleAnchor.text());
    const link = sanitizeHref(titleAnchor.attr('href'), baseUrl);
    const site = cleanText($row.find('.sitestr').text());
    const $sub = $row.next('tr').find('.subtext');
    const scoreRaw = cleanText($sub.find('.score').text());
    const points = scoreRaw ? parseInt(scoreRaw.replace(/[^\d]/g, ''), 10) : null;
    const author = cleanText($sub.find('.hnuser').text()) || null;
    const age = cleanText($sub.find('.age a').text()) || null;
    const commentText = cleanText($sub.find('a').last().text());
    const commentsMatch = commentText.match(/(\d+)\s+comment/i);
    const comments = commentsMatch ? parseInt(commentsMatch[1], 10) : 0;

    if (title) {
      records.push({
        rank: rankRaw ? parseInt(rankRaw, 10) : records.length + 1,
        title,
        domain: site || 'news.ycombinator.com',
        points: Number.isFinite(points) ? points : null,
        comments,
        author,
        posted_age: age,
        title_length: title.length,
        link,
      });
    }
  });
  return records;
}

function extractArticles($: cheerio.CheerioAPI, baseUrl: string): DataRecord[] {
  const items = $('article, main section, .post, .entry, .story, .news-item, .card');
  const records: DataRecord[] = [];
  const seen = new Set<string>();

  items.each((_, el) => {
    const $el = $(el);
    const heading = cleanText($el.find('h1, h2, h3, h4').first().text());
    if (!heading || heading.length < 4 || seen.has(heading.toLowerCase())) return;
    seen.add(heading.toLowerCase());
    const description = cleanText($el.find('p').first().text()).slice(0, 280);
    const dateText =
      cleanText($el.find('time').first().attr('datetime') || $el.find('time, .date, .published').first().text()) || null;
    const author = cleanText($el.find('.author, [rel="author"]').first().text()) || null;
    const link = sanitizeHref($el.find('h1 a, h2 a, h3 a, a[href]').first().attr('href'), baseUrl) || null;
    const wordCount = cleanText($el.text()).split(/\s+/).filter(Boolean).length;
    const linkCount = $el.find('a[href]').length;

    records.push({
      index: records.length + 1,
      title: heading,
      description: description || null,
      author,
      date: dateText,
      word_count: wordCount,
      title_length: heading.length,
      link_count: linkCount,
      link,
    });
  });

  return records.length >= 3 ? records : [];
}

function extractHeadingsAndLinks($: cheerio.CheerioAPI, baseUrl: string): DataRecord[] {
  const records: DataRecord[] = [];
  const seen = new Set<string>();

  $('h1, h2, h3, h4').each((_, el) => {
    const $el = $(el);
    const heading = cleanText($el.text().replace(/\[edit\]/gi, ''));
    if (!heading || heading.length < 3 || seen.has(heading.toLowerCase())) return;
    seen.add(heading.toLowerCase());
    const tag = el.tagName?.toUpperCase() || 'H2';
    const level = Number(tag.replace('H', '')) || 2;
    const nextPara = cleanText($el.nextAll('p').first().text()).slice(0, 240);
    const anchor = sanitizeHref($el.find('a[href]').first().attr('href') || $el.nextAll('p').first().find('a[href]').first().attr('href'), baseUrl);

    records.push({
      index: records.length + 1,
      level: tag,
      heading_depth: level,
      title: heading,
      excerpt: nextPara || null,
      title_length: heading.length,
      excerpt_words: nextPara ? nextPara.split(/\s+/).filter(Boolean).length : 0,
      link: anchor || null,
    });
  });

  // Supplement with notable links if very few headings exist
  if (records.length < 5) {
    $('a[href]').each((_, el) => {
      if (records.length >= 60) return;
      const $el = $(el);
      const text = cleanText($el.text());
      const href = sanitizeHref($el.attr('href'), baseUrl);
      if (!text || text.length < 4 || !href || seen.has(text.toLowerCase())) return;
      seen.add(text.toLowerCase());
      records.push({
        index: records.length + 1,
        level: 'LINK',
        heading_depth: 5,
        title: text.slice(0, 140),
        excerpt: null,
        title_length: text.length,
        excerpt_words: 0,
        link: href,
      });
    });
  }

  return records;
}

function findNextPageUrl($: cheerio.CheerioAPI, currentUrl: string): string | null {
  const candidates = [
    $('li.next a[href]').attr('href'),
    $('a[rel="next"]').attr('href'),
    $('a.morelink[href]').attr('href'),
    $('a:contains("Next")').filter((_, el) => cleanText($(el).text()).toLowerCase() === 'next').first().attr('href'),
  ];
  for (const href of candidates) {
    const resolved = sanitizeHref(href, currentUrl);
    if (resolved && resolved !== currentUrl) return resolved;
  }
  return null;
}

export async function scrapeWebsite(options: {
  url: string;
  maxPages?: number;
  tableIndex?: number;
  mode?: 'auto' | 'table' | 'headings' | 'catalog';
}): Promise<ScrapeResult> {
  const startedAt = Date.now();
  const maxPages = Math.max(1, Math.min(3, Math.floor(options.maxPages ?? 1)));
  const notes: string[] = [];

  const targetUrl = await validatePublicUrl(options.url);
  const robots = await checkRobotsTxt(targetUrl);
  if (!robots.allowed) {
    throw new Error(`Scraping paused to respect robots.txt: ${robots.summary}. Please try a publicly allowed page.`);
  }

  let currentPageUrl = targetUrl.toString();
  let pagesFetched = 0;
  let lastStatus = 200;
  let pageTitle = '';
  let pageDescription = '';
  let strategy: ScrapeMeta['strategy'] = 'headings';
  let strategyLabel = 'Headings & Section Content';
  let availableTables: ScrapeMeta['availableTables'] = undefined;
  let selectedTableIndex: number | undefined = undefined;
  let combinedRecords: DataRecord[] = [];
  const visitedUrls = new Set<string>();

  while (pagesFetched < maxPages && !visitedUrls.has(currentPageUrl)) {
    visitedUrls.add(currentPageUrl);
    if (pagesFetched > 0) {
      // Polite crawl delay between pages
      await new Promise((r) => setTimeout(r, POLITE_DELAY_MS));
      const nextRobots = await checkRobotsTxt(new URL(currentPageUrl));
      if (!nextRobots.allowed) {
        notes.push(`Stopped pagination after page ${pagesFetched} to respect robots.txt.`);
        break;
      }
    }

    const { response, finalUrl, text } = await fetchWithGuards(currentPageUrl, FETCH_TIMEOUT_MS);
    lastStatus = response.status;

    const restriction = detectAccessRestriction(text, response.status);
    if (restriction) {
      if (pagesFetched === 0) throw new Error(restriction);
      notes.push(`Stopped pagination at page ${pagesFetched + 1}: ${restriction}`);
      break;
    }

    if (!response.ok) {
      if (pagesFetched === 0) {
        throw new Error(`Website returned HTTP ${response.status} (${response.statusText || 'Error'}).`);
      }
      notes.push(`Stopped pagination at page ${pagesFetched + 1} (HTTP ${response.status}).`);
      break;
    }

    const contentType = response.headers.get('content-type') || '';
    if (!contentType.includes('text/html') && !contentType.includes('application/xhtml') && !text.includes('<html')) {
      throw new Error(`Unsupported content type "${contentType || 'unknown'}". Please provide a standard HTML webpage URL.`);
    }

    const $ = cheerio.load(text);
    $('script, style, noscript, svg').remove();

    if (pagesFetched === 0) {
      pageTitle = cleanText($('title').first().text()) || targetUrl.hostname;
      pageDescription =
        cleanText($('meta[name="description"]').attr('content') || $('meta[property="og:description"]').attr('content')) ||
        '';
      currentPageUrl = finalUrl;
    }

    const tables = extractTables($, finalUrl);
    if (pagesFetched === 0 && tables.length > 0) {
      availableTables = tables.map((t) => ({
        index: t.index,
        label: t.label,
        rows: t.rows.length,
        cols: t.headers.length,
      }));
    }

    let pageRecords: DataRecord[] = [];
    const mode = options.mode ?? 'auto';

    if (mode === 'table' || (mode === 'auto' && tables.length > 0 && (options.tableIndex !== undefined || tables[0].rows.length >= 4))) {
      // Pick table by user index or richest table
      let chosen = tables[0];
      if (options.tableIndex !== undefined) {
        chosen = tables.find((t) => t.index === options.tableIndex) || tables[0];
      } else if (tables.length > 1) {
        chosen = [...tables].sort((a, b) => b.rows.length * b.headers.length - a.rows.length * a.headers.length)[0];
      }
      if (chosen) {
        strategy = 'table';
        strategyLabel = `HTML Table: ${chosen.label}`;
        selectedTableIndex = chosen.index;
        pageRecords = chosen.rows;
      }
    }

    if (pageRecords.length === 0 && (mode === 'auto' || mode === 'catalog')) {
      const catalog = extractBooksOrCatalog($, finalUrl);
      if (catalog.length >= 3) {
        strategy = 'catalog';
        strategyLabel = 'Product / Catalog Cards';
        pageRecords = catalog;
      }
    }

    if (pageRecords.length === 0 && mode === 'auto') {
      const hn = extractHackerNews($, finalUrl);
      if (hn.length >= 5) {
        strategy = 'hackernews';
        strategyLabel = 'News Feed & Discussion Listings';
        pageRecords = hn;
      }
    }

    if (pageRecords.length === 0 && mode === 'auto') {
      const quotes = extractQuotes($, finalUrl);
      if (quotes.length >= 3) {
        strategy = 'quotes';
        strategyLabel = 'Quotes & Attributed Entries';
        pageRecords = quotes;
      }
    }

    if (pageRecords.length === 0 && mode === 'auto') {
      const articles = extractArticles($, finalUrl);
      if (articles.length >= 3) {
        strategy = 'articles';
        strategyLabel = 'Article & Content Blocks';
        pageRecords = articles;
      }
    }

    if (pageRecords.length === 0) {
      strategy = 'headings';
      strategyLabel = 'Headings, Excerpts & Links';
      pageRecords = extractHeadingsAndLinks($, finalUrl);
    }

    if (pagesFetched > 0 && pageRecords.length > 0) {
      // Annotate page number when paginating
      pageRecords = pageRecords.map((r) => ({ ...r, page_number: pagesFetched + 1 }));
    } else if (maxPages > 1 && pageRecords.length > 0) {
      pageRecords = pageRecords.map((r) => ({ ...r, page_number: 1 }));
    }

    combinedRecords = combinedRecords.concat(pageRecords);
    pagesFetched += 1;

    if (pagesFetched < maxPages) {
      const nextUrl = findNextPageUrl($, finalUrl);
      if (!nextUrl || visitedUrls.has(nextUrl)) {
        notes.push(`Reached final available page after ${pagesFetched} page(s).`);
        break;
      }
      currentPageUrl = nextUrl;
    }
  }

  if (combinedRecords.length === 0) {
    throw new Error(
      'No structured records could be extracted from this page. It may render content exclusively via client-side JavaScript or contain minimal HTML text.'
    );
  }

  // Cap total records at 500 to keep browser charts snappy
  if (combinedRecords.length > 500) {
    notes.push(`Trimmed dataset from ${combinedRecords.length} to 500 records for interactive analysis.`);
    combinedRecords = combinedRecords.slice(0, 500);
  }

  const colSet = new Set<string>();
  for (const row of combinedRecords) {
    for (const k of Object.keys(row)) {
      colSet.add(k);
    }
  }
  const columns = Array.from(colSet);

  return {
    meta: {
      url: options.url.trim(),
      finalUrl: currentPageUrl,
      pageTitle,
      pageDescription,
      httpStatus: lastStatus,
      fetchDurationMs: Date.now() - startedAt,
      strategy,
      strategyLabel,
      pagesFetched,
      robotsAllowed: robots.allowed,
      robotsSummary: robots.summary,
      totalRecords: combinedRecords.length,
      columns,
      availableTables,
      selectedTableIndex,
      scrapedAt: new Date().toISOString(),
      notes,
    },
    records: combinedRecords,
  };
}
