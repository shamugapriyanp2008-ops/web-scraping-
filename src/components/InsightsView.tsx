import { useState } from 'react';
import { AlertCircle, Check, Copy, Loader2, RefreshCw } from 'lucide-react';
import type { AIInsightsResponse } from '../types';

interface InsightsViewProps {
  insights: AIInsightsResponse | null;
  isLoading: boolean;
  error: string | null;
  onGenerate: () => void;
  sourceTitle: string;
}

export function InsightsView({
  insights,
  isLoading,
  error,
  onGenerate,
  sourceTitle,
}: InsightsViewProps) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    if (!insights) return;
    const text = [
      `Executive Summary: ${insights.executiveSummary}`,
      '',
      'Key Trends:',
      ...insights.keyTrends.map((t) => `- ${t}`),
      '',
      'Pattern Explanations:',
      ...insights.patternExplanations.map((t) => `- ${t}`),
      '',
      'Business Insights:',
      ...insights.businessInsights.map((t) => `- ${t}`),
      '',
      'Conclusion:',
      insights.conclusions,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard API may be blocked in restricted contexts
    }
  }

  return (
    <div className="space-y-6">
      <div className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-slate-900">AI-Powered Analytical Insights</h2>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl">
              Generate a plain-English summary, trend breakdown, pattern explanations, business takeaways, and conclusions grounded directly in the statistics extracted from <span className="font-medium text-slate-700">{sourceTitle}</span>.
            </p>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {insights && !isLoading && (
              <button
                type="button"
                onClick={handleCopy}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-lg hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                {copied ? 'Copied' : 'Copy Text'}
              </button>
            )}
            <button
              type="button"
              onClick={onGenerate}
              disabled={isLoading}
              className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-blue-700 rounded-lg hover:bg-blue-800 disabled:opacity-50 disabled:cursor-not-allowed transition-colors whitespace-nowrap"
            >
              {isLoading ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Analyzing...
                </>
              ) : insights ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5" />
                  Regenerate Insights
                </>
              ) : (
                'Generate AI Insights'
              )}
            </button>
          </div>
        </div>
      </div>

      {error && (
        <div className="bg-red-50 border border-red-200 rounded-lg p-4 flex items-start gap-3">
          <AlertCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
          <div>
            <div className="text-sm font-semibold text-red-900">Unable to generate insights</div>
            <p className="text-xs text-red-800 mt-1">{error}</p>
          </div>
        </div>
      )}

      {isLoading && (
        <div className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="h-4 bg-slate-100 rounded w-1/3 animate-pulse" />
          <div className="h-3 bg-slate-100 rounded w-full animate-pulse" />
          <div className="h-3 bg-slate-100 rounded w-5/6 animate-pulse" />
          <div className="h-3 bg-slate-100 rounded w-4/6 animate-pulse" />
        </div>
      )}

      {!insights && !isLoading && !error && (
        <div className="bg-white border border-slate-200 rounded-lg p-10 text-center">
          <h3 className="text-sm font-semibold text-slate-900">Ready to interpret your cleaned dataset</h3>
          <p className="text-xs text-slate-500 mt-1 max-w-md mx-auto">
            Click &ldquo;Generate AI Insights&rdquo; to send your computed descriptive statistics, distributions, correlations, and sample rows for structured narrative analysis.
          </p>
        </div>
      )}

      {insights && !isLoading && (
        <div className="space-y-5">
          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <h3 className="text-xs font-semibold text-slate-500 mb-2">Executive Summary</h3>
            <p className="text-sm text-slate-800 leading-relaxed max-w-4xl">{insights.executiveSummary}</p>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">01. Key Trends</h3>
              <ul className="space-y-2.5 text-xs text-slate-700 leading-relaxed list-disc pl-4">
                {insights.keyTrends.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">02. Pattern Explanations</h3>
              <ul className="space-y-2.5 text-xs text-slate-700 leading-relaxed list-disc pl-4">
                {insights.patternExplanations.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">03. Business Insights</h3>
              <ul className="space-y-2.5 text-xs text-slate-700 leading-relaxed list-disc pl-4">
                {insights.businessInsights.map((item, i) => (
                  <li key={i}>{item}</li>
                ))}
              </ul>
            </div>

            <div className="bg-white border border-slate-200 rounded-lg p-5">
              <h3 className="text-sm font-semibold text-slate-900 mb-3">04. Data Quality &amp; Next Steps</h3>
              <ul className="space-y-2.5 text-xs text-slate-700 leading-relaxed list-disc pl-4">
                {insights.dataQualityNotes.map((item, i) => (
                  <li key={`q-${i}`}>{item}</li>
                ))}
                {insights.recommendedActions.map((item, i) => (
                  <li key={`a-${i}`} className="text-slate-900">
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg p-6">
            <h3 className="text-xs font-semibold text-slate-500 mb-2">Conclusion</h3>
            <p className="text-sm text-slate-800 leading-relaxed max-w-4xl">{insights.conclusions}</p>
          </div>
        </div>
      )}
    </div>
  );
}
