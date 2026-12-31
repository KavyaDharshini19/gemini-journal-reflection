import { JournalInteraction } from '../types';

export interface WeeklyMoodBucket {
  weekLabel: string;
  weekStart: number;
  averageValence: number;
  entryCount: number;
  dominantMood: string;
  moods: string[];
}

export interface MoodDistributionItem {
  mood: string;
  count: number;
  percentage: number;
  valence: number;
  color: string;
}

export interface MoodStats {
  totalWithMood: number;
  dominantMood: string;
  dominantMoodPercent: number;
  averageValence: number;
  trendDirection: 'rising' | 'steady' | 'declining';
  trendLabel: TrendLabel;
  trendSummary: string;
  trendWindow: string;
  uniqueMoodCount: number;
}

export type TrendLabel = 'Rising' | 'Recovering' | 'Steady' | 'Balanced' | 'Declining';

const POSITIVE_MOODS = new Set([
  'joyful', 'inspired', 'energized', 'grateful', 'triumphant', 'excited',
  'hopeful', 'content', 'peaceful', 'optimistic', 'empowered', 'motivated',
  'satisfied', 'proud', 'harmonious', 'confident', 'uplifted', 'loving'
]);

const GROUNDED_MOODS = new Set([
  'reflective', 'curious', 'calm', 'focused', 'determined', 'pensive',
  'thoughtful', 'neutral', 'contemplative', 'analytical', 'open',
  'balanced', 'patient', 'steady', 'observant'
]);

const CHALLENGING_MOODS = new Set([
  'stressed', 'anxious', 'overwhelmed', 'fatigued', 'frustrated',
  'discouraged', 'exhausted', 'uncertain', 'restless', 'melancholic',
  'lonely', 'confused', 'burnout', 'fearful', 'irritated'
]);

/**
 * Returns an emotional valence score between -2 and +2.
 */
export function getMoodValence(mood: string): number {
  if (!mood) return 0;
  const m = mood.toLowerCase().trim();
  if (m === 'joyful' || m === 'inspired' || m === 'grateful' || m === 'triumphant' || m === 'excited') return 2;
  if (POSITIVE_MOODS.has(m)) return 1;
  if (m === 'stressed' || m === 'anxious' || m === 'overwhelmed' || m === 'exhausted' || m === 'burnout') return -2;
  if (CHALLENGING_MOODS.has(m)) return -1;
  return 0; // Grounded / Reflective
}

/**
 * Returns standard hex color and styling classes based on mood tone.
 */
export function getMoodColor(mood: string): {
  hex: string;
  bg: string;
  border: string;
  text: string;
  dotColor: string;
  bgCss: string;
  borderCss: string;
  textCss: string;
} {
  // Tints are mixed from the mood's hue and the active theme (page / ink colors), so the same
  // chips read well on dark and light themes. --mood-text is set per theme in theme.css.
  const valence = getMoodValence(mood);
  if (valence >= 1) {
    return {
      hex: '#D4AF37',
      bg: 'bg-[color-mix(in_srgb,#D4AF37_9%,var(--c-0A0A0A))]',
      border: 'border-[color-mix(in_srgb,#D4AF37_31%,var(--c-0A0A0A))]',
      text: 'text-[color-mix(in_srgb,#D4AF37_var(--mood-text),var(--c-FFFFFF))]',
      dotColor: 'bg-[#D4AF37]',
      bgCss: 'color-mix(in srgb, #D4AF37 9%, var(--c-0A0A0A))',
      borderCss: 'color-mix(in srgb, #D4AF37 31%, var(--c-0A0A0A))',
      textCss: 'color-mix(in srgb, #D4AF37 var(--mood-text), var(--c-FFFFFF))',
    };
  }
  if (valence <= -1) {
    return {
      hex: '#FB7185',
      bg: 'bg-[color-mix(in_srgb,#FB7185_10%,var(--c-0A0A0A))]',
      border: 'border-[color-mix(in_srgb,#FB7185_31%,var(--c-0A0A0A))]',
      text: 'text-[color-mix(in_srgb,#FB7185_var(--mood-text),var(--c-FFFFFF))]',
      dotColor: 'bg-[#FB7185]',
      bgCss: 'color-mix(in srgb, #FB7185 10%, var(--c-0A0A0A))',
      borderCss: 'color-mix(in srgb, #FB7185 31%, var(--c-0A0A0A))',
      textCss: 'color-mix(in srgb, #FB7185 var(--mood-text), var(--c-FFFFFF))',
    };
  }
  // Grounded / Reflective
  return {
    hex: '#38BDF8',
    bg: 'bg-[color-mix(in_srgb,#38BDF8_10%,var(--c-0A0A0A))]',
    border: 'border-[color-mix(in_srgb,#38BDF8_30%,var(--c-0A0A0A))]',
    text: 'text-[color-mix(in_srgb,#38BDF8_var(--mood-text),var(--c-FFFFFF))]',
    dotColor: 'bg-[#38BDF8]',
    bgCss: 'color-mix(in srgb, #38BDF8 10%, var(--c-0A0A0A))',
    borderCss: 'color-mix(in srgb, #38BDF8 30%, var(--c-0A0A0A))',
    textCss: 'color-mix(in srgb, #38BDF8 var(--mood-text), var(--c-FFFFFF))',
  };
}

