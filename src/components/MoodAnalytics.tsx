import React, { useState, useMemo } from 'react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  BarChart,
  Bar,
  Cell,
} from 'recharts';
import {
  TrendingUp,
  Activity,
  Sparkles,
  Calendar,
  Filter,
  ArrowRight,
  BookOpen,
  Plus,
  Smile,
  ShieldCheck,
  Tag,
  Clock,
  ChevronRight,
  CheckCircle2,
} from 'lucide-react';
import { JournalInteraction } from '../types';
import {
  aggregateMoodsByWeek,
  getMoodDistribution,
  getExecutiveMoodStats,
  getMoodColor,
  getMoodValence,
} from '../utils/moodAnalytics';
import { formatDateOnly, formatTimeOnly, getSnippet } from '../utils/helpers';

interface MoodAnalyticsProps {
  interactions: JournalInteraction[];
  onSelectEntry: (entry: JournalInteraction) => void;
  onNewEntry: (mode?: 'reflect' | 'summarize' | 'brainstorm') => void;
}

export const MoodAnalytics: React.FC<MoodAnalyticsProps> = ({
  interactions,
  onSelectEntry,
  onNewEntry,
}) => {
  const [selectedMoodFilter, setSelectedMoodFilter] = useState<string | null>(null);
  const [chartViewMode, setChartViewMode] = useState<'timeline' | 'weekly' | 'distribution'>('timeline');

  // Filter entries strictly owned by this user that contain a mood signal
  const entriesWithMood = useMemo(() => {
    return interactions
      .filter((e) => e.mood && typeof e.mood === 'string')
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [interactions]);

  const stats = useMemo(() => getExecutiveMoodStats(interactions), [interactions]);
  const distribution = useMemo(() => getMoodDistribution(interactions), [interactions]);
  const weeklyBuckets = useMemo(() => aggregateMoodsByWeek(interactions), [interactions]);

  // Timeline chart data sorted chronologically
  const timelineData = useMemo(() => {
    return [...entriesWithMood]
      .sort((a, b) => a.createdAt - b.createdAt)
      .map((entry, idx) => {
        const mood = (entry.mood || 'reflective').toLowerCase().trim();
        const valence = getMoodValence(mood);
        const dateObj = new Date(entry.createdAt);
        const dateStr = new Intl.DateTimeFormat('en-US', {
          month: 'short',
          day: 'numeric',
        }).format(dateObj);

        return {
          index: idx + 1,
          id: entry.id,
          title: entry.title || 'Untitled Reflection',
          date: dateStr,
          timestamp: entry.createdAt,
          mood,
          valence,
          summary: entry.summary || (entry.messages.find((m) => m.role === 'model')?.content || ''),
          entry,
        };
      });
  }, [entriesWithMood]);

  // Filtered entries for the list below
  const displayedEntries = useMemo(() => {
    if (!selectedMoodFilter) return entriesWithMood;
    return entriesWithMood.filter(
      (e) => (e.mood || '').toLowerCase().trim() === selectedMoodFilter.toLowerCase().trim()
    );
  }, [entriesWithMood, selectedMoodFilter]);

  // Unsummarized entries for the guided empty or prompt state
  const unsummarizedEntries = useMemo(() => {
    return interactions.filter((e) => !e.mood && e.messages && e.messages.length > 0);
  }, [interactions]);

  const renderValenceLabel = (valence: number) => {
    if (valence >= 1.5) return 'Uplifting';
    if (valence > 0) return 'Constructive';
    if (valence === 0) return 'Grounded';
    if (valence >= -1) return 'Vulnerable';
    return 'Challenging';
  };

  return (
    <main
      id="mood-analytics-dashboard"
      className="flex-1 flex flex-col h-full bg-[#050505] text-[#E0E0E0] overflow-y-auto font-serif selection:bg-[#D4AF37] selection:text-black"
    >
      {/* Header Bar */}
      <header className="border-b border-[#222222] bg-[#080808]/90 backdrop-blur-xs px-6 sm:px-10 py-5 shrink-0 flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-sm bg-[#16140E] border border-[#352D17] flex items-center justify-center text-[#D4AF37]">
              <TrendingUp className="w-4 h-4" />
            </div>
            <h1 className="text-xl sm:text-2xl font-light tracking-wide text-[#F0F0F0]">
              Mood-Trend Analytics
            </h1>
          </div>
          <p className="text-xs font-sans text-[#777777] mt-1 tracking-wide">
            Server-derived emotional tone inferred from executive reflection summaries
          </p>
        </div>

        <div className="flex items-center gap-3 font-sans">
          <button
            id="analytics-new-reflection-btn"
            onClick={() => onNewEntry('reflect')}
            className="flex items-center gap-2 px-4 py-2 rounded-sm bg-[#D4AF37] hover:bg-[#E5C158] text-black font-sans font-bold text-xs uppercase tracking-widest transition-all cursor-pointer shadow-xs active:scale-98"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>New Reflection</span>
          </button>
        </div>
      </header>

      {/* Main Container */}
      <div className="p-6 sm:p-10 max-w-7xl w-full mx-auto space-y-8">
        {/* Executive KPI Stat Cards */}
        <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 font-sans">
          {/* Card 1: Dominant Mood */}
          <div className="p-5 rounded-sm bg-[#0B0B0B] border border-[#222222] flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#888888] text-xs">
              <span className="uppercase tracking-wider">Dominant Mood</span>
              <Activity className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div className="my-3">
              <div className="flex items-center gap-2">
                <span className="text-2xl sm:text-3xl font-serif font-light text-[#FFFFFF] capitalize">
                  {stats.dominantMood}
                </span>
                {stats.dominantMood !== 'N/A' && (
                  <span
                    className={`px-2 py-0.5 text-[10px] font-mono rounded-xs uppercase tracking-wider ${
                      getMoodColor(stats.dominantMood).bg
                    } ${getMoodColor(stats.dominantMood).border} ${getMoodColor(stats.dominantMood).text} border`}
                  >
                    {stats.dominantMoodPercent}% of entries
                  </span>
                )}
              </div>
            </div>
            <span className="text-[11px] text-[#666666]">
              {stats.totalWithMood > 0
                ? `${renderValenceLabel(getMoodValence(stats.dominantMood))} primary tone`
                : 'Awaiting first summarized session'}
            </span>
          </div>

          {/* Card 2: Average Valence */}
          <div className="p-5 rounded-sm bg-[#0B0B0B] border border-[#222222] flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#888888] text-xs">
              <span className="uppercase tracking-wider">Emotional Valence</span>
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div className="my-3">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-serif font-light text-[#FFFFFF]">
                  {stats.totalWithMood > 0
                    ? `${stats.averageValence > 0 ? '+' : ''}${stats.averageValence}`
                    : '—'}
                </span>
                {stats.totalWithMood > 0 && (
                  <span className="text-xs text-[#AAAAAA] font-mono">
                    / scale -2 to +2
                  </span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 text-[11px] text-[#666666]">
              <span
                className={`w-2 h-2 rounded-full ${
                  stats.averageValence >= 0.5
                    ? 'bg-[#D4AF37]'
                    : stats.averageValence <= -0.5
                    ? 'bg-[#FB7185]'
                    : 'bg-[#38BDF8]'
                }`}
              />
              <span>{renderValenceLabel(stats.averageValence)} overall baseline</span>
            </div>
          </div>

          {/* Card 3: Trajectory */}
          <div className="p-5 rounded-sm bg-[#0B0B0B] border border-[#222222] flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#888888] text-xs">
              <span className="uppercase tracking-wider">Mood Trajectory</span>
              <TrendingUp className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div className="my-3">
              <span className="text-2xl sm:text-3xl font-serif font-light text-[#FFFFFF] capitalize">
                {stats.trendDirection}
              </span>
            </div>
            <span className="text-[11px] text-[#666666]">
              {stats.trendDirection === 'rising'
                ? 'Emotional tone shifting toward constructive states'
                : stats.trendDirection === 'declining'
                ? 'Recent sessions reflect elevated stress/challenges'
                : 'Balanced, stable emotional continuity'}
            </span>
          </div>

          {/* Card 4: Total Summarized Signals */}
          <div className="p-5 rounded-sm bg-[#0B0B0B] border border-[#222222] flex flex-col justify-between">
            <div className="flex items-center justify-between text-[#888888] text-xs">
              <span className="uppercase tracking-wider">Summaries With Mood</span>
              <Smile className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div className="my-3">
              <div className="flex items-baseline gap-2">
                <span className="text-2xl sm:text-3xl font-serif font-light text-[#FFFFFF]">
                  {stats.totalWithMood}
                </span>
                <span className="text-xs text-[#777777] font-mono">
                  of {interactions.length} entries
                </span>
              </div>
            </div>
            <span className="text-[11px] text-[#666666]">
              {stats.uniqueMoodCount} distinct emotional patterns identified
            </span>
          </div>
        </section>

        {/* Interactive Chart Section */}
        <section className="p-6 rounded-sm bg-[#0B0B0B] border border-[#222222] space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#1A1A1A] pb-4">
            <div>
              <h2 className="text-lg font-serif font-light text-[#EEEEEE]">
                {chartViewMode === 'timeline'
                  ? 'Mood Over Time (Chronological Timeline)'
                  : chartViewMode === 'weekly'
                  ? 'Weekly Aggregated Trend (Mood-by-Week)'
                  : 'Mood Frequency Breakdown'}
              </h2>
              <p className="text-xs font-sans text-[#666666] mt-0.5">
                {chartViewMode === 'timeline'
                  ? 'Click any point on the trajectory to open that reflection'
                  : chartViewMode === 'weekly'
                  ? 'Client-side weekly average emotional valence and dominant mood'
                  : 'Distribution of emotional signals across all journal reflections'}
              </p>
            </div>

            {/* View Mode Switcher */}
            <div className="flex items-center p-1 rounded-sm bg-[#121212] border border-[#262626] font-sans text-xs">
              <button
                id="chart-mode-timeline-btn"
                onClick={() => setChartViewMode('timeline')}
                className={`px-3 py-1.5 rounded-xs transition-all cursor-pointer ${
                  chartViewMode === 'timeline'
                    ? 'bg-[#242424] text-[#D4AF37] font-medium shadow-xs'
                    : 'text-[#888888] hover:text-[#CCCCCC]'
                }`}
              >
                Chronological
              </button>
              <button
                id="chart-mode-weekly-btn"
                onClick={() => setChartViewMode('weekly')}
                className={`px-3 py-1.5 rounded-xs transition-all cursor-pointer ${
                  chartViewMode === 'weekly'
                    ? 'bg-[#242424] text-[#D4AF37] font-medium shadow-xs'
                    : 'text-[#888888] hover:text-[#CCCCCC]'
                }`}
              >
                Weekly Trend
              </button>
              <button
                id="chart-mode-distribution-btn"
                onClick={() => setChartViewMode('distribution')}
                className={`px-3 py-1.5 rounded-xs transition-all cursor-pointer ${
                  chartViewMode === 'distribution'
                    ? 'bg-[#242424] text-[#D4AF37] font-medium shadow-xs'
                    : 'text-[#888888] hover:text-[#CCCCCC]'
                }`}
              >
                Distribution
              </button>
            </div>
          </div>

          {/* Chart Canvas */}
          {entriesWithMood.length === 0 ? (
            <div className="py-16 text-center space-y-4">
              <div className="w-12 h-12 rounded-full bg-[#16140E] border border-[#352D17] mx-auto flex items-center justify-center text-[#D4AF37]">
                <Activity className="w-6 h-6" />
              </div>
              <div className="max-w-md mx-auto space-y-2">
                <h3 className="text-base font-serif text-[#CCCCCC]">
                  No Mood Signals Derived Yet
                </h3>
                <p className="text-xs font-sans text-[#777777] leading-relaxed">
                  When you summarize any journal session, Gemini analyzes the reflection and automatically infers a single mood word (e.g. <em>hopeful</em>, <em>stressed</em>, <em>curious</em>) which is stored directly on that entry.
                </p>
              </div>
              {unsummarizedEntries.length > 0 && (
                <div className="pt-2">
                  <p className="text-xs font-mono text-[#D4AF37] uppercase tracking-wider mb-3">
                    {unsummarizedEntries.length} reflection(s) ready to be summarized
                  </p>
                  <button
                    onClick={() => onSelectEntry(unsummarizedEntries[0])}
                    className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-[#1A1A1A] border border-[#333333] hover:border-[#D4AF37] text-xs font-sans text-[#E0E0E0] transition-colors cursor-pointer"
                  >
                    <span>Open &quot;{unsummarizedEntries[0].title}&quot; to Summarize</span>
                    <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37]" />
                  </button>
                </div>
              )}
            </div>
          ) : (
            <div className="w-full h-72 sm:h-80 font-sans">
              <ResponsiveContainer width="100%" height="100%">
                {chartViewMode === 'timeline' ? (
                  <AreaChart data={timelineData} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                    <defs>
                      <linearGradient id="moodGradient" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#D4AF37" stopOpacity={0.4} />
                        <stop offset="95%" stopColor="#D4AF37" stopOpacity={0.0} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid stroke="#1F1F1F" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="date"
                      stroke="#555555"
                      tick={{ fill: '#888888', fontSize: 11 }}
                      tickLine={{ stroke: '#333333' }}
                    />
                    <YAxis
                      domain={[-2, 2]}
                      ticks={[-2, -1, 0, 1, 2]}
                      stroke="#555555"
                      tick={{ fill: '#888888', fontSize: 10 }}
                      tickFormatter={(val) => {
                        if (val === 2) return '+2 Uplifting';
                        if (val === 1) return '+1 Hopeful';
                        if (val === 0) return ' 0 Grounded';
                        if (val === -1) return '-1 Vulnerable';
                        return '-2 Challenging';
                      }}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const item = payload[0].payload;
                          const moodColor = getMoodColor(item.mood);
                          return (
                            <div className="p-3 bg-[#111111] border border-[#333333] shadow-lg rounded-sm max-w-xs space-y-1.5 font-sans">
                              <div className="flex items-center justify-between gap-2 border-b border-[#222222] pb-1.5">
                                <span className="text-[10px] font-mono text-[#888888]">{item.date}</span>
                                <span
                                  className={`px-1.5 py-0.2 rounded-xs text-[10px] font-mono uppercase tracking-wider ${moodColor.bg} ${moodColor.border} ${moodColor.text} border`}
                                >
                                  {item.mood}
                                </span>
                              </div>
                              <p className="text-xs font-serif font-medium text-[#F0F0F0] line-clamp-1">
                                {item.title}
                              </p>
                              {item.summary && (
                                <p className="text-[11px] text-[#777777] line-clamp-2 italic font-serif">
                                  &quot;{getSnippet(item.summary, 90)}&quot;
                                </p>
                              )}
                              <p className="text-[10px] text-[#D4AF37] pt-1 flex items-center gap-1">
                                <span>Click dot to view reflection</span>
                                <ArrowRight className="w-2.5 h-2.5" />
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="valence"
                      stroke="#D4AF37"
                      strokeWidth={2.5}
                      fillOpacity={1}
                      fill="url(#moodGradient)"
                      activeDot={{
                        r: 6,
                        fill: '#D4AF37',
                        stroke: '#FFFFFF',
                        strokeWidth: 2,
                        onClick: (_e, payload: any) => {
                          if (payload?.payload?.entry) {
                            onSelectEntry(payload.payload.entry);
                          }
                        },
                      }}
                    />
                  </AreaChart>
                ) : chartViewMode === 'weekly' ? (
                  <BarChart data={weeklyBuckets} margin={{ top: 10, right: 20, left: -20, bottom: 0 }}>
                    <CartesianGrid stroke="#1F1F1F" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="weekLabel"
                      stroke="#555555"
                      tick={{ fill: '#888888', fontSize: 11 }}
                      tickLine={{ stroke: '#333333' }}
                    />
                    <YAxis
                      domain={[-2, 2]}
                      ticks={[-2, -1, 0, 1, 2]}
                      stroke="#555555"
                      tick={{ fill: '#888888', fontSize: 10 }}
                      tickFormatter={(val) => `${val > 0 ? '+' : ''}${val}`}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const item = payload[0].payload;
                          return (
                            <div className="p-3 bg-[#111111] border border-[#333333] shadow-lg rounded-sm space-y-1 font-sans">
                              <p className="text-xs font-mono text-[#D4AF37] font-semibold">{item.weekLabel}</p>
                              <p className="text-xs text-[#E0E0E0]">
                                Dominant Tone:{' '}
                                <strong className="capitalize text-white">{item.dominantMood}</strong>
                              </p>
                              <p className="text-[11px] text-[#888888]">
                                Average Valence:{' '}
                                <span className="font-mono text-white">
                                  {item.averageValence > 0 ? '+' : ''}
                                  {item.averageValence}
                                </span>
                              </p>
                              <p className="text-[10px] text-[#666666]">
                                {item.entryCount} reflection(s) summarized
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="averageValence" radius={[2, 2, 0, 0]}>
                      {weeklyBuckets.map((bucket, index) => {
                        const color = getMoodColor(bucket.dominantMood).hex;
                        return <Cell key={`weekly-cell-${index}`} fill={color} />;
                      })}
                    </Bar>
                  </BarChart>
                ) : (
                  <BarChart data={distribution} margin={{ top: 10, right: 20, left: 10, bottom: 0 }}>
                    <CartesianGrid stroke="#1F1F1F" strokeDasharray="3 3" vertical={false} />
                    <XAxis
                      dataKey="mood"
                      stroke="#555555"
                      tick={{ fill: '#AAAAAA', fontSize: 11 }}
                      tickLine={{ stroke: '#333333' }}
                    />
                    <YAxis
                      stroke="#555555"
                      tick={{ fill: '#888888', fontSize: 10 }}
                      allowDecimals={false}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (active && payload && payload.length) {
                          const item = payload[0].payload;
                          return (
                            <div className="p-2.5 bg-[#111111] border border-[#333333] shadow-lg rounded-sm space-y-0.5 font-sans">
                              <p className="text-xs font-medium capitalize text-[#D4AF37]">
                                {item.mood}
                              </p>
                              <p className="text-[11px] text-[#E0E0E0]">
                                {item.count} reflection{item.count > 1 ? 's' : ''} ({item.percentage}%)
                              </p>
                            </div>
                          );
                        }
                        return null;
                      }}
                    />
                    <Bar dataKey="count" radius={[2, 2, 0, 0]}>
                      {distribution.map((item, index) => (
                        <Cell key={`dist-cell-${index}`} fill={item.color} />
                      ))}
                    </Bar>
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          )}

          {/* Quick Legend */}
          {entriesWithMood.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-[#191919] text-xs font-sans text-[#777777]">
              <div className="flex items-center gap-4">
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#D4AF37]" />
                  <span>Uplifting / Positive (e.g. Hopeful, Grateful)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#38BDF8]" />
                  <span>Grounded / Reflective (e.g. Calm, Curious)</span>
                </span>
                <span className="flex items-center gap-1.5">
                  <span className="w-2.5 h-2.5 rounded-full bg-[#FB7185]" />
                  <span>Challenging / Stress (e.g. Stressed, Anxious)</span>
                </span>
              </div>
              <span className="text-[10px] font-mono text-[#555555]">
                Valence mapped -2 to +2
              </span>
            </div>
          )}
        </section>

        {/* Filter by Mood Pills */}
        {distribution.length > 0 && (
          <section className="space-y-3 font-sans">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 text-xs text-[#999999]">
                <Filter className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span className="uppercase tracking-wider">Filter Reflections by Mood</span>
              </div>
              {selectedMoodFilter && (
                <button
                  onClick={() => setSelectedMoodFilter(null)}
                  className="text-xs text-[#D4AF37] hover:underline cursor-pointer"
                >
                  Clear Filter (Show All)
                </button>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              <button
                onClick={() => setSelectedMoodFilter(null)}
                className={`px-3 py-1.5 rounded-xs text-xs font-medium transition-all cursor-pointer ${
                  selectedMoodFilter === null
                    ? 'bg-[#D4AF37] text-black font-bold'
                    : 'bg-[#121212] border border-[#262626] text-[#888888] hover:text-[#CCCCCC]'
                }`}
              >
                All Moods ({entriesWithMood.length})
              </button>

              {distribution.map((item) => {
                const isSelected = selectedMoodFilter === item.mood;
                const moodStyle = getMoodColor(item.mood);
                return (
                  <button
                    key={item.mood}
                    onClick={() => setSelectedMoodFilter(isSelected ? null : item.mood)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xs text-xs capitalize transition-all cursor-pointer border ${
                      isSelected
                        ? `${moodStyle.bg} ${moodStyle.border} ${moodStyle.text} font-bold ring-1 ring-[#D4AF37]`
                        : 'bg-[#111111] border-[#242424] text-[#888888] hover:border-[#3D3D3D] hover:text-[#D4AF37]'
                    }`}
                  >
                    <span className={`w-1.5 h-1.5 rounded-full ${moodStyle.dotColor}`} />
                    <span>{item.mood}</span>
                    <span className="font-mono text-[10px] opacity-70">({item.count})</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        {/* Reflected Entries Stream */}
        <section className="space-y-4">
          <div className="flex items-center justify-between border-b border-[#1F1F1F] pb-3">
            <h3 className="text-base font-serif font-light text-[#EEEEEE]">
              {selectedMoodFilter ? (
                <span>
                  Reflections Tagged with <strong className="capitalize text-[#D4AF37]">&quot;{selectedMoodFilter}&quot;</strong> ({displayedEntries.length})
                </span>
              ) : (
                <span>Reflections with Mood Signals ({displayedEntries.length})</span>
              )}
            </h3>
            <span className="text-xs font-mono text-[#666666]">
              Isolated strictly to your authenticated session
            </span>
          </div>

          {displayedEntries.length === 0 ? (
            <div className="p-8 text-center rounded-sm bg-[#0A0A0A] border border-[#1F1F1F] space-y-2">
              <p className="text-xs font-sans text-[#777777]">
                No reflections found for this mood filter.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-sans">
              {displayedEntries.map((entry) => {
                const mood = entry.mood || 'reflective';
                const moodStyle = getMoodColor(mood);
                return (
                  <div
                    key={entry.id}
                    onClick={() => onSelectEntry(entry)}
                    className="p-5 rounded-sm bg-[#0B0B0B] border border-[#202020] hover:border-[#D4AF37] hover:bg-[#0E0E0E] transition-all cursor-pointer group flex flex-col justify-between space-y-3"
                  >
                    <div className="space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-mono text-[#666666]">
                          {formatDateOnly(entry.createdAt)} • {formatTimeOnly(entry.createdAt)}
                        </span>
                        <span
                          className={`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs text-[10px] font-mono uppercase tracking-wider border ${moodStyle.bg} ${moodStyle.border} ${moodStyle.text}`}
                        >
                          <span className={`w-1.5 h-1.5 rounded-full ${moodStyle.dotColor}`} />
                          <span>{mood}</span>
                        </span>
                      </div>

                      <h4 className="text-base font-serif font-normal text-[#F0F0F0] group-hover:text-[#D4AF37] transition-colors line-clamp-1">
                        {entry.title}
                      </h4>

                      {/* Summary snippet */}
                      {entry.summary ? (
                        <p className="text-xs text-[#888888] font-serif line-clamp-3 leading-relaxed">
                          {getSnippet(entry.summary, 140)}
                        </p>
                      ) : (
                        <p className="text-xs text-[#666666] font-serif italic line-clamp-2">
                          {entry.messages[0] ? getSnippet(entry.messages[0].content, 120) : 'Reflective notes'}
                        </p>
                      )}
                    </div>

                    {/* Bottom Metadata & Open Button */}
                    <div className="pt-3 border-t border-[#1A1A1A] flex items-center justify-between text-xs">
                      <div className="flex items-center gap-2">
                        {Array.isArray(entry.tags) && entry.tags.length > 0 ? (
                          <span className="text-[10px] font-mono text-[#777777]">
                            #{entry.tags[0]} {entry.tags.length > 1 ? `+${entry.tags.length - 1}` : ''}
                          </span>
                        ) : (
                          <span className="text-[10px] font-mono text-[#555555]">
                            {entry.messages.length} message{entry.messages.length > 1 ? 's' : ''}
                          </span>
                        )}
                      </div>

                      <span className="text-xs font-medium text-[#D4AF37] group-hover:translate-x-0.5 transition-transform flex items-center gap-1">
                        <span>Open Reflection</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Security & Data Hygiene Note */}
        <footer className="pt-6 border-t border-[#1C1C1C] flex items-center justify-between text-[11px] font-mono text-[#555555]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
            <span>Strict User Data Isolation • Owner-Bound Path Validation Active</span>
          </div>
          <span>Client-Side Trend Aggregation • Zero Cross-Account Exposure</span>
        </footer>
      </div>
    </main>
  );
};
