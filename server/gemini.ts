import { GoogleGenAI } from '@google/genai';

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
});

export interface InsightsRequestPayload {
  sourceUrl: string;
  pageTitle: string;
  strategyLabel: string;
  rowCount: number;
  columnCount: number;
  duplicatesRemoved: number;
  missingCellsCount: number;
  numericStats: Array<{
    column: string;
    count: number;
    mean: number | null;
    median: number | null;
    std: number | null;
    min: number | null;
    max: number | null;
  }>;
  topCategories: Array<{
    column: string;
    values: Array<{ label: string; count: number }>;
  }>;
  strongCorrelations: Array<{
    colA: string;
    colB: string;
    r: number;
  }>;
  sampleRows: Array<Record<string, string | number | boolean | null>>;
}

export interface AIInsightsResponse {
  executiveSummary: string;
  keyTrends: string[];
  patternExplanations: string[];
  businessInsights: string[];
  dataQualityNotes: string[];
  recommendedActions: string[];
  conclusions: string;
}

const INSIGHTS_SCHEMA = {
  type: 'object',
  properties: {
    executiveSummary: {
      type: 'string',
      description: 'A clear 3-4 sentence plain-English executive summary of what was scraped and the main quantitative findings.',
    },
    keyTrends: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 5 concise bullet points highlighting observable trends with exact numbers from the dataset.',
    },
    patternExplanations: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 4 plain-English explanations of distributions, outliers, spreads, or correlations found in the data.',
    },
    businessInsights: {
      type: 'array',
      items: { type: 'string' },
      description: '3 to 4 practical analytical or business takeaways derived strictly from the provided data.',
    },
    dataQualityNotes: {
      type: 'array',
      items: { type: 'string' },
      description: '2 to 4 observations about missing values, duplicates removed, sample size limitations, or type parsing.',
    },
    recommendedActions: {
      type: 'array',
      items: { type: 'string' },
      description: '3 concrete next steps for further data collection or deeper exploratory analysis.',
    },
    conclusions: {
      type: 'string',
      description: 'A balanced 2-3 sentence concluding paragraph suitable for a data analytics report.',
    },
  },
  required: [
    'executiveSummary',
    'keyTrends',
    'patternExplanations',
    'businessInsights',
    'dataQualityNotes',
    'recommendedActions',
    'conclusions',
  ],
} as const;

export async function generateDatasetInsights(
  payload: InsightsRequestPayload
): Promise<AIInsightsResponse> {
  if (!process.env.GEMINI_API_KEY) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Add it in Settings > Secrets to enable AI-powered insights.'
    );
  }

  const prompt = [
    'Analyze the following real scraped dataset summary and produce clear, accurate, plain-English exploratory data analysis insights.',
    'Do not fabricate numbers that are not present below. Always ground observations directly in the provided statistics and sample rows.',
    '',
    `Source URL: ${payload.sourceUrl}`,
    `Page Title: ${payload.pageTitle}`,
    `Extraction Method: ${payload.strategyLabel}`,
    `Cleaned Rows: ${payload.rowCount}`,
    `Columns: ${payload.columnCount}`,
    `Duplicates Removed: ${payload.duplicatesRemoved}`,
    `Remaining Missing Cells: ${payload.missingCellsCount}`,
    '',
    'Numeric Column Statistics:',
    JSON.stringify(payload.numericStats, null, 2),
    '',
    'Top Categorical Distributions:',
    JSON.stringify(payload.topCategories, null, 2),
    '',
    'Notable Correlations (Pearson r):',
    JSON.stringify(payload.strongCorrelations, null, 2),
    '',
    'Sample Rows (first 8):',
    JSON.stringify(payload.sampleRows.slice(0, 8), null, 2),
  ].join('\n');

  const interaction = await ai.interactions.create({
    model: 'gemini-helium',
    store: false,
    system_instruction:
      'You are a Senior Data Analyst writing clear, concise, beginner-friendly analytical reports based strictly on actual scraped datasets. Cite exact numbers from the summary. Avoid hype, buzzwords, and unsupported speculation.',
    input: prompt,
    response_format: {
      type: 'text',
      mime_type: 'application/json',
      schema: INSIGHTS_SCHEMA,
    },
  });

  const rawText = interaction.output_text?.trim();
  if (!rawText) {
    throw new Error('The AI service returned an empty response. Please try again.');
  }

  try {
    return JSON.parse(rawText) as AIInsightsResponse;
  } catch {
    throw new Error('Failed to parse the AI insights response. Please try again.');
  }
}
