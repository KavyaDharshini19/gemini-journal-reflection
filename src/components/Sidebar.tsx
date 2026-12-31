import React, { useState, useEffect, useRef } from 'react';
import { ThemePicker } from './ThemePicker';
import { JournalInteraction } from '../types';
import { formatDate, getSnippet } from '../utils/helpers';
import {
  BookOpen,
  Plus,
  Trash2,
  Search,
  Sparkles,
  Lightbulb,
  FileText,
  ChevronRight,
  LogOut,
  Shield,
  Calendar,
  Download,
  FileDown,
  CheckCircle,
  AlertCircle,
  Loader2,
  Tag,
  X,
  TrendingUp,
  Lock,
  Unlock,
  KeyRound,
} from 'lucide-react';

interface SidebarProps {
  interactions: JournalInteraction[];
  activeId: string | null;
  currentView: 'editor' | 'calendar' | 'analytics' | 'vault';
  onViewChange: (view: 'editor' | 'calendar' | 'analytics' | 'vault') => void;
  onSelect: (interaction: JournalInteraction) => void;
  onNew: (mode?: 'reflect' | 'summarize' | 'brainstorm') => void;
  onDelete: (id: string) => void;
  userDisplayName: string;
  userEmail: string;
  onSignOut: () => void;
  hiddenCount: number;
  onToggleSidebar?: () => void;
  isVaultUnlocked: boolean;
  onOpenVault: () => void;
  onLockVault: () => void;
}