/**
 * Computes weekly mood aggregation at read time on the client
 * strictly from authorized user entries.
 */
export function aggregateMoodsByWeek(interactions: JournalInteraction[]): WeeklyMoodBucket[] {
  const entriesWithMood = interactions
    .filter((entry) => entry.mood && typeof entry.mood === 'string' && entry.createdAt)
    .sort((a, b) => a.createdAt - b.createdAt);

  if (entriesWithMood.length === 0) return [];

  // Group by Monday-based week start
  const weeksMap = new Map<number, { moods: string[]; entries: JournalInteraction[] }>();

  for (const entry of entriesWithMood) {
    const d = new Date(entry.createdAt);
    d.setHours(0, 0, 0, 0);
    const day = d.getDay(); // 0 is Sunday
    const diff = d.getDate() - day + (day === 0 ? -6 : 1); // Adjust to Monday
    const monday = new Date(d.setDate(diff)).getTime();

    if (!weeksMap.has(monday)) {
      weeksMap.set(monday, { moods: [], entries: [] });
    }
    const bucket = weeksMap.get(monday)!;
    bucket.moods.push(entry.mood!.toLowerCase().trim());
    bucket.entries.push(entry);
  }

  const buckets: WeeklyMoodBucket[] = [];
  const sortedWeekTimestamps = Array.from(weeksMap.keys()).sort((a, b) => a - b);

  for (const weekStart of sortedWeekTimestamps) {
    const { moods, entries } = weeksMap.get(weekStart)!;
    const weekDate = new Date(weekStart);
    const weekLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(weekDate);

    // Compute valence
    const valences = moods.map((m) => getMoodValence(m));
    const avgValence = Number((valences.reduce((sum, v) => sum + v, 0) / valences.length).toFixed(2));

    // Find dominant mood
    const freq: Record<string, number> = {};
    moods.forEach((m) => {
      freq[m] = (freq[m] || 0) + 1;
    });
    let topMood = moods[0];
    let topCount = 0;
    for (const [m, count] of Object.entries(freq)) {
      if (count > topCount) {
        topCount = count;
        topMood = m;
      }
    }

    buckets.push({
      weekLabel: `Wk of ${weekLabel}`,
      weekStart,
      averageValence: avgValence,
      entryCount: entries.length,
      dominantMood: topMood,
      moods,
    });
  }

  return buckets;
}

/**
 * Computes frequency distribution of unique moods across user entries.
 */
export function getMoodDistribution(interactions: JournalInteraction[]): MoodDistributionItem[] {
  const entriesWithMood = interactions.filter(
    (entry) => entry.mood && typeof entry.mood === 'string'
  );
  if (entriesWithMood.length === 0) return [];

  const counts: Record<string, number> = {};
  entriesWithMood.forEach((e) => {
    const m = e.mood!.toLowerCase().trim();
    counts[m] = (counts[m] || 0) + 1;
  });

  const total = entriesWithMood.length;
  const items: MoodDistributionItem[] = Object.entries(counts).map(([mood, count]) => {
    const valence = getMoodValence(mood);
    const color = getMoodColor(mood).hex;
    return {
      mood,
      count,
      percentage: Math.round((count / total) * 100),
      valence,
      color,
    };
  });

  return items.sort((a, b) => b.count - a.count);
}

/**
 * Calculates high-level executive statistics for the mood dashboard.
 */
export function getExecutiveMoodStats(interactions: JournalInteraction[]): MoodStats {
  const entriesWithMood = interactions
    .filter((e) => e.mood && typeof e.mood === 'string' && e.createdAt)
    .sort((a, b) => a.createdAt - b.createdAt);

  if (entriesWithMood.length === 0) {
    return {
      totalWithMood: 0,
      dominantMood: 'N/A',
      dominantMoodPercent: 0,
      averageValence: 0,
      trendDirection: 'steady',
      trendLabel: 'Steady',
      trendSummary: 'Summarize a few reflections to see your trajectory.',
      trendWindow: '',
      uniqueMoodCount: 0,
    };
  }

  const distribution = getMoodDistribution(interactions);
  const dominant = distribution[0];
  const valences = entriesWithMood.map((e) => getMoodValence(e.mood!));
  const avg = Number((valences.reduce((s, v) => s + v, 0) / valences.length).toFixed(2));

  const trend = computeTrend(entriesWithMood);

  return {
    totalWithMood: entriesWithMood.length,
    dominantMood: dominant?.mood || 'reflective',
    dominantMoodPercent: dominant?.percentage || 0,
    averageValence: avg,
    trendDirection: trend.direction,
    trendLabel: trend.label,
    trendSummary: trend.summary,
    trendWindow: trend.window,
    uniqueMoodCount: distribution.length,
  };
}


