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
  uniqueMoodCount: number;
}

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
} {
  const valence = getMoodValence(mood);
  if (valence >= 1) {
    return {
      hex: '#D4AF37',
      bg: 'bg-[#1C180E]',
      border: 'border-[#4A3D19]',
      text: 'text-[#E5C158]',
      dotColor: 'bg-[#D4AF37]',
    };
  }
  if (valence <= -1) {
    return {
      hex: '#FB7185',
      bg: 'bg-[#231215]',
      border: 'border-[#5A222B]',
      text: 'text-[#FDA4AF]',
      dotColor: 'bg-[#FB7185]',
    };
  }
  // Grounded / Reflective
  return {
    hex: '#38BDF8',
    bg: 'bg-[#0E1A24]',
    border: 'border-[#1E3A52]',
    text: 'text-[#7DD3FC]',
    dotColor: 'bg-[#38BDF8]',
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
      uniqueMoodCount: 0,
    };
  }

  const distribution = getMoodDistribution(interactions);
  const dominant = distribution[0];
  const valences = entriesWithMood.map((e) => getMoodValence(e.mood!));
  const avg = Number((valences.reduce((s, v) => s + v, 0) / valences.length).toFixed(2));

  // Determine trend: compare first half vs second half if at least 2 entries
  let trendDirection: 'rising' | 'steady' | 'declining' = 'steady';
  if (entriesWithMood.length >= 2) {
    const half = Math.floor(entriesWithMood.length / 2);
    const firstHalfValences = entriesWithMood.slice(0, half).map((e) => getMoodValence(e.mood!));
    const secondHalfValences = entriesWithMood.slice(half).map((e) => getMoodValence(e.mood!));

    const firstAvg = firstHalfValences.reduce((s, v) => s + v, 0) / firstHalfValences.length;
    const secondAvg = secondHalfValences.reduce((s, v) => s + v, 0) / secondHalfValences.length;

    if (secondAvg - firstAvg >= 0.3) {
      trendDirection = 'rising';
    } else if (firstAvg - secondAvg >= 0.3) {
      trendDirection = 'declining';
    }
  }

  return {
    totalWithMood: entriesWithMood.length,
    dominantMood: dominant?.mood || 'reflective',
    dominantMoodPercent: dominant?.percentage || 0,
    averageValence: avg,
    trendDirection,
    uniqueMoodCount: distribution.length,
  };
}
