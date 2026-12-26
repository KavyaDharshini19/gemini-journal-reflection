import React, { useState } from 'react';
import { JournalInteraction } from '../types';
import { formatDate, getSnippet } from '../utils/helpers';
import { exportJournalHistory } from '../utils/exportService';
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
  const [isExporting, setIsExporting] = useState<'pdf' | 'txt' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);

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

  const handleExport = async (format: 'pdf' | 'txt') => {
    if (interactions.length === 0) return;
    setIsExporting(format);
    setExportError(null);
    setExportSuccess(null);

    try {
      await exportJournalHistory(interactions, format, userEmail || userDisplayName);
      setExportSuccess(`Exported as ${format.toUpperCase()} successfully`);
      setTimeout(() => setExportSuccess(null), 3500);
    } catch (err: any) {
      console.error('Export failed:', err);
      setExportError(err?.message || `Failed to export as ${format.toUpperCase()}`);
      setTimeout(() => setExportError(null), 5000);
    } finally {
      setIsExporting(null);
    }
  };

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
        return <FileText className="w-3.5 h-3.5 text-blue-600" />;
      case 'brainstorm':
        return <Lightbulb className="w-3.5 h-3.5 text-amber-600" />;
      default:
        return <Sparkles className="w-3.5 h-3.5 text-emerald-600" />;
    }
  };

  return (
    <aside className="w-full md:w-80 border-r border-[#222222] bg-[#111111] text-[#E0E0E0] flex flex-col h-full shrink-0 select-none font-serif">
      {/* Header & New Entry */}
      <div className="p-5 border-b border-[#222222] flex flex-col gap-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onToggleSidebar}
              title="Hide sidebar"
              aria-label="Hide sidebar"
              className="w-8 h-8 rounded-sm bg-[#161616] border border-[#333333] hover:border-[#D4AF37] flex items-center justify-center text-[#D4AF37] cursor-pointer transition-colors"
            >
              <BookOpen className="w-3.5 h-3.5" />
            </button>
            <span className="font-light text-base tracking-widest uppercase text-[#D4AF37]">Archives</span>
          </div>
          <span className="text-[10px] font-mono text-[#666666] bg-[#1A1A1A] border border-[#262626] px-2 py-0.5 rounded-sm">
            {interactions.length} {interactions.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {/* Primary "New Reflection" Action */}
        <button
          id="sidebar-new-entry-btn"
          onClick={() => onNew('reflect')}
          className="w-full flex items-center justify-center gap-2 py-3 px-3 rounded-sm bg-[#D4AF37] hover:bg-[#E5C158] text-black font-sans font-bold text-xs uppercase tracking-widest transition-all shadow-xs cursor-pointer active:scale-98"
        >
          <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
          <span>New Journal Entry</span>
        </button>

        {/* Mode Quick Starters */}
        <div className="grid grid-cols-3 gap-1.5 pt-1 font-sans">
          <button
            onClick={() => onNew('reflect')}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-sm border border-[#262626] bg-[#161616] hover:border-[#D4AF37] hover:text-[#D4AF37] text-[10px] uppercase tracking-wider text-[#AAAAAA] cursor-pointer transition-colors"
            title="Reflect on thoughts"
          >
            <Sparkles className="w-3 h-3 text-[#D4AF37]" />
            <span>Reflect</span>
          </button>
          <button
            onClick={() => onNew('summarize')}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-sm border border-[#262626] bg-[#161616] hover:border-[#D4AF37] hover:text-[#D4AF37] text-[10px] uppercase tracking-wider text-[#AAAAAA] cursor-pointer transition-colors"
            title="Synthesize & summarize"
          >
            <FileText className="w-3 h-3 text-[#D4AF37]" />
            <span>Summary</span>
          </button>
          <button
            onClick={() => onNew('brainstorm')}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-sm border border-[#262626] bg-[#161616] hover:border-[#D4AF37] hover:text-[#D4AF37] text-[10px] uppercase tracking-wider text-[#AAAAAA] cursor-pointer transition-colors"
            title="Brainstorm ideas"
          >
            <Lightbulb className="w-3 h-3 text-[#D4AF37]" />
            <span>Ideate</span>
          </button>
        </div>

        {/* Dashboard View Switcher: Journal Editor vs. Calendar View vs. Mood Trends */}
        <div className="pt-2 border-t border-[#1F1F1F] font-sans">
          <div className="grid grid-cols-3 p-1 rounded-sm bg-[#0A0A0A] border border-[#222222]">
            <button
              id="sidebar-view-editor-btn"
              onClick={() => onViewChange('editor')}
              className={`flex items-center justify-center gap-1.5 py-1.5 px-1 rounded-xs text-xs font-medium transition-all cursor-pointer ${
                currentView === 'editor'
                  ? 'bg-[#222222] text-[#D4AF37] shadow-xs'
                  : 'text-[#888888] hover:text-[#CCCCCC]'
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
                  ? 'bg-[#222222] text-[#D4AF37] shadow-xs'
                  : 'text-[#888888] hover:text-[#CCCCCC]'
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
                  ? 'bg-[#222222] text-[#D4AF37] shadow-xs'
                  : 'text-[#888888] hover:text-[#CCCCCC]'
              }`}
              title="Mood-Trend Analytics & Trajectory"
            >
              <TrendingUp className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Moods</span>
            </button>
          </div>

          {/* Hidden Vault Access Card */}
          <div className="pt-2 font-sans">
            <div
              id="sidebar-hidden-vault-card"
              className={`p-2.5 rounded-sm border transition-all ${
                isVaultUnlocked
                  ? currentView === 'vault'
                    ? 'bg-[#1C160B] border-[#D4AF37] text-white shadow-xs'
                    : 'bg-[#14120B] border-[#4A3816] text-[#E0E0E0] hover:border-[#D4AF37]'
                  : 'bg-[#0E0E0E] border-[#222222] hover:border-[#383838] text-[#888888]'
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
                        ? 'bg-[#2A200B] text-[#D4AF37] border border-[#533F17]'
                        : 'bg-[#181818] text-[#777777] border border-[#2B2B2B]'
                    }`}
                  >
                    {isVaultUnlocked ? <Unlock className="w-3.5 h-3.5" /> : <Lock className="w-3.5 h-3.5" />}
                  </div>
                  <div className="min-w-0">
                    <div className="text-xs font-sans font-medium flex items-center gap-1.5">
                      <span className={isVaultUnlocked ? 'text-[#F0F0F0]' : 'text-[#CCCCCC]'}>
                        Private Vault
                      </span>
                      <span
                        className={`text-[9px] font-mono px-1.5 py-0.2 rounded-xs uppercase tracking-wider ${
                          isVaultUnlocked
                            ? 'bg-[#291F0B] text-[#D4AF37] border border-[#4B3914]'
                            : 'bg-[#191919] text-[#777777] border border-[#282828]'
                        }`}
                      >
                        {hiddenCount} {hiddenCount === 1 ? 'entry' : 'entries'}
                      </span>
                    </div>
                    <div className="text-[10px] text-[#666666] truncate font-mono">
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
                          ? 'bg-[#D4AF37] text-black font-bold'
                          : 'bg-[#1E1A11] border border-[#443312] text-[#D4AF37] hover:bg-[#D4AF37] hover:text-black'
                      }`}
                    >
                      View
                    </button>
                    <button
                      type="button"
                      id="sidebar-vault-lock-btn"
                      onClick={onLockVault}
                      className="p-1 rounded-xs text-[#777777] hover:text-rose-300 hover:bg-[#241313] transition-colors cursor-pointer"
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
                    className="px-2 py-1 rounded-xs bg-[#161616] hover:bg-[#221A0F] border border-[#2A2A2A] hover:border-[#D4AF37] text-[10px] font-sans uppercase tracking-wider text-[#D4AF37] transition-all cursor-pointer flex items-center gap-1"
                  >
                    <KeyRound className="w-3 h-3" />
                    <span>Unlock</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Search Bar */}
      <div className="p-3 border-b border-[#222222] flex flex-col gap-2">
        <div className="relative flex items-center">
          <Search className="w-3.5 h-3.5 absolute left-3 text-[#555555] pointer-events-none" />
          <input
            id="sidebar-search-input"
            type="text"
            placeholder="Search past entries..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-8 pr-3 py-2 text-xs font-sans rounded-sm bg-[#0D0D0D] border border-[#262626] focus:outline-hidden focus:border-[#D4AF37] focus:bg-[#111111] transition-all text-[#E0E0E0] placeholder-[#555555]"
          />
        </div>
      </div>

      {/* Filter by Tag Section */}
      <div className="p-3 border-b border-[#222222] flex flex-col gap-2 font-sans">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-xs text-[#AAAAAA] font-medium">
            <Tag className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span className="text-[11px] uppercase tracking-wider text-[#999999]">Filter by Tag</span>
            {selectedTag && (
              <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-xs bg-[#221C0E] border border-[#3D3315] text-[#D4AF37]">
                #{selectedTag}
              </span>
            )}
          </div>
          {selectedTag && (
            <button
              id="clear-tag-filter-btn"
              onClick={() => setSelectedTag(null)}
              className="text-[10px] font-mono uppercase tracking-wider text-[#888888] hover:text-[#D4AF37] transition-colors cursor-pointer flex items-center gap-1"
            >
              <X className="w-3 h-3" />
              <span>Clear</span>
            </button>
          )}
        </div>

        {allTagsWithCounts.length === 0 ? (
          <p className="text-[11px] font-sans text-[#555555] italic px-1">
            No tags yet. Add tags in the editor to organize entries.
          </p>
        ) : (
          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto pr-1">
            <button
              id="filter-tag-all-btn"
              onClick={() => setSelectedTag(null)}
              className={`px-2 py-0.5 rounded-xs text-[10px] font-mono transition-all cursor-pointer border ${
                selectedTag === null
                  ? 'bg-[#221D10] border-[#D4AF37] text-[#D4AF37] font-medium shadow-xs'
                  : 'bg-[#141414] border-[#222222] text-[#777777] hover:text-[#CCCCCC] hover:border-[#333333]'
              }`}
            >
              All ({interactions.length})
            </button>
            {allTagsWithCounts.map(({ tag, count }) => {
              const isSelected = selectedTag?.toLowerCase() === tag.toLowerCase();
              return (
                <button
                  key={tag}
                  id={`filter-tag-${tag}-btn`}
                  onClick={() => setSelectedTag(isSelected ? null : tag)}
                  className={`px-2 py-0.5 rounded-xs text-[10px] font-mono transition-all cursor-pointer border flex items-center gap-1 ${
                    isSelected
                      ? 'bg-[#2B220C] border-[#D4AF37] text-[#E8C86A] font-medium shadow-xs'
                      : 'bg-[#141414] border-[#222222] text-[#888888] hover:text-[#D4AF37] hover:border-[#3A331A]'
                  }`}
                  title={`Filter entries with tag #${tag} (${count})`}
                >
                  <span>#{tag}</span>
                  <span className={`text-[9px] ${isSelected ? 'text-[#D4AF37]' : 'text-[#555555]'}`}>
                    {count}
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {/* History List */}
      <div className="flex-1 overflow-y-auto px-2 py-3 space-y-1.5">
        {filtered.length === 0 ? (
          <div className="h-48 flex flex-col items-center justify-center text-center p-4 text-[#555555]">
            <BookOpen className="w-6 h-6 mb-2 stroke-1 text-[#333333]" />
            <p className="text-xs font-serif text-[#777777]">No entries found</p>
            <p className="text-[11px] font-sans text-[#555555] mt-1 max-w-[180px]">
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
                    ? 'bg-[#1A1A1A] border-[#333333] shadow-xs'
                    : 'bg-transparent border-transparent hover:bg-[#161616] hover:border-[#262626]'
                }`}
              >
                <div className="mt-0.5 shrink-0 text-[#D4AF37]">{getModeIcon(item.mode)}</div>

                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-1 mb-1">
                    <h3 className={`text-xs font-serif truncate transition-colors ${
                      isActive ? 'text-[#D4AF37] font-normal' : 'text-[#CCCCCC] group-hover:text-white'
                    }`}>
                      {item.title || 'Untitled Entry'}
                    </h3>
                    <span className="text-[9px] text-[#555555] font-mono shrink-0">
                      {formatDate(item.updatedAt).split(',')[0]}
                    </span>
                  </div>

                  <p className="text-[11px] font-sans text-[#777777] line-clamp-2 leading-relaxed italic">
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
                              ? 'bg-[#2A210D] border-[#D4AF37] text-[#E5C775]'
                              : 'bg-[#16140D] border-[#2E2511] text-[#B89B4A] hover:border-[#D4AF37]'
                          }`}
                          title={`Filter by #${tag}`}
                        >
                          #{tag}
                        </span>
                      ))}
                      {item.tags.length > 3 && (
                        <span className="text-[9px] font-mono text-[#555555]">
                          +{item.tags.length - 3}
                        </span>
                      )}
                    </div>
                  )}

                  <div className="mt-2 flex items-center justify-between gap-1 text-[9px] font-sans uppercase tracking-wider text-[#555555]">
                    <div className="flex items-center gap-1.5">
                      <span className="text-[#888888]">{item.mode}</span>
                      <span>&bull;</span>
                      <span>{item.messages.length} msgs</span>
                    </div>
                    {item.mood && (
                      <span
                        className="px-1.5 py-0.2 rounded-xs bg-[#19150C] border border-[#352A14] text-[#D4AF37] font-mono text-[8.5px] lowercase tracking-tight shrink-0"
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
                  className="opacity-0 group-hover:opacity-100 p-1 rounded-sm text-[#555555] hover:text-rose-400 hover:bg-[#2A1515] transition-all cursor-pointer"
                  title="Delete entry"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            );
          })
        )}
      </div>

      {/* Export History Action Section */}
      <div className="p-3.5 border-t border-[#1F1F1F] bg-[#0A0A0A] font-sans">
        <div className="flex items-center justify-between mb-2">
          <div className="flex items-center gap-1.5 text-[11px] font-medium text-[#BBBBBB]">
            <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>Export Journal Archive</span>
          </div>
          <span className="text-[10px] text-[#666666]">
            {interactions.length} {interactions.length === 1 ? 'entry' : 'entries'}
          </span>
        </div>

        {exportError && (
          <div
            id="sidebar-export-error-msg"
            className="mb-2 p-2 rounded-xs bg-[#241212] border border-rose-900/60 text-[10px] text-rose-300 flex items-center gap-1.5"
          >
            <AlertCircle className="w-3.5 h-3.5 shrink-0 text-rose-400" />
            <span className="truncate">{exportError}</span>
          </div>
        )}

        {exportSuccess && (
          <div
            id="sidebar-export-success-msg"
            className="mb-2 p-2 rounded-xs bg-[#122414] border border-emerald-900/60 text-[10px] text-emerald-300 flex items-center gap-1.5"
          >
            <CheckCircle className="w-3.5 h-3.5 shrink-0 text-emerald-400" />
            <span className="truncate">{exportSuccess}</span>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <button
            id="sidebar-export-pdf-btn"
            disabled={isExporting !== null || interactions.length === 0}
            onClick={() => handleExport('pdf')}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xs bg-[#141414] hover:bg-[#1E1A11] border border-[#2B2B2B] hover:border-[#D4AF37] text-xs font-medium text-[#D4AF37] disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer shadow-xs active:scale-98"
            title={interactions.length === 0 ? 'No entries to export' : 'Download formatted PDF archive'}
          >
            {isExporting === 'pdf' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#D4AF37]" />
            ) : (
              <FileDown className="w-3.5 h-3.5 text-[#D4AF37]" />
            )}
            <span>{isExporting === 'pdf' ? 'Creating...' : 'PDF Doc'}</span>
          </button>

          <button
            id="sidebar-export-txt-btn"
            disabled={isExporting !== null || interactions.length === 0}
            onClick={() => handleExport('txt')}
            className="flex items-center justify-center gap-1.5 py-1.5 px-2 rounded-xs bg-[#141414] hover:bg-[#1C1C1C] border border-[#2B2B2B] hover:border-[#CCCCCC] text-xs font-medium text-[#CCCCCC] disabled:opacity-40 disabled:pointer-events-none transition-all cursor-pointer shadow-xs active:scale-98"
            title={interactions.length === 0 ? 'No entries to export' : 'Download plain text archive (.txt)'}
          >
            {isExporting === 'txt' ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#CCCCCC]" />
            ) : (
              <FileText className="w-3.5 h-3.5 text-[#AAAAAA]" />
            )}
            <span>{isExporting === 'txt' ? 'Creating...' : 'Plain Text'}</span>
          </button>
        </div>
      </div>

      {/* User Status & Isolation Banner */}
      <div className="p-4 border-t border-[#222222] bg-[#0D0D0D]">
        <div className="flex items-center justify-between mb-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="w-7 h-7 rounded-sm bg-[#D4AF37] text-black flex items-center justify-center font-bold text-xs font-sans shrink-0">
              {userDisplayName ? userDisplayName[0].toUpperCase() : 'U'}
            </div>
            <div className="min-w-0 font-sans">
              <div className="text-xs font-medium text-[#E0E0E0] truncate">{userDisplayName}</div>
              <div className="text-[10px] text-[#666666] truncate font-mono">{userEmail}</div>
            </div>
          </div>
          <button
            id="sidebar-signout-btn"
            onClick={onSignOut}
            className="p-1.5 text-[#666666] hover:text-[#D4AF37] hover:bg-[#1A1A1A] rounded-sm transition-colors cursor-pointer"
            title="Sign Out"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>

        <div className="flex items-center gap-1.5 px-2 py-1.5 rounded-sm bg-[#141414] border border-[#222222] text-[9px] font-sans uppercase tracking-widest text-[#777777]">
          <Shield className="w-3 h-3 text-[#D4AF37] shrink-0" />
          <span className="truncate">Scoped Path: /users/{userDisplayName.toLowerCase().slice(0, 8)}...</span>
        </div>
      </div>
    </aside>
  );
};
