import React, { useState, useMemo } from 'react';
import {
  Lock,
  Unlock,
  Shield,
  ShieldCheck,
  Plus,
  Search,
  Eye,
  EyeOff,
  Trash2,
  KeyRound,
  FileText,
  Calendar,
  Sparkles,
  ChevronRight,
  ArrowLeft,
  Tag,
  AlertCircle,
} from 'lucide-react';
import { JournalInteraction } from '../types';
import { formatDate, getSnippet } from '../utils/helpers';
import { getMoodColor } from '../utils/moodAnalytics';

interface HiddenVaultViewProps {
  hiddenInteractions: JournalInteraction[];
  onSelectEntry: (entry: JournalInteraction) => void;
  onNewHiddenEntry: () => void;
  onUnhideEntry: (entry: JournalInteraction) => Promise<void>;
  onDeleteEntry: (id: string) => Promise<void>;
  onLockVault: () => void;
  onChangePin: () => void;
  onBackToJournal: () => void;
}

export const HiddenVaultView: React.FC<HiddenVaultViewProps> = ({
  hiddenInteractions,
  onSelectEntry,
  onNewHiddenEntry,
  onUnhideEntry,
  onDeleteEntry,
  onLockVault,
  onChangePin,
  onBackToJournal,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedTag, setSelectedTag] = useState<string | null>(null);
  const [actionMessage, setActionMessage] = useState<string | null>(null);

  const allTags = useMemo(() => {
    const set = new Set<string>();
    hiddenInteractions.forEach((i) => {
      if (Array.isArray(i.tags)) {
        i.tags.forEach((t) => set.add(t));
      }
    });
    return Array.from(set);
  }, [hiddenInteractions]);

  const filteredEntries = useMemo(() => {
    return hiddenInteractions.filter((entry) => {
      const matchesSearch =
        searchQuery === '' ||
        entry.title.toLowerCase().includes(searchQuery.toLowerCase()) ||
        entry.messages.some((m) => m.content.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (entry.summary && entry.summary.toLowerCase().includes(searchQuery.toLowerCase()));

      const matchesTag = !selectedTag || (Array.isArray(entry.tags) && entry.tags.includes(selectedTag));

      return matchesSearch && matchesTag;
    });
  }, [hiddenInteractions, searchQuery, selectedTag]);

  const handleUnhide = async (entry: JournalInteraction, e: React.MouseEvent) => {
    e.stopPropagation();
    try {
      await onUnhideEntry(entry);
      setActionMessage(`"${entry.title}" unhidden and restored to main journal.`);
      setTimeout(() => setActionMessage(null), 4000);
    } catch {
      setActionMessage('Failed to unhide entry.');
    }
  };

  const handleDelete = async (entry: JournalInteraction, e: React.MouseEvent) => {
    e.stopPropagation();
    if (window.confirm(`Permanently delete "${entry.title}" from your private vault?`)) {
      try {
        await onDeleteEntry(entry.id);
        setActionMessage(`"${entry.title}" deleted.`);
        setTimeout(() => setActionMessage(null), 3000);
      } catch {
        setActionMessage('Failed to delete entry.');
      }
    }
  };

  return (
    <main
      id="hidden-vault-view"
      className="flex-1 flex flex-col h-full bg-[color:var(--app-bg)] text-[color:var(--c-E0E0E0)] overflow-y-auto font-serif selection:bg-[color:var(--c-D4AF37)] selection:text-[color:var(--on-accent)]"
    >
      {/* Vault Header Bar */}
      <header className="border-b border-[color:var(--c-222222)] bg-[color:var(--c-090806)]/95 backdrop-blur-xs px-6 sm:px-10 py-5 shrink-0 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-sm bg-[color:var(--c-1A160C)] border border-[color:var(--c-423315)] flex items-center justify-center text-[color:var(--c-D4AF37)] shadow-xs">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="flex items-center gap-2.5">
              <h1 className="text-xl sm:text-2xl font-light tracking-wide text-[color:var(--c-F0F0F0)]">
                Private Hidden Vault
              </h1>
              <span className="px-2 py-0.5 rounded-xs bg-[color:var(--c-16140D)] border border-[color:var(--c-352D17)] text-[color:var(--c-D4AF37)] font-mono text-[10px] uppercase tracking-widest font-semibold flex items-center gap-1">
                <Unlock className="w-3 h-3" />
                <span>Unlocked</span>
              </span>
            </div>
            <p className="text-xs font-sans text-[color:var(--c-777777)] mt-0.5">
              Protected by your private PIN • Isolated from public journal view
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div className="flex flex-wrap items-center gap-2.5 font-sans">
          <button
            id="vault-create-hidden-entry-btn"
            onClick={onNewHiddenEntry}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-sm bg-[color:var(--c-D4AF37)] hover:bg-[color:var(--c-E5C158)] text-[color:var(--on-accent)] font-bold text-xs uppercase tracking-wider transition-all cursor-pointer shadow-xs active:scale-98"
          >
            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
            <span>New Hidden Entry</span>
          </button>

          <button
            id="vault-change-pin-btn"
            onClick={onChangePin}
            className="flex items-center gap-1.5 px-3 py-2 rounded-sm border border-[color:var(--c-2B2B2B)] bg-[color:var(--c-111111)] hover:border-[color:var(--c-D4AF37)] hover:text-[color:var(--c-D4AF37)] text-xs text-[color:var(--c-AAAAAA)] uppercase tracking-wider transition-colors cursor-pointer"
            title="Change Vault PIN"
          >
            <KeyRound className="w-3.5 h-3.5 text-[color:var(--c-D4AF37)]" />
            <span className="hidden sm:inline">Change PIN</span>
          </button>

          <button
            id="vault-lock-btn"
            onClick={onLockVault}
            className="flex items-center gap-1.5 px-3.5 py-2 rounded-sm border border-[color:var(--c-442222)] bg-[color:var(--c-1A0F0F)] hover:bg-[color:var(--c-2A1515)] text-[color:var(--danger-text)] font-medium text-xs uppercase tracking-wider transition-all cursor-pointer shadow-xs active:scale-98"
            title="Lock Vault immediately"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Vault</span>
          </button>
        </div>
      </header>

      {/* Action Notification Banner */}
      {actionMessage && (
        <div className="bg-[color:var(--c-16140D)] border-b border-[color:var(--c-352D17)] px-6 sm:px-10 py-2.5 text-xs font-sans text-[color:var(--c-E5C158)] flex items-center justify-between shrink-0 animate-in fade-in duration-150">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[color:var(--c-D4AF37)]" />
            <span>{actionMessage}</span>
          </div>
          <button
            onClick={() => setActionMessage(null)}
            className="text-[color:var(--c-888888)] hover:text-[color:var(--c-FFFFFF)] p-0.5 cursor-pointer text-xs"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Main Vault Content */}
      <div className="p-6 sm:p-10 max-w-6xl w-full mx-auto space-y-6">
        {/* Search & Tag Filter Bar */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 p-3 rounded-sm bg-[color:var(--c-0C0C0C)] border border-[color:var(--c-222222)] font-sans">
          <div className="relative flex-1 flex items-center">
            <Search className="w-4 h-4 absolute left-3 text-[color:var(--c-666666)] pointer-events-none" />
            <input
              id="vault-search-input"
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search private reflections..."
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xs bg-[color:var(--c-141414)] border border-[color:var(--c-282828)] focus:border-[color:var(--c-D4AF37)] focus:outline-hidden text-[color:var(--c-FFFFFF)] placeholder-[color:var(--c-555555)] transition-all"
            />
          </div>

          {/* Quick Tag Pills */}
          {allTags.length > 0 && (
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 sm:pb-0">
              <span className="text-[10px] text-[color:var(--c-666666)] uppercase tracking-wider shrink-0 mr-1">
                Filter:
              </span>
              <button
                onClick={() => setSelectedTag(null)}
                className={`px-2 py-1 rounded-xs text-[11px] font-mono tracking-tight transition-all cursor-pointer shrink-0 ${
                  selectedTag === null
                    ? 'bg-[color:var(--c-D4AF37)] text-[color:var(--on-accent)] font-bold'
                    : 'bg-[color:var(--c-141414)] border border-[color:var(--c-282828)] text-[color:var(--c-888888)] hover:text-[color:var(--c-FFFFFF)]'
                }`}
              >
                All ({hiddenInteractions.length})
              </button>
              {allTags.map((tag) => (
                <button
                  key={tag}
                  onClick={() => setSelectedTag(selectedTag === tag ? null : tag)}
                  className={`px-2 py-1 rounded-xs text-[11px] font-mono tracking-tight transition-all cursor-pointer shrink-0 border ${
                    selectedTag === tag
                      ? 'bg-[color:var(--c-2A210D)] border-[color:var(--c-D4AF37)] text-[color:var(--c-E5C775)] font-bold'
                      : 'bg-[color:var(--c-141414)] border-[color:var(--c-282828)] text-[color:var(--c-888888)] hover:border-[color:var(--c-D4AF37)]'
                  }`}
                >
                  #{tag}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Hidden Entries List */}
        {filteredEntries.length === 0 ? (
          <div className="py-16 text-center space-y-4 rounded-sm bg-[color:var(--c-0A0A0A)] border border-[color:var(--c-1F1F1F)] p-8">
            <div className="w-12 h-12 rounded-full bg-[color:var(--c-16140E)] border border-[color:var(--c-352D17)] mx-auto flex items-center justify-center text-[color:var(--c-D4AF37)]">
              <Lock className="w-6 h-6" />
            </div>
            <div className="max-w-md mx-auto space-y-2">
              <h3 className="text-base font-serif text-[color:var(--c-CCCCCC)]">
                {hiddenInteractions.length === 0
                  ? 'Your Hidden Vault is Empty'
                  : 'No Matching Hidden Reflections Found'}
              </h3>
              <p className="text-xs font-sans text-[color:var(--c-777777)] leading-relaxed">
                {hiddenInteractions.length === 0
                  ? 'You can hide any journal entry from the editor by clicking the "Hide in Vault" lock button in the top action bar, or compose a private entry directly here.'
                  : 'Try clearing your search query or tag filter.'}
              </p>
            </div>
            {hiddenInteractions.length === 0 && (
              <button
                onClick={onNewHiddenEntry}
                className="inline-flex items-center gap-2 px-4 py-2 rounded-sm bg-[color:var(--c-D4AF37)] text-[color:var(--on-accent)] font-sans font-bold text-xs uppercase tracking-wider hover:bg-[color:var(--c-E5C158)] transition-colors cursor-pointer shadow-xs active:scale-98"
              >
                <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                <span>Create First Hidden Reflection</span>
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-sans">
            {filteredEntries.map((entry) => {
              const mood = entry.mood;
              const moodStyle = mood ? getMoodColor(mood) : null;
              return (
                <div
                  key={entry.id}
                  onClick={() => onSelectEntry(entry)}
                  className="p-5 rounded-sm bg-[color:var(--c-0B0B0B)] border border-[color:var(--c-242424)] hover:border-[color:var(--c-D4AF37)] hover:bg-[color:var(--c-0E0E0E)] transition-all cursor-pointer group flex flex-col justify-between space-y-3 relative"
                >
                  <div className="space-y-2">
                    {/* Top Row: Date & Mood */}
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-mono text-[color:var(--c-666666)]">
                        {formatDate(entry.createdAt)}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <span className="px-1.5 py-0.2 rounded-xs bg-[color:var(--c-1C160B)] border border-[color:var(--c-3E3014)] text-[color:var(--c-D4AF37)] text-[9px] font-mono uppercase tracking-wider flex items-center gap-1">
                          <Lock className="w-2.5 h-2.5" />
                          <span>Hidden</span>
                        </span>
                        {mood && moodStyle && (
                          <span
                            className={`px-1.5 py-0.2 rounded-xs text-[9px] font-mono uppercase tracking-wider border ${moodStyle.bg} ${moodStyle.border} ${moodStyle.text}`}
                          >
                            {mood}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Entry Title */}
                    <h3 className="text-base font-serif font-normal text-[color:var(--c-F0F0F0)] group-hover:text-[color:var(--c-D4AF37)] transition-colors line-clamp-1">
                      {entry.title}
                    </h3>

                    {/* Summary or Message Snippet */}
                    {entry.summary ? (
                      <p className="text-xs text-[color:var(--c-888888)] font-serif line-clamp-3 leading-relaxed">
                        {getSnippet(entry.summary, 140)}
                      </p>
                    ) : (
                      <p className="text-xs text-[color:var(--c-666666)] font-serif italic line-clamp-2">
                        {entry.messages[0] ? getSnippet(entry.messages[0].content, 120) : 'Private reflection'}
                      </p>
                    )}

                    {/* Tags */}
                    {Array.isArray(entry.tags) && entry.tags.length > 0 && (
                      <div className="flex flex-wrap gap-1 pt-1">
                        {entry.tags.map((tag) => (
                          <span
                            key={tag}
                            className="px-1.5 py-0.2 rounded-xs bg-[color:var(--c-16140D)] border border-[color:var(--c-2E2511)] text-[color:var(--c-B89B4A)] text-[9px] font-mono"
                          >
                            #{tag}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Bottom Action Strip */}
                  <div className="pt-3 border-t border-[color:var(--c-1C1C1C)] flex items-center justify-between text-xs">
                    <span className="text-[10px] font-mono text-[color:var(--c-555555)]">
                      {entry.messages.length} message{entry.messages.length > 1 ? 's' : ''}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        id={`unhide-entry-btn-${entry.id}`}
                        onClick={(e) => handleUnhide(entry, e)}
                        className="px-2 py-1 rounded-xs border border-[color:var(--c-2B2B2B)] hover:border-[color:var(--c-D4AF37)] bg-[color:var(--c-141414)] hover:bg-[color:var(--c-1C180E)] text-[10px] font-sans text-[color:var(--c-AAAAAA)] hover:text-[color:var(--c-D4AF37)] transition-colors cursor-pointer flex items-center gap-1"
                        title="Move back to main journal"
                      >
                        <Eye className="w-3 h-3" />
                        <span>Unhide</span>
                      </button>

                      <button
                        type="button"
                        id={`delete-hidden-entry-btn-${entry.id}`}
                        onClick={(e) => handleDelete(entry, e)}
                        className="p-1 rounded-xs text-[color:var(--c-555555)] hover:text-[color:var(--danger-text)] hover:bg-[color:var(--c-261313)] transition-colors cursor-pointer"
                        title="Delete permanently"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>

                      <span className="text-xs font-medium text-[color:var(--c-D4AF37)] group-hover:translate-x-0.5 transition-transform flex items-center gap-0.5 pl-1">
                        <span>Open</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {/* Security Reassurance Footer */}
        <footer className="pt-8 border-t border-[color:var(--c-1C1C1C)] flex flex-wrap items-center justify-between gap-3 text-[11px] font-mono text-[color:var(--c-555555)]">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[color:var(--c-D4AF37)]" />
            <span>Cryptographic Vault Protection • Auto-locks upon tab refresh or sign-out</span>
          </div>
          <button
            onClick={onBackToJournal}
            className="text-[color:var(--c-888888)] hover:text-[color:var(--c-D4AF37)] transition-colors flex items-center gap-1 cursor-pointer font-sans text-xs"
          >
            <ArrowLeft className="w-3 h-3" />
            <span>Return to Main Journal</span>
          </button>
        </footer>
      </div>
    </main>
  );
};
