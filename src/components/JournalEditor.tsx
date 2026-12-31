import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { JournalInteraction, ChatMessage, VaultSecuritySettings } from '../types';
import { formatDate, formatTimeOnly, sanitizeTag } from '../utils/helpers';
import { getMoodColor } from '../utils/moodAnalytics';
import { auth } from '../firebase';
import { exportSingleEntry } from '../utils/exportService';
import { VaultPinModal } from './VaultPinModal';
import {
  Sparkles,
  Send,
  Lightbulb,
  FileText,
  RotateCcw,
  RefreshCw,
  Cpu,
  AlertCircle,
  Clock,
  BookMarked,
  Calendar,
  Tag,
  Plus,
  X,
  Hash,
  TrendingUp,
  Smile,
  Lock,
  Unlock,
  ShieldCheck, ChevronDown, Download, FileDown, Pencil } from 'lucide-react';

interface JournalEditorProps {
  interaction: JournalInteraction;
  onUpdateInteraction: (updated: JournalInteraction) => Promise<void>;
  userId: string;
  hasVaultPin?: boolean;
  vaultSecurity?: VaultSecuritySettings | null;
  onVaultSecurityUpdated?: (sec: VaultSecuritySettings) => void;
  onNotify?: (message: string) => void;
  onOpenVault?: () => void;
}

// Fixed prompts for the Summarize / Brainstorm actions. The reply hints below compare against them.
const SUMMARY_PROMPT =
  'Please analyze this entire session and generate a structured executive summary with Core Essence, Key Themes, and Actionable Prompts.';
const BRAINSTORM_PROMPT =
  'Based on what I have written so far, brainstorm 3 creative angles, perspectives, or constructive paths forward.';

type PinPurpose = { kind: 'hide' } | { kind: 'export'; format: 'pdf' | 'doc' };

