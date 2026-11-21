import { formatINR } from './money';
import type { BusinessSettings } from './settings';
import type { Brief, BudgetCheckResult, MakerProfile, Paise } from './types';

/**
 * Optional AI budget check (IA flow 07: "AI check: budget realistic?").
 * Numbers come only from real data on the platform — submitted quotes and completed orders in
 * the same category, plus makers' stated job-work ranges when the designer supplies fabric.
 * It never invents a market price: below the minimum number of data points it says so.
 */
export interface PricePoint { category: string; landedPerPiecePaise: Paise; quantity: number; fabricIncluded: boolean; source: 'quote' | 'order' | 'maker_range' }

function percentile(sorted: number[], p: number) {
  if (!sorted.length) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  return Math.round(sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo));
}

export function budgetCheck(
  brief: Pick<Brief, 'category' | 'quantity' | 'targetPricePaise' | 'fabricSupply' | 'deadline' | 'spec'>,
  points: PricePoint[],
  makers: MakerProfile[],
  s: BusinessSettings,
): BudgetCheckResult {
  const fabricIncluded = brief.fabricSupply !== 'designer';
  const relevant = points.filter((p) => p.category.toLowerCase() === brief.category.toLowerCase() && p.fabricIncluded === fabricIncluded);
  if (!fabricIncluded) {
    for (const m of makers) {
      if (m.priceUnit !== 'pc') continue;
      if (![...m.crafts, ...m.services].some((c) => c.toLowerCase().includes(brief.category.toLowerCase()) || brief.category.toLowerCase().includes(c.toLowerCase()))) continue;
      relevant.push({ category: brief.category, landedPerPiecePaise: m.priceMinPaise, quantity: m.moq, fabricIncluded: false, source: 'maker_range' });
      relevant.push({ category: brief.category, landedPerPiecePaise: m.priceMaxPaise, quantity: m.moq, fabricIncluded: false, source: 'maker_range' });
    }
  }
  const n = relevant.length;
  if (!brief.targetPricePaise) {
    return { status: 'unavailable', dataPoints: n, note: 'Add a target price per piece to check it.', suggestions: [] };
  }
  if (n < s.budgetCheckMinDataPoints) {
    return {
      status: 'unavailable',
      dataPoints: n,
      note: `Not enough pricing data for ${brief.category.toLowerCase()} yet to estimate a range. Makers will quote against your target.`,
      suggestions: [],
    };
  }
  const sorted = relevant.map((p) => p.landedPerPiecePaise).sort((a, b) => a - b);
  // Whole rupees: a range shown to people should not pretend to paise precision.
  const low = Math.round(percentile(sorted, 0.25) / 100) * 100;
  const high = Math.round(percentile(sorted, 0.75) / 100) * 100;
  const target = brief.targetPricePaise;
  const suggestions: string[] = [];
  let status: BudgetCheckResult['status'];
  let note: string;
  if (target >= low) {
    status = target >= (low + high) / 2 ? 'realistic' : 'tight';
    note = status === 'realistic'
      ? `Your target sits inside what makers have quoted for similar work.`
      : `Your target is at the lower end. Expect some quotes above it.`;
  } else {
    status = 'unrealistic';
    note = `Similar ${brief.category.toLowerCase()} work on Threadline has landed between ${formatINR(low)} and ${formatINR(high)} a piece. ${formatINR(target)} is below that.`;
    if ((brief.spec.colours ?? 1) > 1) suggestions.push('Print one colour fewer');
    suggestions.push('Make fewer pieces, or raise the quantity so setup costs are shared');
    if (fabricIncluded) suggestions.push('Choose a different fabric, or supply your own');
    suggestions.push('Allow a longer deadline');
  }
  return { status, lowPaise: low, highPaise: high, dataPoints: n, note, suggestions };
}
