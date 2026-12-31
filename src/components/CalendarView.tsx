import React, { useState, useMemo } from 'react';
import { JournalInteraction } from '../types';
import {
  isSameDay,
  formatDateOnly,
  formatTimeOnly,
  formatMonthYear,
  getSnippet,
} from '../utils/helpers';
import {
  Calendar as CalendarIcon,
  ChevronLeft,
  ChevronRight,
  Sparkles,
  FileText,
  Lightbulb,
  Plus,
  BookOpen,
  CalendarX,
  Clock,
  ArrowRight,
  Lock,
  ArrowLeft,
} from 'lucide-react';

interface CalendarViewProps {
  interactions: JournalInteraction[];
  onSelectEntry: (entry: JournalInteraction) => void;
}

export const CalendarView: React.FC<CalendarViewProps> = ({
  interactions,
  onSelectEntry,
}) => {
  const [currentMonthDate, setCurrentMonthDate] = useState<Date>(() => new Date());
  const [selectedDate, setSelectedDate] = useState<Date>(() => new Date());
  // Phones: show the calendar first; tapping a date opens that day's list (with a back button)
  const [mobileStep, setMobileStep] = useState<'grid' | 'day'>('grid');

  const year = currentMonthDate.getFullYear();
  const month = currentMonthDate.getMonth();

  // Navigation handlers
  const handlePrevMonth = () => {
    setCurrentMonthDate(new Date(year, month - 1, 1));
  };

  const handleNextMonth = () => {
    setCurrentMonthDate(new Date(year, month + 1, 1));
  };

  const handleGoToToday = () => {
    const today = new Date();
    setCurrentMonthDate(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedDate(today);
    setMobileStep('grid');
  };

  // Pre-index interactions by day string (YYYY-MM-DD) based strictly on existing createdAt timestamp
  const entriesByDateKey = useMemo(() => {
    const map = new Map<string, JournalInteraction[]>();
    interactions.forEach((entry) => {
      if (!entry.createdAt) return;
      const d = new Date(entry.createdAt);
      const key = `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
      const existing = map.get(key) || [];
      existing.push(entry);
      map.set(key, existing);
    });
    return map;
  }, [interactions]);

  // Generate days matrix for current month
  const calendarDays = useMemo(() => {
    const firstDayIndex = new Date(year, month, 1).getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();
    const daysInPrevMonth = new Date(year, month, 0).getDate();

    const days: Array<{
      date: Date;
      isCurrentMonth: boolean;
      dateKey: string;
      entryCount: number;
    }> = [];

    // Leading days from previous month
    for (let i = firstDayIndex - 1; i >= 0; i--) {
      const prevDate = new Date(year, month - 1, daysInPrevMonth - i);
      const key = `${prevDate.getFullYear()}-${prevDate.getMonth()}-${prevDate.getDate()}`;
      days.push({
        date: prevDate,
        isCurrentMonth: false,
        dateKey: key,
        entryCount: (entriesByDateKey.get(key) || []).length,
      });
    }

    // Days in current month
    for (let day = 1; day <= daysInMonth; day++) {
      const date = new Date(year, month, day);
      const key = `${year}-${month}-${day}`;
      days.push({
        date,
        isCurrentMonth: true,
        dateKey: key,
        entryCount: (entriesByDateKey.get(key) || []).length,
      });
    }

    // Trailing days to complete the 35 or 42 grid slots
    const totalSlots = Math.ceil(days.length / 7) * 7;
    const remainingSlots = totalSlots - days.length;
    for (let i = 1; i <= remainingSlots; i++) {
      const nextDate = new Date(year, month + 1, i);
      const key = `${nextDate.getFullYear()}-${nextDate.getMonth()}-${nextDate.getDate()}`;
      days.push({
        date: nextDate,
        isCurrentMonth: false,
        dateKey: key,
        entryCount: (entriesByDateKey.get(key) || []).length,
      });
    }

    return days;
  }, [year, month, entriesByDateKey]);

  // Entries for the currently selected day
  const selectedDayEntries = useMemo(() => {
    return interactions
      .filter((entry) => isSameDay(entry.createdAt, selectedDate))
      .sort((a, b) => b.createdAt - a.createdAt);
  }, [interactions, selectedDate]);

  const getModeIcon = (mode: string) => {
    switch (mode) {
      case 'summarize':
        return <FileText className="w-3.5 h-3.5 text-[color:var(--icon-blue)]" />;
      case 'brainstorm':
        return <Lightbulb className="w-3.5 h-3.5 text-[color:var(--icon-amber)]" />;
      default:
        return <Sparkles className="w-3.5 h-3.5 text-[color:var(--c-D4AF37)]" />;
    }
  };

  const today = new Date();

  return (
    <div className="flex-1 flex flex-col h-full bg-[color:var(--c-080808)] text-[color:var(--c-E0E0E0)] overflow-hidden font-serif">
      {/* Top Bar / Header */}
      <header className="min-h-14 sm:h-16 px-3 sm:px-6 py-2 sm:py-0 border-b border-[color:var(--c-222222)] bg-[color:var(--c-0E0E0E)] flex flex-wrap items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-3">
          <div className="w-8 h-8 rounded-sm bg-[color:var(--c-161616)] border border-[color:var(--c-2B2B2B)] flex items-center justify-center text-[color:var(--c-D4AF37)]">
            <CalendarIcon className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-base font-normal tracking-wide text-[color:var(--c-EAEAEA)] flex items-center gap-2">
              Calendar Archive
              <span className="hidden sm:inline text-[10px] font-sans font-semibold uppercase tracking-widest text-[color:var(--c-D4AF37)] px-2 py-0.5 rounded-xs bg-[color:var(--c-1A1812)] border border-[color:var(--c-3D3318)]">
                Chronological
              </span>
            </h1>
            <p className="hidden sm:block text-[11px] font-sans text-[color:var(--c-777777)]">
              Browse your private reflections organized by their original creation timestamp
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 font-sans">
          <button
            id="calendar-today-btn"
            onClick={handleGoToToday}
            className="px-3 py-1.5 rounded-sm border border-[color:var(--c-2A2A2A)] bg-[color:var(--c-141414)] hover:border-[color:var(--c-D4AF37)] hover:text-[color:var(--c-D4AF37)] text-xs text-[color:var(--c-CCCCCC)] transition-colors cursor-pointer"
          >
            Today
          </button>
          <div className="flex items-center rounded-sm border border-[color:var(--c-2A2A2A)] bg-[color:var(--c-141414)]">
            <button
              id="calendar-prev-month-btn"
              onClick={handlePrevMonth}
              className="p-2 hover:bg-[color:var(--c-202020)] text-[color:var(--c-888888)] hover:text-[color:var(--c-FFFFFF)] rounded-l-sm transition-colors cursor-pointer"
              title="Previous Month"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-2 sm:px-3 text-xs font-medium text-[color:var(--c-E0E0E0)] min-w-[110px] sm:min-w-[130px] text-center">
              {formatMonthYear(currentMonthDate)}
            </span>
            <button
              id="calendar-next-month-btn"
              onClick={handleNextMonth}
              className="p-2 hover:bg-[color:var(--c-202020)] text-[color:var(--c-888888)] hover:text-[color:var(--c-FFFFFF)] rounded-r-sm transition-colors cursor-pointer"
              title="Next Month"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </header>

      {/* Main Content: Split Grid & Day Detail */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-hidden">
        {/* Left: Monthly Calendar Grid */}
        <div className={`flex-1 p-3 sm:p-6 overflow-y-auto flex-col justify-start border-r border-[color:var(--c-1C1C1C)] ${mobileStep === 'day' ? 'hidden lg:flex' : 'flex'}`}>
          <div className="max-w-3xl w-full mx-auto bg-[color:var(--c-0F0F0F)] border border-[color:var(--c-222222)] rounded-sm p-2.5 sm:p-5 shadow-xs">
            {/* Weekday Labels */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2 mb-2 sm:mb-3 text-center font-sans text-[10px] sm:text-[11px] font-semibold tracking-wider text-[color:var(--c-666666)] uppercase">
              <span>Sun</span>
              <span>Mon</span>
              <span>Tue</span>
              <span>Wed</span>
              <span>Thu</span>
              <span>Fri</span>
              <span>Sat</span>
            </div>

            {/* Days Grid */}
            <div className="grid grid-cols-7 gap-1 sm:gap-2">
              {calendarDays.map((item, idx) => {
                const isSelected = isSameDay(item.date.getTime(), selectedDate);
                const isTodayDate = isSameDay(item.date.getTime(), today);
                const hasEntries = item.entryCount > 0;

                return (
                  <button
                    key={`${item.dateKey}-${idx}`}
                    id={`calendar-day-${item.date.getFullYear()}-${item.date.getMonth() + 1}-${item.date.getDate()}`}
                    onClick={() => {
                      setSelectedDate(item.date);
                      setMobileStep('day');
                    }}
                    className={`h-14 sm:h-20 p-1.5 sm:p-2 rounded-sm text-left flex flex-col justify-between transition-all cursor-pointer relative border ${
                      isSelected
                        ? 'bg-[color:var(--c-1C180E)] border-[color:var(--c-D4AF37)] ring-1 ring-[color:var(--c-D4AF37)]/50 shadow-md'
                        : hasEntries
                        ? 'bg-[color:var(--c-151515)] border-[color:var(--c-292929)] hover:border-[color:var(--c-444444)] hover:bg-[color:var(--c-1A1A1A)]'
                        : item.isCurrentMonth
                        ? 'bg-[color:var(--c-111111)] border-[color:var(--c-1C1C1C)] hover:border-[color:var(--c-2E2E2E)] hover:bg-[color:var(--c-161616)]'
                        : 'bg-[color:var(--c-0B0B0B)] border-transparent opacity-40 hover:opacity-75'
                    }`}
                  >
                    {/* Top Row: Date Number & Today Indicator */}
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span
                        className={`text-xs font-mono font-medium ${
                          isSelected
                            ? 'text-[color:var(--c-D4AF37)] font-bold'
                            : isTodayDate
                            ? 'text-[color:var(--c-FFFFFF)] font-bold underline decoration-[color:var(--c-D4AF37)] underline-offset-2'
                            : item.isCurrentMonth
                            ? 'text-[color:var(--c-CCCCCC)]'
                            : 'text-[color:var(--c-555555)]'
                        }`}
                      >
                        {item.date.getDate()}
                      </span>

                      {isTodayDate && (
                        <span className="hidden sm:inline shrink-0 text-[6px] leading-none font-sans uppercase tracking-tight px-[3px] py-[2px] bg-[color:var(--c-D4AF37)] text-[color:var(--on-accent)] font-bold rounded-xs">
                          Today
                        </span>
                      )}
                    </div>

                    {/* Bottom Indicator for Entries */}
                    <div className="w-full flex items-center justify-between min-h-[16px]">
                      {hasEntries ? (
                        <div className="flex items-center gap-1.5 w-full">
                          <span className="w-1.5 h-1.5 rounded-full bg-[color:var(--c-D4AF37)] animate-pulse" />
                          <span className="text-[10px] font-sans font-medium text-[color:var(--c-D4AF37)] truncate">
                            {item.entryCount}
                            <span className="hidden sm:inline"> {item.entryCount === 1 ? 'entry' : 'entries'}</span>
                          </span>
                        </div>
                      ) : (
                        <span className="text-[9px] font-sans text-transparent select-none">-</span>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {/* Right: Selected Day Entries Detail Panel */}
        <div className={`w-full lg:w-[420px] shrink-0 bg-[color:var(--c-0B0B0B)] flex-col h-full overflow-hidden border-t lg:border-t-0 ${mobileStep === 'grid' ? 'hidden lg:flex' : 'flex'}`}>
          {/* Day Detail Header */}
          <div className="p-3 sm:p-5 border-b border-[color:var(--c-202020)] bg-[color:var(--c-0E0E0E)] flex items-center justify-between gap-2 shrink-0">
            <button
              id="calendar-back-btn"
              type="button"
              onClick={() => setMobileStep('grid')}
              className="lg:hidden w-9 h-9 shrink-0 flex items-center justify-center rounded-sm border border-[color:var(--c-2A2A2A)] bg-[color:var(--c-141414)] text-[color:var(--c-D4AF37)] hover:border-[color:var(--c-D4AF37)] cursor-pointer"
              aria-label="Back to calendar"
              title="Back to calendar"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <div className="flex-1 min-w-0">
              <span className="text-[10px] font-sans uppercase tracking-widest text-[color:var(--c-777777)] block mb-0.5">
                Selected Date
              </span>
              <h2 className="text-sm font-serif font-normal text-[color:var(--c-EAEAEA)]">
                {formatDateOnly(selectedDate)}
              </h2>
            </div>
            <span
              id="calendar-selected-count-badge"
              className={`text-xs font-sans px-2.5 py-1 rounded-sm border ${
                selectedDayEntries.length > 0
                  ? 'bg-[color:var(--c-18150D)] border-[color:var(--c-3D3318)] text-[color:var(--c-D4AF37)] font-semibold'
                  : 'bg-[color:var(--c-141414)] border-[color:var(--c-222222)] text-[color:var(--c-666666)]'
              }`}
            >
              {selectedDayEntries.length} {selectedDayEntries.length === 1 ? 'Entry' : 'Entries'}
            </span>
          </div>

          {/* Entries List or Clear "No Entries" State */}
          <div className="flex-1 overflow-y-auto p-3 sm:p-5">
            {selectedDayEntries.length === 0 ? (
              <div
                id="calendar-empty-state"
                className="h-full flex flex-col items-center justify-center text-center p-6 border border-dashed border-[color:var(--c-222222)] rounded-sm bg-[color:var(--c-0E0E0E)]/40"
              >
                <div className="w-12 h-12 rounded-full bg-[color:var(--c-141414)] border border-[color:var(--c-282828)] flex items-center justify-center text-[color:var(--c-555555)] mb-4">
                  <CalendarX className="w-6 h-6 stroke-1 text-[color:var(--c-666666)]" />
                </div>
                <h3 className="text-sm font-serif text-[color:var(--c-CCCCCC)] mb-1.5">No entries recorded on this day</h3>
                <p className="text-xs font-sans text-[color:var(--c-777777)] leading-relaxed max-w-xs">
                  No reflection or journaling sessions were created on {formatDateOnly(selectedDate)}.
                </p>
              </div>
            ) : (
              <div className="space-y-3" id="calendar-entries-list">
                {selectedDayEntries.map((entry) => {
                  const lastMsg = entry.messages[entry.messages.length - 1];
                  return (
                    <div
                      key={entry.id}
                      id={`calendar-entry-card-${entry.id}`}
                      className="group p-4 rounded-sm border border-[color:var(--c-222222)] bg-[color:var(--c-121212)] hover:bg-[color:var(--c-161616)] hover:border-[color:var(--c-383838)] transition-all flex flex-col gap-2.5"
                    >
                      {/* Top row: Mode badge & Creation time */}
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <div className="flex items-center gap-1.5 px-2 py-0.5 rounded-xs bg-[color:var(--c-1A1A1A)] border border-[color:var(--c-2A2A2A)] text-[10px] font-sans uppercase tracking-wider text-[color:var(--c-AAAAAA)]">
                            {getModeIcon(entry.mode)}
                            <span>{entry.mode}</span>
                          </div>
                          {entry.isHidden && (
                            <div className="flex items-center gap-1 px-1.5 py-0.5 rounded-xs bg-[color:var(--c-1C160B)] border border-[color:var(--c-3E3014)] text-[10px] font-mono uppercase tracking-wider text-[color:var(--c-D4AF37)]">
                              <Lock className="w-2.5 h-2.5" />
                              <span>Vault</span>
                            </div>
                          )}
                        </div>
                        <div className="flex items-center gap-1 text-[11px] font-mono text-[color:var(--c-777777)]">
                          <Clock className="w-3 h-3 text-[color:var(--c-555555)]" />
                          <span>{formatTimeOnly(entry.createdAt)}</span>
                        </div>
                      </div>

                      {/* Title */}
                      <h3 className="text-sm font-serif font-medium text-[color:var(--c-E0E0E0)] group-hover:text-[color:var(--c-D4AF37)] transition-colors leading-snug">
                        {entry.title || 'Untitled Entry'}
                      </h3>

                      {/* Snippet */}
                      <p className="text-xs font-sans text-[color:var(--c-777777)] line-clamp-2 leading-relaxed italic">
                        {lastMsg ? getSnippet(lastMsg.content, 120) : 'Empty reflection...'}
                      </p>

                      {/* Entry Tags */}
                      {Array.isArray(entry.tags) && entry.tags.length > 0 && (
                        <div className="flex flex-wrap gap-1 items-center">
                          {entry.tags.map((tag) => (
                            <span
                              key={tag}
                              className="px-1.5 py-0.2 rounded-xs bg-[color:var(--c-19160E)] border border-[color:var(--c-352D17)] text-[color:var(--c-D4AF37)] text-[10px] font-mono tracking-tight"
                            >
                              #{tag}
                            </span>
                          ))}
                        </div>
                      )}

                      {/* Bottom row: messages count & Open button */}
                      <div className="pt-2 border-t border-[color:var(--c-1C1C1C)] flex items-center justify-between">
                        <span className="text-[10px] font-sans text-[color:var(--c-555555)]">
                          {entry.messages.length} {entry.messages.length === 1 ? 'message' : 'messages'}
                        </span>

                        <button
                          id={`open-entry-btn-${entry.id}`}
                          onClick={() => onSelectEntry(entry)}
                          className="flex items-center gap-1.5 text-xs font-sans font-semibold text-[color:var(--c-D4AF37)] hover:text-[color:var(--c-F3D575)] cursor-pointer transition-colors"
                        >
                          <span>Open Reflection</span>
                          <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-0.5 transition-transform" />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