export const JournalEditor: React.FC<JournalEditorProps> = ({
  interaction,
  onUpdateInteraction,
  userId,
  hasVaultPin = false,
  vaultSecurity = null,
  onVaultSecurityUpdated,
  onNotify,
  onOpenVault,
}) => {
  const [inputText, setInputText] = useState('');
  const [loading, setLoading] = useState(false);
  const [saveStatus, setSaveStatus] = useState<'saved' | 'saving' | 'error'>('saved');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [sessionFeedback, setSessionFeedback] = useState<string | null>(null);
  const [tagInput, setTagInput] = useState('');
  const [tagError, setTagError] = useState<string | null>(null);
  const [tagsOpen, setTagsOpen] = useState(false);
  const messagesEndRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);

  const [pinPrompt, setPinPrompt] = useState<PinPurpose | null>(null);
  const [hintDismissedFor, setHintDismissedFor] = useState<string | null>(null);
  const [editingTitle, setEditingTitle] = useState(false);
  const [titleDraft, setTitleDraft] = useState('');
  const titleInputRef = useRef<HTMLInputElement>(null);

  const [exportOpen, setExportOpen] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [aiMenuOpen, setAiMenuOpen] = useState(false);
  const exportMenuRef = useRef<HTMLDivElement>(null);
  const aiMenuRef = useRef<HTMLDivElement>(null);

  // Close the small floating menus when clicking / tapping outside them
  useEffect(() => {
    if (!exportOpen && !aiMenuOpen) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      const target = e.target as Node;
      if (exportOpen && exportMenuRef.current && !exportMenuRef.current.contains(target)) setExportOpen(false);
      if (aiMenuOpen && aiMenuRef.current && !aiMenuRef.current.contains(target)) setAiMenuOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [exportOpen, aiMenuOpen]);

  // Auto-grow the composer: one line by default, expands as you type
  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }, [inputText]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [interaction.messages, loading]);

  const handleSendMessage = async (customPrompt?: string, modeOverride?: 'reflect' | 'summarize' | 'brainstorm') => {
    const promptToSend = (customPrompt || inputText).trim();
    if (!promptToSend || loading) return;

    setLoading(true);
    setErrorMessage(null);
    setSaveStatus('saving');

    const currentMode = modeOverride || interaction.mode;

    // Create user chat message
    const userMsg: ChatMessage = {
      id: 'msg_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
      role: 'user',
      content: promptToSend,
      createdAt: Date.now(),
    };

    const updatedMessages = [...interaction.messages, userMsg];

    // Compute title if untitled
    let updatedTitle = interaction.title;
    if (interaction.title === 'New Reflection' || interaction.title === 'Untitled Entry') {
      const firstLine = promptToSend.split('\n')[0].replace(/[^a-zA-Z0-9\s.,?!]/g, '').trim();
      updatedTitle = firstLine.slice(0, 45) || 'Reflection ' + new Date().toLocaleDateString();
    }

    const preliminaryInteraction: JournalInteraction = {
      ...interaction,
      title: updatedTitle,
      mode: currentMode,
      messages: updatedMessages,
      updatedAt: Date.now(),
    };

    // Immediate optimistic local update
    try {
      await onUpdateInteraction(preliminaryInteraction);
    } catch (err) {
      console.warn('Optimistic save warning:', err);
    }

    if (!customPrompt) {
      setInputText('');
    }

    // Call server Gemini API proxy endpoint
    try {
      const response = await fetch('/api/gemini/reflect', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${await auth.getIdToken()}`,
        },
        body: JSON.stringify({
          prompt: promptToSend,
          history: interaction.messages.map((m) => ({ role: m.role, content: m.content })),
          mode: currentMode,
        }),
      });

      const data = await response.json();

      if (!response.ok || !data.success) {
        throw new Error(data.error || 'Failed to generate response from Gemini API.');
      }

      const geminiMsg: ChatMessage = {
        id: 'msg_gemini_' + Date.now() + '_' + Math.random().toString(36).substring(2, 6),
        role: 'model',
        content: data.text,
        createdAt: Date.now(),
        modelUsed: data.modelUsed || 'gemini-3.6-flash',
      };

      const finalInteraction: JournalInteraction = {
        ...preliminaryInteraction,
        summary: currentMode === 'summarize' ? data.text : (preliminaryInteraction.summary || undefined),
        mood: (currentMode === 'summarize' && data.mood) ? data.mood : (preliminaryInteraction.mood || undefined),
        messages: [...updatedMessages, geminiMsg],
        updatedAt: Date.now(),
      };

      if (currentMode === 'summarize' && data.mood) {
        setSessionFeedback(`Summary generated • Inferred emotional mood: "${data.mood}"`);
        setTimeout(() => setSessionFeedback(null), 6000);
      }

      await onUpdateInteraction(finalInteraction);
      setSaveStatus('saved');
    } catch (err: any) {
      console.error('Gemini call error:', err);
      setSaveStatus('error');
      setErrorMessage(err.message || 'Error communicating with Gemini service.');
    } finally {
      setLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  const handleTitleChange = async (newTitle: string) => {
    const updated = { ...interaction, title: newTitle, updatedAt: Date.now() };
    await onUpdateInteraction(updated);
  };

  const startTitleEdit = () => {
    setTitleDraft(interaction.title);
    setEditingTitle(true);
    setTimeout(() => {
      titleInputRef.current?.focus();
      titleInputRef.current?.select();
    }, 0);
  };

  const commitTitleEdit = async () => {
    if (!editingTitle) return;
    setEditingTitle(false);
    const next = titleDraft.trim().slice(0, 120);
    if (next && next !== interaction.title) {
      await handleTitleChange(next);
    }
  };

  const handleSummarizeSession = () => {
    if (interaction.messages.length === 0) return;
    handleSendMessage(SUMMARY_PROMPT, 'summarize');
  };

  const handleBrainstormIdeas = () => {
    handleSendMessage(BRAINSTORM_PROMPT, 'brainstorm');
  };

  const suggestedTags = ['insight', 'strategy', 'gratitude', 'decision', 'focus', 'ideas', 'personal', 'creative'];

  const handleAddTag = async (candidateTag?: string) => {
    const raw = candidateTag !== undefined ? candidateTag : tagInput;
    const clean = sanitizeTag(raw);

    if (!clean) {
      setTagError('Please enter a valid tag (alphanumeric, hyphens).');
      setTimeout(() => setTagError(null), 3500);
      return;
    }

    const currentTags = Array.isArray(interaction.tags) ? interaction.tags : [];

    if (currentTags.length >= 15) {
      setTagError('Max 15 tags reached for this reflection.');
      setTimeout(() => setTagError(null), 3500);
      return;
    }

    if (currentTags.some((t) => t.toLowerCase() === clean.toLowerCase())) {
      setTagError(`Tag #${clean} is already added.`);
      setTimeout(() => setTagError(null), 3500);
      return;
    }

    const updatedTags = [...currentTags, clean];
    const updated: JournalInteraction = {
      ...interaction,
      tags: updatedTags,
      updatedAt: Date.now(),
    };

    setTagInput('');
    setTagError(null);
    setSaveStatus('saving');
    try {
      await onUpdateInteraction(updated);
      setSaveStatus('saved');
    } catch (err: any) {
      setSaveStatus('error');
      setTagError('Failed to save tag to entry.');
      setTimeout(() => setTagError(null), 4000);
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    const currentTags = Array.isArray(interaction.tags) ? interaction.tags : [];
    const updatedTags = currentTags.filter((t) => t.toLowerCase() !== tagToRemove.toLowerCase());

    const updated: JournalInteraction = {
      ...interaction,
      tags: updatedTags,
      updatedAt: Date.now(),
    };

    setSaveStatus('saving');
    try {
      await onUpdateInteraction(updated);
      setSaveStatus('saved');
    } catch (err: any) {
      setSaveStatus('error');
    }
  };

  const handleClearAllTags = async () => {
    if (!interaction.tags || interaction.tags.length === 0) return;
    const updated: JournalInteraction = {
      ...interaction,
      tags: [],
      updatedAt: Date.now(),
    };

    setSaveStatus('saving');
    try {
      await onUpdateInteraction(updated);
      setSaveStatus('saved');
    } catch (err: any) {
      setSaveStatus('error');
    }
  };

  const runExport = async (format: 'pdf' | 'doc') => {
    setExporting(true);
    setErrorMessage(null);
    try {
      await exportSingleEntry(interaction, format);
      setSessionFeedback(`Exported as ${format === 'pdf' ? 'PDF' : 'Word document'}.`);
      setTimeout(() => setSessionFeedback(null), 3500);
    } catch (err: any) {
      setErrorMessage(err?.message || 'Export failed. Please try again.');
    } finally {
      setExporting(false);
    }
  };

  const handleExportEntry = (format: 'pdf' | 'doc') => {
    setExportOpen(false);
    if (interaction.messages.length === 0) {
      setErrorMessage('Write something first. There is nothing to export yet.');
      return;
    }
    // Entries kept in the vault need the PIN again before they can leave the app as a file
    if (interaction.isHidden && hasVaultPin) {
      setPinPrompt({ kind: 'export', format });
      return;
    }
    void runExport(format);
  };

  const performHide = async () => {
    const updated: JournalInteraction = {
      ...interaction,
      isHidden: true,
      updatedAt: Date.now(),
    };
    setSaveStatus('saving');
    try {
      await onUpdateInteraction(updated);
      setSaveStatus('saved');
      onNotify?.('Moved to vault');
    } catch {
      setSaveStatus('error');
    }
  };

  const handleToggleVaultHidden = async () => {
    if (!interaction.isHidden) {
      // Hiding always needs the PIN (or setting one up the first time)
      setPinPrompt({ kind: 'hide' });
      return;
    }

    // Unhiding: the vault is already open, so no PIN is needed
    const updated: JournalInteraction = {
      ...interaction,
      isHidden: false,
      updatedAt: Date.now(),
    };
    setSaveStatus('saving');
    try {
      await onUpdateInteraction(updated);
      setSaveStatus('saved');
      onNotify?.('Restored to your main journal');
    } catch {
      setSaveStatus('error');
    }
  };

  const handlePinPromptSuccess = () => {
    const purpose = pinPrompt;
    if (!purpose) return;
    if (purpose.kind === 'hide') void performHide();
    else void runExport(purpose.format);
  };

  // Gentle reminder under the latest Gemini reply (reappears after every new reply)
  const lastMessage = interaction.messages[interaction.messages.length - 1];
  const previousMessage = interaction.messages[interaction.messages.length - 2];
  const lastWasSummary = previousMessage?.role === 'user' && previousMessage.content === SUMMARY_PROMPT;
  const lastWasBrainstorm = previousMessage?.role === 'user' && previousMessage.content === BRAINSTORM_PROMPT;
  const showNextStepHint =
    !loading && lastMessage?.role === 'model' && hintDismissedFor !== lastMessage.id;
  const hintShowSummarize = !lastWasSummary;
  const hintShowBrainstorm = !lastWasBrainstorm;
  const hintText = lastWasSummary
    ? 'Brainstorm ideas from this summary?'
    : lastWasBrainstorm
    ? interaction.mood
      ? 'Summarize again to refresh your mood trend?'
      : 'Summarize to analyze your mood trend?'
    : interaction.mood
    ? 'Summarize again to refresh your mood trend, or brainstorm ideas?'
    : 'Summarize to analyze your mood trend, or brainstorm ideas?';

  return (
    <main className="flex-1 flex flex-col h-full bg-[color:var(--app-bg)] text-[color:var(--c-E0E0E0)] overflow-hidden font-serif">
      {/* Top Session Bar */}
      <div className="h-14 sm:h-16 border-b border-[color:var(--c-222222)] bg-[color:var(--c-080808)]/95 backdrop-blur-xs px-3 sm:px-6 lg:px-8 flex items-center justify-between gap-2 shrink-0">
        {/* Left: Title and start date / time */}
        <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
          <BookMarked className="w-4 h-4 text-[color:var(--c-D4AF37)] shrink-0 hidden sm:block" />
          <input
            id="interaction-title-input"
            ref={titleInputRef}
            type="text"
            value={editingTitle ? titleDraft : interaction.title}
            readOnly={!editingTitle}
            size={Math.min(Math.max((editingTitle ? titleDraft : interaction.title).length + 1, 8), 30)}
            onChange={(e) => setTitleDraft(e.target.value)}
            onBlur={commitTitleEdit}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                (e.target as HTMLInputElement).blur();
              } else if (e.key === 'Escape') {
                setEditingTitle(false);
              }
            }}
            placeholder="Title..."
            className={`text-sm sm:text-base font-light font-serif text-[color:var(--c-E0E0E0)] bg-transparent border-b px-1 py-0.5 transition-all truncate max-w-[7rem] sm:max-w-[18rem] min-w-0 shrink placeholder-[color:var(--c-555555)] focus:outline-hidden ${
              editingTitle ? 'border-[color:var(--c-D4AF37)]' : 'border-transparent cursor-default'
            }`}
          />
          <button
            id="edit-title-btn"
            type="button"
            onClick={startTitleEdit}
            aria-label="Edit title"
            title="Edit title"
            className="shrink-0 p-1 -ml-1 rounded-xs text-[color:var(--c-666666)] hover:text-[color:var(--c-BBBBBB)] transition-colors cursor-pointer"
          >
            <Pencil className="w-3.5 h-3.5" />
          </button>
          {interaction.isHidden && (
            <span
              id="editor-hidden-vault-badge"
              className="hidden sm:flex px-2 py-0.5 rounded-xs bg-[color:var(--c-1C160B)] border border-[color:var(--c-423315)] text-[color:var(--c-D4AF37)] text-[10px] font-mono uppercase tracking-wider font-semibold items-center gap-1 shrink-0 whitespace-nowrap"
              title="This reflection is hidden in your PIN-protected vault"
            >
              <Lock className="w-2.5 h-2.5" />
              <span>Vault</span>
            </span>
          )}
          <div className="flex flex-col leading-tight shrink-0 font-mono text-[10px] sm:text-[11px] text-[color:var(--c-777777)] whitespace-nowrap">
            <span>
              {new Date(interaction.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
            </span>
            <span className="text-[color:var(--c-555555)]">{formatTimeOnly(interaction.createdAt)}</span>
          </div>
        </div>

        {/* Right: Action controls */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 font-sans">
          {saveStatus === 'saving' && (
            <div className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[color:var(--c-888888)] font-mono uppercase tracking-wider whitespace-nowrap shrink-0 mr-1">
              <RefreshCw className="w-3 h-3 animate-spin text-[color:var(--c-D4AF37)]" />
              <span>Saving</span>
            </div>
          )}
          {saveStatus === 'error' && (
            <div className="inline-flex items-center gap-1 text-[11px] text-[color:var(--danger-text)] font-mono uppercase tracking-wider whitespace-nowrap shrink-0 mr-1">
              <AlertCircle className="w-3.5 h-3.5 text-[color:var(--danger-text)]" />
              <span className="hidden sm:inline">Save Alert</span>
            </div>
          )}

          {/* Hide / Unhide in Vault (icon only) */}
          <button
            id="session-toggle-vault-btn"
            onClick={handleToggleVaultHidden}
            disabled={interaction.messages.length === 0}
            className={`w-8 h-8 inline-flex items-center justify-center rounded-xs border transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:pointer-events-none ${
              interaction.isHidden
                ? 'border-[color:var(--warn)] bg-[color:var(--warn-bg)]'
                : 'border-[color:var(--warn-border)] bg-[color:var(--c-14110A)] hover:border-[color:var(--warn)]'
            }`}
            title={interaction.isHidden ? 'In vault. Click to unhide and restore to main journal' : 'Hide inside PIN-protected vault'}
            aria-label={interaction.isHidden ? 'Unhide from vault' : 'Hide in vault'}
          >
            <Lock className="w-4 h-4 text-[color:var(--warn)]" />
          </button>

          {/* Desktop: Summarize & Brainstorm with labels */}
          <div className="hidden sm:flex items-center rounded-xs border border-[color:var(--c-262626)] bg-[color:var(--c-101010)] p-0.5 shrink-0">
            <button
              id="session-summarize-btn"
              onClick={handleSummarizeSession}
              disabled={loading || interaction.messages.length === 0}
              className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-xs text-xs font-sans tracking-wide text-[color:var(--c-CCCCCC)] hover:text-[color:var(--c-FFFFFF)] hover:bg-[color:var(--c-1A1A1A)] transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[color:var(--c-CCCCCC)] cursor-pointer whitespace-nowrap shrink-0"
              title="Generate structured summary"
            >
              <FileText className="w-3.5 h-3.5 text-[color:var(--c-D4AF37)]" />
              <span>Summarize</span>
            </button>
            <div className="h-3.5 w-px bg-[color:var(--c-262626)]" />
            <button
              id="session-brainstorm-btn"
              onClick={handleBrainstormIdeas}
              disabled={loading || interaction.messages.length === 0}
              className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-xs text-xs font-sans tracking-wide text-[color:var(--c-CCCCCC)] hover:text-[color:var(--c-FFFFFF)] hover:bg-[color:var(--c-1A1A1A)] transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[color:var(--c-CCCCCC)] cursor-pointer whitespace-nowrap shrink-0"
              title="Brainstorm actionable ideas"
            >
              <Lightbulb className="w-3.5 h-3.5 text-[color:var(--c-D4AF37)]" />
              <span>Brainstorm</span>
            </button>
          </div>

          {/* Mobile: one icon that pops up the two AI tools (icons only) */}
          <div className="relative sm:hidden shrink-0" ref={aiMenuRef}>
            <button
              id="session-ai-menu-btn"
              type="button"
              onClick={() => setAiMenuOpen((o) => !o)}
              aria-expanded={aiMenuOpen}
              aria-label="AI tools: summarize or brainstorm"
              title="Summarize or brainstorm"
              className="w-8 h-8 inline-flex items-center justify-center rounded-xs border border-[color:var(--c-262626)] bg-[color:var(--c-101010)] text-[color:var(--c-D4AF37)] cursor-pointer"
            >
              <Sparkles className="w-4 h-4" />
            </button>
            {aiMenuOpen && (
              <div className="absolute right-0 top-full mt-2 z-50 flex items-center gap-1 rounded-sm border border-[color:var(--c-2B2B2B)] bg-[color:var(--c-0D0D0D)] p-1 shadow-2xl">
                <button
                  type="button"
                  onClick={() => {
                    setAiMenuOpen(false);
                    handleSummarizeSession();
                  }}
                  disabled={loading || interaction.messages.length === 0}
                  aria-label="Summarize"
                  title="Summarize"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-xs text-[color:var(--c-D4AF37)] hover:bg-[color:var(--c-1A1A1A)] disabled:opacity-30 cursor-pointer"
                >
                  <FileText className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAiMenuOpen(false);
                    handleBrainstormIdeas();
                  }}
                  disabled={loading || interaction.messages.length === 0}
                  aria-label="Brainstorm"
                  title="Brainstorm"
                  className="w-10 h-10 inline-flex items-center justify-center rounded-xs text-[color:var(--c-D4AF37)] hover:bg-[color:var(--c-1A1A1A)] disabled:opacity-30 cursor-pointer"
                >
                  <Lightbulb className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          {/* Export this entry (icon opens a small PDF / Word menu) */}
          <div className="relative shrink-0" ref={exportMenuRef}>
            <button
              id="session-export-btn"
              type="button"
              onClick={() => setExportOpen((o) => !o)}
              disabled={exporting}
              aria-expanded={exportOpen}
              aria-label="Export this reflection"
              title="Export this reflection"
              className="w-8 h-8 inline-flex items-center justify-center rounded-xs border border-[color:var(--c-262626)] bg-[color:var(--c-101010)] hover:border-[color:var(--c-D4AF37)] text-[color:var(--c-D4AF37)] transition-colors cursor-pointer disabled:opacity-50"
            >
              {exporting ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Download className="w-4 h-4" />}
            </button>
            {exportOpen && (
              <div className="absolute right-0 top-full mt-2 z-50 w-40 rounded-sm border border-[color:var(--c-2B2B2B)] bg-[color:var(--c-0D0D0D)] p-1 shadow-2xl font-sans">
                <button
                  id="session-export-pdf-btn"
                  type="button"
                  onClick={() => handleExportEntry('pdf')}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xs text-xs text-[color:var(--c-E0E0E0)] hover:bg-[color:var(--c-1A1A1A)] hover:text-[color:var(--c-D4AF37)] cursor-pointer text-left"
                >
                  <FileDown className="w-3.5 h-3.5 text-[color:var(--c-D4AF37)]" />
                  <span>PDF</span>
                </button>
                <button
                  id="session-export-doc-btn"
                  type="button"
                  onClick={() => handleExportEntry('doc')}
                  className="w-full flex items-center gap-2 px-3 py-2 rounded-xs text-xs text-[color:var(--c-E0E0E0)] hover:bg-[color:var(--c-1A1A1A)] hover:text-[color:var(--c-D4AF37)] cursor-pointer text-left"
                >
                  <FileText className="w-3.5 h-3.5 text-[color:var(--c-D4AF37)]" />
                  <span>Word (.doc)</span>
                </button>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Session Feedback Banner */}
      {sessionFeedback && (
        <div className="bg-[color:var(--c-16140D)] border-b border-[color:var(--c-352D17)] px-6 sm:px-8 py-2 text-xs font-sans text-[color:var(--c-E5C158)] flex items-center justify-between shrink-0 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[color:var(--c-D4AF37)]" />
            <span>{sessionFeedback}</span>
          </div>
          <button
            onClick={() => setSessionFeedback(null)}
            className="text-[color:var(--c-888888)] hover:text-[color:var(--c-FFFFFF)] p-0.5 cursor-pointer"
            title="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Custom Tag & Mood Management Bar */}
      <div className="border-b border-[color:var(--c-1C1C1C)] bg-[color:var(--c-0A0A0A)] px-3 sm:px-8 py-2 font-sans flex flex-col gap-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Active Tags & Add Tag Field */}
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <button
              type="button"
              id="tags-toggle-btn"
              onClick={() => setTagsOpen((o) => !o)}
              aria-expanded={tagsOpen}
              title={tagsOpen ? 'Hide tags' : 'Show tags'}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xs border border-[color:var(--c-2B2B2B)] hover:border-[color:var(--c-D4AF37)] bg-[color:var(--c-121212)] text-[color:var(--c-D4AF37)] shrink-0 font-medium text-xs cursor-pointer transition-colors"
            >
              <Tag className="w-3.5 h-3.5" />
              <span className="text-[11px] uppercase tracking-wider text-[color:var(--c-999999)]">Tags</span>
              <span className="text-[10px] font-mono text-[color:var(--c-666666)]">{interaction.tags?.length || 0}/15</span>
              <ChevronDown className={`w-3 h-3 text-[color:var(--c-888888)] transition-transform ${tagsOpen ? 'rotate-180' : ''}`} />
            </button>

            <div className={tagsOpen ? 'contents' : 'hidden'}>
            {/* Existing Tag Chips */}
            {Array.isArray(interaction.tags) && interaction.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs bg-[color:var(--c-16140E)] border border-[color:var(--c-352C16)] text-[color:var(--c-E5C775)] text-[11px] font-mono tracking-tight group transition-all"
              >
                <span className="text-[color:var(--c-887030)]">#</span>
                <span>{tag}</span>
                <button
                  type="button"
                  id={`remove-tag-btn-${tag}`}
                  onClick={() => handleRemoveTag(tag)}
                  className="text-[color:var(--c-887030)] hover:text-[color:var(--danger-text)] p-0.5 rounded-xs transition-colors cursor-pointer"
                  title={`Remove #${tag}`}
                  aria-label={`Remove #${tag}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            {(!interaction.tags || interaction.tags.length === 0) && (
              <span className="text-[11px] text-[color:var(--c-555555)] italic mr-1">
                No tags yet.
              </span>
            )}

            {/* Inline Add Tag Form */}
            <div className="flex items-center gap-1">
              <div className="relative flex items-center">
                <span className="absolute left-2 text-[color:var(--c-555555)] font-mono text-[11px]">#</span>
                <input
                  id="custom-tag-input"
                  type="text"
                  value={tagInput}
                  onChange={(e) => {
                    setTagInput(e.target.value);
                    if (tagError) setTagError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ',') {
                      e.preventDefault();
                      handleAddTag();
                    }
                  }}
                  placeholder="add custom tag..."
                  maxLength={30}
                  className="w-28 sm:w-36 pl-5 pr-2 py-1 text-xs font-mono rounded-xs bg-[color:var(--c-121212)] border border-[color:var(--c-2B2B2B)] focus:border-[color:var(--c-D4AF37)] focus:bg-[color:var(--c-161616)] focus:outline-hidden text-[color:var(--c-E0E0E0)] placeholder-[color:var(--c-555555)] transition-all"
                />
              </div>
              <button
                id="add-tag-submit-btn"
                type="button"
                onClick={() => handleAddTag()}
                disabled={!tagInput.trim()}
                className="px-2 py-1 rounded-xs bg-[color:var(--c-141414)] hover:bg-[color:var(--c-1F1C12)] border border-[color:var(--c-2B2B2B)] hover:border-[color:var(--c-D4AF37)] text-xs font-medium text-[color:var(--c-D4AF37)] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer flex items-center gap-1 shadow-xs active:scale-98"
                title="Add tag (or press Enter)"
              >
                <Plus className="w-3 h-3" />
                <span className="text-[11px]">Add</span>
              </button>
            </div>
            </div>
          </div>

          {/* Right Meta & Clear All Action */}
          <div className="flex items-center gap-3 shrink-0">
            {interaction.mood && (
              <div
                id="editor-active-mood-badge"
                className="flex items-center gap-1.5 px-2 py-0.5 rounded-xs border text-[10px] font-mono uppercase tracking-wider"
                style={{
                  backgroundColor: getMoodColor(interaction.mood).bgCss,
                  borderColor: getMoodColor(interaction.mood).hex,
                  color: getMoodColor(interaction.mood).textCss,
                }}
                title="Mood inferred server-side from executive summary"
              >
                <span
                  className="w-1.5 h-1.5 rounded-full"
                  style={{ backgroundColor: getMoodColor(interaction.mood).hex }}
                />
                <span>Mood: {interaction.mood}</span>
              </div>
            )}

            {tagsOpen && Array.isArray(interaction.tags) && interaction.tags.length >= 2 && (
              <button
                id="clear-all-tags-btn"
                type="button"
                onClick={handleClearAllTags}
                className="text-[10px] uppercase tracking-wider font-mono text-[color:var(--c-777777)] hover:text-[color:var(--danger-text)] transition-colors cursor-pointer"
                title="Remove all tags from this entry"
              >
                Clear all ({interaction.tags.length})
              </button>
            )}
          </div>
        </div>

        {/* Tag Feedback / Suggestions Sub-row */}
        <div className={`flex flex-wrap items-center gap-2 text-[11px] pt-0.5 ${tagsOpen || tagError ? '' : 'hidden'}`}>
          {tagError ? (
            <div id="tag-error-feedback" className="flex items-center gap-1.5 text-[color:var(--danger-text)] font-sans">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{tagError}</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 text-[color:var(--c-666666)]">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[color:var(--c-555555)]">Quick Add:</span>
              {suggestedTags
                .filter((s) => !interaction.tags?.some((t) => t.toLowerCase() === s.toLowerCase()))
                .slice(0, 6)
                .map((suggested) => (
                  <button
                    key={suggested}
                    type="button"
                    onClick={() => handleAddTag(suggested)}
                    className="px-1.5 py-0.5 rounded-xs bg-[color:var(--c-121212)] hover:bg-[color:var(--c-1A1812)] border border-[color:var(--c-222222)] hover:border-[color:var(--c-D4AF37)] text-[10px] font-mono text-[color:var(--c-888888)] hover:text-[color:var(--c-D4AF37)] transition-colors cursor-pointer"
                  >
                    +{suggested}
                  </button>
                ))}
            </div>
          )}
        </div>
      </div>

      {/* Error Banner */}
      {errorMessage && (
        <div className="bg-[color:var(--c-1F1111)] border-b border-[color:var(--danger-border)] px-8 py-3 flex items-center justify-between text-xs font-sans text-[color:var(--danger-text)]">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-[color:var(--danger-text)]" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-[color:var(--danger-text)] hover:text-[color:var(--danger-text)] font-sans uppercase text-[10px] tracking-wider cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Chat & Reflection Conversation Stream */}
      <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-8 space-y-7 max-w-4xl w-full mx-auto">
        {interaction.messages.length === 0 ? (
          <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center p-8 border border-[color:var(--c-222222)] rounded-sm bg-[color:var(--c-0D0D0D)]/50">
            <div className="w-12 h-12 rounded-sm bg-[color:var(--c-161616)] border border-[color:var(--c-333333)] flex items-center justify-center text-[color:var(--c-D4AF37)] mb-4 shadow-xs">
              <Sparkles className="w-6 h-6 text-[color:var(--c-D4AF37)]" />
            </div>
            <h3 className="text-xl font-light tracking-wide text-[color:var(--c-E0E0E0)] mb-2 font-serif">
              What moves your mind today?
            </h3>
            <p className="text-sm font-sans text-[color:var(--c-777777)] max-w-md mb-8 leading-relaxed font-light italic">
              Pour out raw thoughts, reflect on recent decisions, or confront creative dilemmas. Gemini 3.6 Flash will assist with constructive perspectives.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5 font-sans">
              <button
                onClick={() => setInputText('Today I realized something fundamental about how I respond to pressure: ')}
                className="px-3.5 py-2 rounded-sm border border-[color:var(--c-262626)] bg-[color:var(--c-141414)] hover:border-[color:var(--c-D4AF37)] hover:text-[color:var(--c-D4AF37)] text-xs text-[color:var(--c-888888)] transition-colors cursor-pointer"
              >
                &ldquo;Today I realized something fundamental about pressure...&rdquo;
              </button>
              <button
                onClick={() => setInputText('I am feeling blocked on a crucial creative direction: ')}
                className="px-3.5 py-2 rounded-sm border border-[color:var(--c-262626)] bg-[color:var(--c-141414)] hover:border-[color:var(--c-D4AF37)] hover:text-[color:var(--c-D4AF37)] text-xs text-[color:var(--c-888888)] transition-colors cursor-pointer"
              >
                &ldquo;Blocked on a crucial creative direction...&rdquo;
              </button>
            </div>
          </div>
        ) : (
          interaction.messages.map((msg) => {
            const isUser = msg.role === 'user';
            return (
              <div
                key={msg.id}
                className={`flex gap-4 items-start ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                {!isUser && (
                  <div className="w-8 h-8 rounded-sm bg-[color:var(--c-161616)] border border-[color:var(--c-333333)] text-[color:var(--c-D4AF37)] flex items-center justify-center shrink-0 mt-1">
                    <Sparkles className="w-4 h-4 text-[color:var(--c-D4AF37)]" />
                  </div>
                )}

                <div
                  className={`transition-all ${
                    isUser
                      ? 'max-w-[75%] bg-[color:var(--c-1A1A1A)] p-5 border border-[color:var(--c-333333)] rounded-sm text-sm leading-relaxed italic text-[color:var(--c-CCCCCC)] font-serif shadow-xs'
                      : 'max-w-[85%] border-l-2 border-[color:var(--c-D4AF37)] pl-6 py-2 text-[color:var(--c-AAAAAA)] bg-[color:var(--c-0D0D0D)]/40 rounded-r-sm'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-2 text-[10px] font-sans uppercase tracking-widest">
                    <span className={`font-medium ${isUser ? 'text-[color:var(--c-888888)]' : 'text-[color:var(--c-D4AF37)]'}`}>
                      {isUser ? 'Journal Reflection' : 'Gemini 3.6 Flash'}
                    </span>
                    <div className="flex items-center gap-1.5 text-[color:var(--c-555555)] font-mono">
                      <Clock className="w-3 h-3" />
                      <span>{formatDate(msg.createdAt).split('at')[1] || ''}</span>
                    </div>
                  </div>

                  {isUser ? (
                    <div className="text-sm whitespace-pre-wrap leading-relaxed font-serif font-light text-[color:var(--c-E0E0E0)]">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="text-sm leading-relaxed text-[color:var(--c-CCCCCC)] font-serif prose prose-invert max-w-none">
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    </div>
                  )}

                  {!isUser && showNextStepHint && msg.id === lastMessage?.id && (
                    <div
                      id="next-step-hint"
                      className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] italic text-[color:var(--warn)] font-sans"
                    >
                      <span>{hintText}</span>
                      <span className="not-italic inline-flex items-center gap-2.5">
                        {hintShowSummarize && (
                          <button
                            id="hint-summarize-btn"
                            type="button"
                            onClick={handleSummarizeSession}
                            className="underline underline-offset-2 decoration-[color:var(--warn-dim)] hover:text-[color:var(--warn-hover)] cursor-pointer"
                          >
                            Summarize
                          </button>
                        )}
                        {hintShowBrainstorm && (
                          <button
                            id="hint-brainstorm-btn"
                            type="button"
                            onClick={handleBrainstormIdeas}
                            className="underline underline-offset-2 decoration-[color:var(--warn-dim)] hover:text-[color:var(--warn-hover)] cursor-pointer"
                          >
                            Brainstorm
                          </button>
                        )}
                        <button
                          id="hint-dismiss-btn"
                          type="button"
                          onClick={() => setHintDismissedFor(msg.id)}
                          className="text-[color:var(--c-777777)] hover:text-[color:var(--c-AAAAAA)] cursor-pointer"
                        >
                          Not now
                        </button>
                      </span>
                    </div>
                  )}

                  {!isUser && msg.modelUsed && (
                    <div className="mt-3 pt-2.5 border-t border-[color:var(--c-1C1C1C)] flex items-center gap-2 text-[9px] text-[color:var(--c-666666)] font-sans uppercase tracking-widest">
                      <Cpu className="w-3 h-3 text-[color:var(--c-D4AF37)]" />
                      <span>Engine: {msg.modelUsed}</span>
                      <span className="text-[color:var(--c-333333)]">&bull;</span>
                      <span className="text-[color:var(--c-555555)]">Owner-Isolated Verification Active</span>
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="w-8 h-8 rounded-sm bg-[color:var(--c-222222)] border border-[color:var(--c-333333)] text-[color:var(--c-D4AF37)] flex items-center justify-center shrink-0 mt-1 font-bold text-xs font-sans">
                    U
                  </div>
                )}
              </div>
            );
          })
        )}

        {loading && (
          <div className="flex gap-4 items-start justify-start">
            <div className="w-8 h-8 rounded-sm bg-[color:var(--c-161616)] border border-[color:var(--c-333333)] text-[color:var(--c-D4AF37)] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[color:var(--c-D4AF37)] animate-pulse" />
            </div>
            <div className="max-w-[85%] border-l-2 border-[color:var(--c-D4AF37)] pl-6 py-3 text-[color:var(--c-888888)] bg-[color:var(--c-0D0D0D)]/40 rounded-r-sm flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-[color:var(--c-D4AF37)] animate-ping" />
              <span className="text-xs font-sans uppercase tracking-widest text-[color:var(--c-D4AF37)]">
                Synthesizing reflections with Gemini 3.6 Flash...
              </span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Composer Tray */}
      <div className="p-2 sm:p-4 bg-[color:var(--c-080808)] border-t border-[color:var(--c-222222)] shrink-0">
        <div className="max-w-4xl mx-auto">
          <div className="flex items-end gap-2 rounded-sm border border-[color:var(--c-2B2B2B)] focus-within:border-[color:var(--c-D4AF37)] transition-all bg-[color:var(--c-0D0D0D)] p-1.5 sm:p-2">
            <textarea
              id="reflection-composer-input"
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Inscribe your reflection or inquiry..."
              className="flex-1 min-w-0 bg-transparent px-2 py-1.5 text-sm text-[color:var(--c-E0E0E0)] placeholder-[color:var(--c-555555)] resize-none overflow-y-auto max-h-40 sm:max-h-56 focus:outline-hidden leading-relaxed font-serif"
            />
            <button
              id="reflection-send-btn"
              onClick={() => handleSendMessage()}
              disabled={loading || !inputText.trim()}
              aria-label="Send"
              title="Send"
              className="w-9 h-9 shrink-0 inline-flex items-center justify-center rounded-sm bg-[color:var(--c-D4AF37)] text-[color:var(--on-accent)] hover:bg-[color:var(--c-E5C158)] active:scale-95 transition-all disabled:opacity-40 cursor-pointer shadow-sm"
            >
              {loading ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            </button>
          </div>
        </div>
      </div>

      {pinPrompt && (
        <VaultPinModal
          isOpen={true}
          mode={hasVaultPin ? 'unlock' : 'setup'}
          userId={userId}
          securitySettings={vaultSecurity || { hasPin: false }}
          heading={pinPrompt.kind === 'hide' ? 'Confirm PIN to hide' : 'Confirm PIN to download'}
          subheading={
            pinPrompt.kind === 'hide'
              ? 'Enter your PIN to move this reflection to the vault'
              : 'Enter your PIN to download this vault reflection'
          }
          submitLabel={pinPrompt.kind === 'hide' ? 'Move to vault' : 'Download'}
          onSecurityUpdated={onVaultSecurityUpdated}
          onSuccess={handlePinPromptSuccess}
          onClose={() => setPinPrompt(null)}
        />
      )}
    </main>
  );
};