// ---------------------------------------------------------------------------
// Mood trajectory
// ---------------------------------------------------------------------------

const MOVE = 0.5;   // smallest change that counts as a real rise or drop
const SWING = 1.5;  // size of ups and downs that counts as "balanced", not flat

function dayKey(ts: number): string {
  const d = new Date(ts);
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

/** Strong emotions count more than mild ones when several are blended. */
function weightedMean(valences: number[]): number {
  let num = 0;
  let den = 0;
  for (const v of valences) {
    const w = 1 + Math.abs(v);
    num += v * w;
    den += w;
  }
  return den === 0 ? 0 : num / den;
}

/** Turns a series of scores into words such as "rose, dipped, then rose again". */
function describePath(points: number[]): string {
  const moves: ('up' | 'down')[] = [];
  let anchor = points[0];
  let dir: 'up' | 'down' | null = null;
  for (let i = 1; i < points.length; i++) {
    const delta = points[i] - anchor;
    if (Math.abs(delta) < MOVE) continue;
    const d = delta > 0 ? 'up' : 'down';
    if (d === dir) {
      anchor = points[i];
    } else {
      moves.push(d);
      dir = d;
      anchor = points[i];
    }
  }
  if (moves.length === 0) return 'Stayed level';
  return moves
    .map((m, i) => {
      const prev = moves[i - 1];
      if (m === 'up') return i === 0 ? 'Rose' : prev === 'up' ? 'rose' : 'rose again';
      return i === 0 ? 'Dipped' : 'dipped';
    })
    .join(', then ')
    .replace(/, then /g, ', then ');
}

function topWeightedMoods(entries: JournalInteraction[]): string[] {
  const score: Record<string, number> = {};
  for (const e of entries) {
    const m = e.mood!.toLowerCase().trim();
    score[m] = (score[m] || 0) + 1 + Math.abs(getMoodValence(m));
  }
  return Object.entries(score)
    .sort((a, b) => b[1] - a[1])
    .slice(0, 2)
    .map(([m]) => m);
}

interface TrendResult {
  direction: 'rising' | 'steady' | 'declining';
  label: TrendLabel;
  summary: string;
  window: string;
}

export function computeTrend(sorted: JournalInteraction[]): TrendResult {
  const fmt = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });

  // Group by local calendar day
  const days = new Map<string, JournalInteraction[]>();
  for (const e of sorted) {
    const k = dayKey(e.createdAt);
    if (!days.has(k)) days.set(k, []);
    days.get(k)!.push(e);
  }
  const dayGroups = Array.from(days.values());

  let points: number[];
  let used: JournalInteraction[];
  let window: string;

  if (dayGroups.length >= 2) {
    // Several days: one score per day over the last 3 active days
    const recent = dayGroups.slice(-3);
    points = recent.map((g) => weightedMean(g.map((e) => getMoodValence(e.mood!))));
    used = recent.flat();
    const first = fmt.format(new Date(recent[0][0].createdAt));
    const last = fmt.format(new Date(recent[recent.length - 1][0].createdAt));
    window = recent.length === 1 ? first : `Last ${recent.length} days (${first} – ${last})`;
  } else {
    // One day: follow the entries in the order they were written
    used = dayGroups[0].slice(-6);
    points = used.map((e) => getMoodValence(e.mood!));
    window = `Today's entries (${fmt.format(new Date(used[0].createdAt))})`;
  }

  if (points.length < 2) {
    return {
      direction: 'steady',
      label: 'Steady',
      summary: 'Add another summarized reflection to see a trend.',
      window,
    };
  }

  const first = points[0];
  const last = points[points.length - 1];
  const net = last - first;
  const lo = Math.min(...points);
  const hi = Math.max(...points);
  const range = hi - lo;
  const mean = weightedMean(points);
  const path = describePath(points);
  const strongest = topWeightedMoods(used);
  const drivers = strongest.length ? ` Strongest moods: ${strongest.join(', ')}.` : '';

  let label: TrendLabel;
  let note: string;

  if (net >= MOVE) {
    if (lo <= first - MOVE) {
      label = 'Recovering';
      note = 'Dipped along the way but ended higher than it started.';
    } else {
      label = 'Rising';
      note = hi - last >= MOVE ? 'Up overall, though easing from the peak.' : 'Moving toward more constructive states.';
    }
  } else if (net <= -MOVE) {
    label = 'Declining';
    note = last >= lo + MOVE
      ? 'Lower than the start, but already improving from the low point.'
      : 'Recent reflections carry more stress or heaviness.';
  } else if (range >= SWING) {
    label = 'Balanced';
    note = 'Highs and lows cancelled out, ending close to where it began.';
    if (mean >= 0.5) note += ' Leaning positive.';
    else if (mean <= -0.5) note += ' Leaning heavy.';
  } else {
    label = 'Steady';
    note = 'Consistent emotional tone.';
  }

  const direction =
    label === 'Rising' || label === 'Recovering' ? 'rising' : label === 'Declining' ? 'declining' : 'steady';

  return { direction, label, summary: `${path}. ${note}${drivers}`, window };
}