export const Sidebar: React.FC<SidebarProps> = ({
  interactions,
  activeId,
  currentView,
  onViewChange,
  onSelect,
  onNew,
  onDelete,
  userDisplayName,
  userEmail,
  onSignOut,
  hiddenCount,
  onToggleSidebar,
  isVaultUnlocked,
  onOpenVault,
  onLockVault,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterMode, setFilterMode] = useState<string>('all');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [tagMenuOpen, setTagMenuOpen] = useState(false);
  const tagMenuRef = useRef<HTMLDivElement>(null);

  // Close the tag filter popup when clicking outside it
  useEffect(() => {
    if (!tagMenuOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (tagMenuRef.current && !tagMenuRef.current.contains(e.target as Node)) {
        setTagMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [tagMenuOpen]);

  // Compute unique tags across all entries with counts
  const allTagsWithCounts = React.useMemo(() => {
    const counts = new Map<string, number>();
    interactions.forEach((item) => {
      if (Array.isArray(item.tags)) {
        item.tags.forEach((t) => {
          const norm = typeof t === 'string' ? t.trim().toLowerCase() : '';
          if (norm) {
            counts.set(norm, (counts.get(norm) || 0) + 1);
          }
        });
      }
    });
    return Array.from(counts.entries())
      .map(([tag, count]) => ({ tag, count }))
      .sort((a, b) => b.count - a.count || a.tag.localeCompare(b.tag));
  }, [interactions]);

  const filtered = interactions.filter((item) => {
    const q = searchQuery.toLowerCase().trim();
    const matchesSearch =
      !q ||
      item.title.toLowerCase().includes(q) ||
      item.messages.some((m) => m.content.toLowerCase().includes(q)) ||
      (Array.isArray(item.tags) && item.tags.some((t) => t.toLowerCase().includes(q)));
    const matchesMode = filterMode === 'all' || item.mode === filterMode;
    const matchesTag =
      !selectedTag ||
      (Array.isArray(item.tags) &&
        item.tags.some((t) => t.toLowerCase() === selectedTag.toLowerCase()));
    return matchesSearch && matchesMode && matchesTag;
  });

  const getModeIcon = (mode: string) => {
    switch (mode) {
      case 'summarize':
        return <FileText className="w-3.5 h-3.5 text-[color:var(--icon-blue)]" />;
      case 'brainstorm':
        return <Lightbulb className="w-3.5 h-3.5 text-[color:var(--icon-amber)]" />;
      default:
        return <Sparkles className="w-3.5 h-3.5 text-[color:var(--icon-green)]" />;
    }
  };

  return (
    <aside className="w-full md:w-80 border-r border-[color:var(--c-222222)] bg-[color:var(--c-111111)] text-[color:var(--c-E0E0E0)] flex flex-col h-full shrink-0 select-none font-serif">
      {/* Header & New Entry */}
      <div className="p-3 md:p-5 border-b border-[color:var(--c-222222)] flex flex-col gap-2 md:gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleSidebar}
              title="Hide sidebar"
              aria-label="Hide sidebar"
              className="w-8 h-8 rounded-sm bg-[color:var(--c-161616)] border border-[color:var(--c-333333)] hover:border-[color:var(--c-D4AF37)] flex items-center justify-center text-[color:var(--c-D4AF37)] cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
            </button>
            <span className="font-light text-base tracking-widest uppercase text-[color:var(--c-D4AF37)]">Archives</span>
          </div>
          <span className="text-[10px] font-mono text-[color:var(--c-666666)] bg-[color:var(--c-1A1A1A)] border border-[color:var(--c-262626)] px-2 py-0.5 rounded-sm">
            {interactions.length} {interactions.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {/* Primary "New Reflection" Action */}
        <button
          id="sidebar-new-entry-btn"
          onClick={() => onNew('reflect')}
          className="w-full flex items-center justify-center gap-2 py-2 md:py-3 px-3 rounded-sm bg-[color:var(--c-D4AF37)] hover:bg-[color:var(--c-E5C158)] text-[color:var(--on-accent)] font-sans font-bold text-xs uppercase tracking-widest transition-all shadow-xs cursor-pointer active:scale-98"
        >
          <Sparkles className="w-3.5 h-3.5" />
          <span>New Journal Entry</span>
        </button>

        {/* Dashboard View Switcher: Journal Editor vs. Calendar View vs. Mood Trends */}
        <div className="pt-1.5 md:pt-2 border-t border-[color:var(--c-1F1F1F)] font-sans">
          <div className="grid grid-cols-3 p-1 rounded-sm bg-[color:var(--c-0A0A0A)] border border-[color:var(--c-222222)]">
            <button
              id="sidebar-view-editor-btn"
              onClick={() => onViewChange('editor')}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-1 rounded-xs text-xs font-medium transition-all cursor-pointer ${
                currentView === 'editor'
                  ? 'bg-[color:var(--c-222222)] text-[color:var(--c-D4AF37)] shadow-xs'
                  : 'text-[color:var(--c-888888)] hover:text-[color:var(--c-CCCCCC)]'
              }`}
              title="Journal Editor View"
            >
              <BookOpen className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Journal</span>
            </button>
            <button
              id="sidebar-view-calendar-btn"
              onClick={() => onViewChange('calendar')}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-1 rounded-xs text-xs font-medium transition-all cursor-pointer ${
                currentView === 'calendar'
                  ? 'bg-[color:var(--c-222222)] text-[color:var(--c-D4AF37)] shadow-xs'
                  : 'text-[color:var(--c-888888)] hover:text-[color:var(--c-CCCCCC)]'
              }`}
              title="Calendar Month & Timeline"
            >
              <Calendar className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Calendar</span>
            </button>
            <button
              id="sidebar-view-analytics-btn"
              onClick={() => onViewChange('analytics')}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-1 rounded-xs text-xs font-medium transition-all cursor-pointer ${
                currentView === 'analytics'
                  ? 'bg-[color:var(--c-222222)] text-[color:var(--c-D4AF37)] shadow-xs'
                  : 'text-[color:var(--c-888888)] hover:text-[color:var(--c-CCCCCC)]'
              }`}
              title="Mood-Trend Analytics & Trajectory"
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Moods</span>
            </button>
          </div>

          {/* Hidden Vault Access Card */}
          <div className="pt-1.5 md:pt-2 font-sans">
            <div
              id="sidebar-hidden-vault-card"
              className={`p-2 md:p-2.5 rounded-sm border transition-all ${
                isVaultUnlocked
                  ? currentView === 'vault'
                    ? 'bg-[color:var(--c-1C160B)] border-[color:var(--c-D4AF37)] text-[color:var(--c-FFFFFF)] shadow-xs'
                    : 'bg-[color:var(--c-14120B)] border-[color:var(--c-4A3816)] text-[color:var(--c-E0E0E0)] hover:border-[color:var(--c-D4AF37)]'
                  : 'bg-[color:var(--c-0E0E0E)] border-[color:var(--c-222222)] hover:border-[color:var(--c-383838)] text-[color:var(--c-888888)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  id="sidebar-vault-toggle-view-btn"
                  onClick={onOpenVault}
                  className="flex items-center gap-2 text-left flex-1 min-w-0 cursor-pointer"
                  title={isVaultUnlocked ? 'View hidden reflections' : 'Unlock private hidden vault'}
                >
                  <div
                    className={`w-6 h-6 rounded-xs flex items-center justify-center shrink-0 ${
                      isVaultUnlocked
                        ? 'bg-[color:var(--c-2A200B)] text-[color:var(--c-D4AF37)] border border-[color:var(--c-533F17)]'
                        : 'bg-[color:var(--c-181818)] text-[color:var(--c-777777)] border border-[color:var(--c-2B2B2B)]'
                    }`}
                  >
                    {isVaultUnlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-sans font-medium flex items-center gap-1.5">
                      <span className={isVaultUnlocked ? 'text-[color:var(--c-F0F0F0)]' : 'text-[color:var(--c-CCCCCC)]'}>
                        Private Vault
                      </span>
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.2 rounded-xs uppercase tracking-wider ${
                          isVaultUnlocked
                            ? 'bg-[color:var(--c-291F0B)] text-[color:var(--c-D4AF37)] border border-[color:var(--c-4B3914)]'
                            : 'bg-[color:var(--c-191919)] text-[color:var(--c-777777)] border border-[color:var(--c-282828)]'
                        }`}
                      >
                        {hiddenCount} {hiddenCount === 1 ? 'entry' : 'entries'}
                      </span>
                    </div>
                    <div className="text-[10px] text-[color:var(--c-666666)] truncate font-mono">
                      {isVaultUnlocked ? 'Vault unlocked • Active' : 'PIN-protected • Locked'}
                    </div>
                  </div>
                </button>

                {isVaultUnlocked ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      id="sidebar-vault-open-btn"
                      onClick={onOpenVault}
                      className={`px-2 py-1 rounded-xs text-[10px] font-sans uppercase tracking-wider transition-colors cursor-pointer ${
                        currentView === 'vault'
                          ? 'bg-[color:var(--c-D4AF37)] text-[color:var(--on-accent)] font-bold'
                          : 'bg-[color:var(--c-1E1A11)] border border-[color:var(--c-443312)] text-[color:var(--c-D4AF37)] hover:bg-[color:var(--c-D4AF37)] hover:text-[color:var(--on-accent)]'
                      }`}
                    >
                      View
                    </button>
                    <button
                      type="button"
                      id="sidebar-vault-lock-btn"
                      onClick={onLockVault}
                      className="p-1 rounded-xs text-[color:var(--c-777777)] hover:text-[color:var(--danger-text)] hover:bg-[color:var(--c-241313)] transition-colors cursor-pointer"
                      title="Lock Vault now"
                    >
                      <Lock className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    id="sidebar-vault-unlock-btn"
                    onClick={onOpenVault}
                    className="p-1.5 rounded-xs bg-[color:var(--c-161616)] hover:bg-[color:var(--c-221A0F)] border border-[color:var(--c-2A2A2A)] hover:border-[color:var(--c-D4AF37)] text-[color:var(--c-D4AF37)] transition-all cursor-pointer flex items-center"
                    title="Unlock private vault"
                    aria-label="Unlock private vault"
                  >
                    <KeyRound className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Search Bar + Tag Filter (icon opens a floating list) */}
      <div className="p-2 md:p-3 border-b border-[color:var(--c-222222)] flex flex-col gap-2">
        <div className="flex items-center gap-2">
          <div className="relative flex items-center flex-1 min-w-0">
            <Search className="w-3.5 h-3.5 absolute left-3 text-[color:var(--c-555555)] pointer-events-none" />
            <input
              id="sidebar-search-input"
              type="text"
              placeholder="Search past entries..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="w-full pl-8 pr-3 py-2 text-xs font-sans rounded-sm bg-[color:var(--c-0D0D0D)] border border-[color:var(--c-262626)] focus:outline-hidden focus:border-[color:var(--c-D4AF37)] focus:bg-[color:var(--c-111111)] transition-all text-[color:var(--c-E0E0E0)] placeholder-[color:var(--c-555555)]"
            />
          </div>

          <div className="relative shrink-0" ref={tagMenuRef}>
            <button
              id="sidebar-tag-filter-btn"
              type="button"
              onClick={() => setTagMenuOpen((o) => !o)}
              aria-expanded={tagMenuOpen}
              aria-label="Filter by tag"
              title={selectedTag ? `Filtering by #${selectedTag}` : 'Filter by tag'}
              className={`relative w-9 h-9 flex items-center justify-center rounded-sm border transition-colors cursor-pointer ${
                selectedTag || tagMenuOpen
                  ? 'bg-[color:var(--c-221D10)] border-[color:var(--c-D4AF37)] text-[color:var(--c-D4AF37)]'
                  : 'bg-[color:var(--c-0D0D0D)] border-[color:var(--c-262626)] text-[color:var(--c-888888)] hover:border-[color:var(--c-D4AF37)] hover:text-[color:var(--c-D4AF37)]'
              }`}
            >
              <Tag className="w-4 h-4" />
              {selectedTag && <span className="absolute -top-0.5 -right-0.5 w-2 h-2 rounded-full bg-[color:var(--c-D4AF37)]" />}
            </button>

            {tagMenuOpen && (
              <div
                id="sidebar-tag-filter-menu"
                className="absolute right-0 top-full mt-2 z-50 w-64 max-w-[80vw] rounded-sm border border-[color:var(--c-2B2B2B)] bg-[color:var(--c-0D0D0D)] shadow-2xl p-3 font-sans"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-[11px] uppercase tracking-wider text-[color:var(--c-999999)]">Filter by tag</span>
                  {selectedTag && (
                    <button
                      id="clear-tag-filter-btn"
                      type="button"
                      onClick={() => {
                        setSelectedTag(null);
                        setTagMenuOpen(false);
                      }}
                      className="text-[10px] font-mono uppercase tracking-wider text-[color:var(--c-888888)] hover:text-[color:var(--c-D4AF37)] transition-colors cursor-pointer flex items-center gap-1"
                    >
                      <X className="w-3 h-3" />
                      <span>Clear</span>
                    </button>
                  )}
                </div>

                {allTagsWithCounts.length === 0 ? (
                  <p className="text-[11px] text-[color:var(--c-555555)] italic">
                    No tags yet. Add tags in the editor to organize entries.
                  </p>
                ) : (
                  <div className="flex flex-wrap gap-1.5 max-h-56 overflow-y-auto pr-1">
                    {allTagsWithCounts.map(({ tag, count }) => {
                      const isSelected = selectedTag?.toLowerCase() === tag.toLowerCase();
                      return (
                        <button
                          key={tag}
                          id={`filter-tag-${tag}-btn`}
                          type="button"
                          onClick={() => {
                            setSelectedTag(isSelected ? null : tag);
                            setTagMenuOpen(false);
                          }}
                          className={`px-2 py-1 rounded-xs text-[11px] font-mono transition-all cursor-pointer border flex items-center gap-1 ${
                            isSelected
                              ? 'bg-[color:var(--c-2B220C)] border-[color:var(--c-D4AF37)] text-[color:var(--c-E8C86A)] font-medium'
                              : 'bg-[color:var(--c-141414)] border-[color:var(--c-222222)] text-[color:var(--c-888888)] hover:text-[color:var(--c-D4AF37)] hover:border-[color:var(--c-3A331A)]'
                          }`}
                          title={`Show entries tagged #${tag} (${count})`}
                        >
                          <span>#{tag}</span>
                          <span className={`text-[9px] ${isSelected ? 'text-[color:var(--c-D4AF37)]' : 'text-[color:var(--c-555555)]'}`}>{count}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        {selectedTag && (
          <div className="flex items-center gap-2 font-sans">
            <span className="text-[10px] uppercase tracking-wider text-[color:var(--c-666666)]">Tag</span>
            <button
              type="button"
              onClick={() => setSelectedTag(null)}
              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-xs bg-[color:var(--c-221C0E)] border border-[color:var(--c-3D3315)] text-[10px] font-mono text-[color:var(--c-D4AF37)] cursor-pointer"
              title="Clear tag filter"
            >
              <span>#{selectedTag}</span>
              <X className="w-3 h-3" />
            </button>
          </div>
        )}
      </div>

      {/* History List */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-1.5">
        {filtered.length === 0 ? (
          <div className="h-48 flex flex-col items-center justify-center text-center p-4 text-[color:var(--c-555555)]">
            <BookOpen className="w-6 h-6 mb-2 stroke-1 text-[color:var(--c-333333)]" />
            <p className="text-xs font-serif text-[color:var(--c-777777)]">No entries found</p>
            <p className="text-[11px] font-sans text-[color:var(--c-555555)] mt-1 max-w-[180px]">
              {selectedTag
                ? `No entries match tag #${selectedTag}.`
                : 'Write your first thought to begin your private reflection archive.'}
            </p>
          </div>
        ) : (
          filtered.map((item) => {
            const isActive = item.id === activeId;
            const lastMsg = item.messages[item.messages.length - 1];
            return (
              <div
                key={item.id}
                onClick={() => onSelect(item)}
                className={`group relative flex items-start gap-2.5 p-3 rounded-sm cursor-pointer transition-all border ${
                  isActive
                    ? 'bg-[color:var(--c-1A1A1A)] border-[color:var(--c-333333)] shadow-xs'
                    : 'bg-transparent border-transparent hover:bg-[color:var(--c-161616)] hover:border-[color:var(--c-262626)]'
                }`}
              >
                <div className="mt-0.5 shrink-0 text-[color:var(--c-D4AF37)]">{getModeIcon(item.mode)}</div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <h3 className={`text-xs font-serif truncate transition-colors ${
                      isActive ? 'text-[color:var(--c-D4AF37)] font-normal' : 'text-[color:var(--c-CCCCCC)] group-hover:text-[color:var(--c-FFFFFF)]'
                    }`}>
                      {item.title || 'Untitled Entry'}
                    </h3>
                    <span className="text-[9px] text-[color:var(--c-555555)] font-mono shrink-0">
                      {formatDate(item.updatedAt).split(',')[0]}
                    </span>
                  </div>

                  <p className="text-[11px] font-sans text-[color:var(--c-777777)] line-clamp-2 leading-relaxed italic">
                    {lastMsg ? getSnippet(lastMsg.content, 90) : 'Empty reflection...'}
                  </p>

                  {/* Entry Tags Chips */}
                  {Array.isArray(item.tags) && item.tags.length > 0 && (
                    <div className="mt-1.5 flex flex-wrap gap-1 items-center">
                      {item.tags.slice(0, 3).map((tag) => (
                        <span
                          key={tag}
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedTag(selectedTag === tag ? null : tag);
                          }}
                          className={`px-1.5 py-0.2 rounded-xs border text-[9px] font-mono tracking-tight transition-colors cursor-pointer ${
                            selectedTag === tag
                              ? 'bg-[color:var(--c-2A210D)] border-[color:var(--c-D4AF37)] text-[color:var(--c-E5C775)]'
                              : 'bg-[color:var(--c-16140D)] border-[color:var(--c-2E2511)] text-[color:var(--c-B89B4A)] hover:border-[color:var(--c-D4AF37)]'
                          }`}
                          title={`Filter by #${tag}`}
                        >
                          #{tag}
                        </span>
                      ))}
                      {item.tags.length > 3 && (
                        <span className="text-[9px] font-mono text-[color:var(--c-555555)]">
                          +{item.tags.length - 3}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-2 flex items-center justify-between gap-1 text-[9px] font-sans uppercase tracking-wider text-[color:var(--c-555555)]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[color:var(--c-888888)]">{item.mode}</span>
                      <span>&bull;</span>
                      <span>{item.messages.length} msgs</span>
                    </div>
                    {item.mood && (
                      <span
                        className="px-1.5 py-0.2 rounded-xs bg-[color:var(--c-19150C)] border border-[color:var(--c-352A14)] text-[color:var(--c-D4AF37)] font-mono text-[8.5px] lowercase tracking-tight shrink-0"
                        title={`Mood inferred: ${item.mood}`}
                      >
                        #{item.mood}
                      </span>
                    )}
                  </div>
                </div>

                {/* Delete Entry Button */}
                <button
                  id={`delete-entry-${item.id}`}
                  onClick={(e) => {
                    e.stopPropagation();
                    if (window.confirm('Delete this reflection entry? This action cannot be undone.')) {
                      onDelete(item.id);
                    }
                  }}
                  className="opacity-0 group-hover:opacity-100 p-1 rounded-sm text-[color:var(--c-555555)] hover:text-[color:var(--danger-text)] hover:bg-[color:var(--c-2A1515)] transition-all cursor-pointer"
                  title="Delete entry"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* User Status & Isolation Banner */}
      <div className="p-4 border-t border-[color:var(--c-222222)] bg-[color:var(--c-0D0D0D)]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-sm bg-[color:var(--c-D4AF37)] text-[color:var(--on-accent)] flex items-center justify-center font-bold text-xs font-sans shrink-0">
              {userDisplayName ? userDisplayName[0].toUpperCase() : 'U'}
            </div>
            <div className="min-w-0 font-sans">
              <div className="text-xs font-medium text-[color:var(--c-E0E0E0)] truncate">{userDisplayName}</div>
              <div className="text-[10px] text-[color:var(--c-666666)] truncate font-mono">{userEmail}</div>
            </div>
          </div>
          <div className="flex items-center gap-0.5 shrink-0">
            <ThemePicker />
            <button
              id="sidebar-signout-btn"
              onClick={onSignOut}
              className="p-1.5 text-[color:var(--c-666666)] hover:text-[color:var(--c-D4AF37)] hover:bg-[color:var(--c-1A1A1A)] rounded-sm transition-colors cursor-pointer"
              title="Sign Out"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-sm bg-[color:var(--c-141414)] border border-[color:var(--c-222222)] text-[9px] font-sans uppercase tracking-widest text-[color:var(--c-777777)]">
          <Shield className="w-3 h-3 text-[color:var(--c-D4AF37)] shrink-0" />
          <span className="truncate">Scoped Path: /users/{userDisplayName.toLowerCase().slice(0, 8)}...</span>
        </div>
      </div>
    </aside>
  );
};
