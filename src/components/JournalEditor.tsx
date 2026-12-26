import React, { useState, useRef, useEffect } from 'react';
import ReactMarkdown from 'react-markdown';
import { JournalInteraction, ChatMessage } from '../types';
import { formatDate, sanitizeTag } from '../utils/helpers';
import { getMoodColor } from '../utils/moodAnalytics';
import { auth } from '../firebase';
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
  ShieldCheck, ChevronDown } from 'lucide-react';

interface JournalEditorProps {
  interaction: JournalInteraction;
  onUpdateInteraction: (updated: JournalInteraction) => Promise<void>;
  userId: string;
  onOpenCalendar?: () => void;
  onOpenAnalytics?: () => void;
  hasVaultPin?: boolean;
  onRequestPinSetup?: () => void;
  onOpenVault?: () => void;
}

export const JournalEditor: React.FC<JournalEditorProps> = ({
  interaction,
  onUpdateInteraction,
  userId,
  onOpenCalendar,
  onOpenAnalytics,
  hasVaultPin = false,
  onRequestPinSetup,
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

  const handleSummarizeSession = () => {
    if (interaction.messages.length === 0) return;
    handleSendMessage(
      'Please analyze this entire session and generate a structured executive summary with Core Essence, Key Themes, and Actionable Prompts.',
      'summarize'
    );
  };

  const handleBrainstormIdeas = () => {
    handleSendMessage(
      'Based on what I have written so far, brainstorm 3 creative angles, perspectives, or constructive paths forward.',
      'brainstorm'
    );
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

  const handleToggleVaultHidden = async () => {
    if (!interaction.isHidden && !hasVaultPin) {
      onRequestPinSetup?.();
      return;
    }

    const nextHidden = !interaction.isHidden;
    const updated: JournalInteraction = {
      ...interaction,
      isHidden: nextHidden,
      updatedAt: Date.now(),
    };

    setSaveStatus('saving');
    try {
      await onUpdateInteraction(updated);
      setSaveStatus('saved');
      setSessionFeedback(
        nextHidden
          ? 'Reflection locked inside your Private Hidden Vault.'
          : 'Reflection unhidden and restored to Main Journal.'
      );
      setTimeout(() => setSessionFeedback(null), 5000);
    } catch {
      setSaveStatus('error');
    }
  };

  return (
    <main className="flex-1 flex flex-col h-full bg-[#050505] text-[#E0E0E0] overflow-hidden font-serif">
      {/* Top Session Bar */}
      <div className="h-16 border-b border-[#222222] bg-[#080808]/95 backdrop-blur-xs px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 shrink-0">
        {/* Left: Identity, Title, & Meta */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1 mr-2 overflow-hidden">
          <BookMarked className="w-4 h-4 text-[#D4AF37] shrink-0" />
          <input
            id="interaction-title-input"
            type="text"
            value={interaction.title}
            onChange={(e) => handleTitleChange(e.target.value)}
            placeholder="Reflection Title..."
            className="text-base sm:text-lg font-light font-serif text-[#E0E0E0] bg-transparent border-b border-transparent hover:border-[#333333] focus:border-[#D4AF37] focus:outline-hidden px-1 py-0.5 transition-all truncate min-w-[100px] max-w-xs sm:max-w-sm placeholder-[#555555]"
          />
          {interaction.isHidden && (
            <span
              id="editor-hidden-vault-badge"
              className="px-2 py-0.5 rounded-xs bg-[#1C160B] border border-[#423315] text-[#D4AF37] text-[10px] font-mono uppercase tracking-wider font-semibold flex items-center gap-1 shrink-0 whitespace-nowrap"
              title="This reflection is hidden in your password-protected vault"
            >
              <Lock className="w-2.5 h-2.5" />
              <span>Vault</span>
            </span>
          )}
          <span className="text-[11px] font-mono uppercase tracking-wider text-[#666666] shrink-0 hidden xl:inline whitespace-nowrap">
            Started {formatDate(interaction.createdAt)}
          </span>
        </div>

        {/* Right: Action Controls & Save Status */}
        <div className="flex items-center gap-2 shrink-0 font-sans">
          {/* Save Status Indicators */}
          {saveStatus === 'saving' && (
            <div className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[#888888] font-mono uppercase tracking-wider whitespace-nowrap shrink-0 mr-1">
              <RefreshCw className="w-3 h-3 animate-spin text-[#D4AF37]" />
              <span>Saving</span>
            </div>
          )}
          {saveStatus === 'saved' && (
            <div className="hidden sm:inline-flex items-center gap-1.5 text-[11px] text-[#666666] font-mono uppercase tracking-wider whitespace-nowrap shrink-0 mr-1">
              <span className="w-1.5 h-1.5 rounded-full bg-emerald-500/80" />
              <span>Synchronized</span>
            </div>
          )}
          {saveStatus === 'error' && (
            <div className="inline-flex items-center gap-1 text-[11px] text-rose-400 font-mono uppercase tracking-wider whitespace-nowrap shrink-0 mr-1">
              <AlertCircle className="w-3.5 h-3.5 text-rose-400" />
              <span>Save Alert</span>
            </div>
          )}

          <div className="h-4 w-px bg-[#222222] hidden sm:block shrink-0" />

          {/* Hide / Unhide in Vault Button */}
          <button
            id="session-toggle-vault-btn"
            onClick={handleToggleVaultHidden}
            className={`h-8 inline-flex items-center gap-1.5 px-3 rounded-xs border text-xs font-sans tracking-wide whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
              interaction.isHidden
                ? 'border-[#5C4515] bg-[#1E170A] text-[#F0C961] hover:border-[#D4AF37]'
                : 'border-[#262626] bg-[#101010] text-[#B0B0B0] hover:border-[#3E3E3E] hover:text-[#FFFFFF]'
            }`}
            title={interaction.isHidden ? 'Unhide and restore to main journal' : 'Hide inside PIN-protected vault'}
          >
            <Lock className={`w-3.5 h-3.5 ${interaction.isHidden ? 'text-[#D4AF37]' : 'text-[#888888]'}`} />
            <span>{interaction.isHidden ? 'In Vault' : 'Hide in Vault'}</span>
          </button>

          {/* AI Group: Summarize & Brainstorm */}
          <div className="flex items-center rounded-xs border border-[#262626] bg-[#101010] p-0.5 shrink-0">
            <button
              id="session-summarize-btn"
              onClick={handleSummarizeSession}
              disabled={loading || interaction.messages.length === 0}
              className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-xs text-xs font-sans tracking-wide text-[#CCCCCC] hover:text-white hover:bg-[#1A1A1A] transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#CCCCCC] cursor-pointer whitespace-nowrap shrink-0"
              title="Generate structured summary"
            >
              <FileText className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Summarize</span>
            </button>
            <div className="h-3.5 w-px bg-[#262626]" />
            <button
              id="session-brainstorm-btn"
              onClick={handleBrainstormIdeas}
              disabled={loading || interaction.messages.length === 0}
              className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-xs text-xs font-sans tracking-wide text-[#CCCCCC] hover:text-white hover:bg-[#1A1A1A] transition-colors disabled:opacity-30 disabled:hover:bg-transparent disabled:hover:text-[#CCCCCC] cursor-pointer whitespace-nowrap shrink-0"
              title="Brainstorm actionable ideas"
            >
              <Lightbulb className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>Brainstorm</span>
            </button>
          </div>

          {/* View Shortcuts Group: Calendar & Moods */}
          {(onOpenCalendar || onOpenAnalytics) && (
            <div className="flex items-center rounded-xs border border-[#262626] bg-[#101010] p-0.5 shrink-0">
              {onOpenCalendar && (
                <button
                  id="session-open-calendar-btn"
                  onClick={onOpenCalendar}
                  className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-xs text-xs font-sans tracking-wide text-[#CCCCCC] hover:text-white hover:bg-[#1A1A1A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Open Calendar View"
                >
                  <Calendar className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span className="hidden md:inline">Calendar</span>
                </button>
              )}
              {onOpenCalendar && onOpenAnalytics && <div className="h-3.5 w-px bg-[#262626]" />}
              {onOpenAnalytics && (
                <button
                  id="session-open-analytics-btn"
                  onClick={onOpenAnalytics}
                  className="h-7 inline-flex items-center gap-1.5 px-2.5 rounded-xs text-xs font-sans tracking-wide text-[#CCCCCC] hover:text-white hover:bg-[#1A1A1A] transition-colors cursor-pointer whitespace-nowrap shrink-0"
                  title="Open Mood-Trend Analytics"
                >
                  <TrendingUp className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span className="hidden md:inline">Moods</span>
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Session Feedback Banner */}
      {sessionFeedback && (
        <div className="bg-[#16140D] border-b border-[#352D17] px-6 sm:px-8 py-2 text-xs font-sans text-[#E5C158] flex items-center justify-between shrink-0 animate-in fade-in duration-200">
          <div className="flex items-center gap-2">
            <Sparkles className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>{sessionFeedback}</span>
          </div>
          <button
            onClick={() => setSessionFeedback(null)}
            className="text-[#888888] hover:text-white p-0.5 cursor-pointer"
            title="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Custom Tag & Mood Management Bar */}
      <div className="border-b border-[#1C1C1C] bg-[#0A0A0A] px-3 sm:px-8 py-2 font-sans flex flex-col gap-2 shrink-0">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Active Tags & Add Tag Field */}
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <button
              type="button"
              id="tags-toggle-btn"
              onClick={() => setTagsOpen((o) => !o)}
              aria-expanded={tagsOpen}
              title={tagsOpen ? 'Hide tags' : 'Show tags'}
              className="flex items-center gap-1.5 px-2.5 py-1 rounded-xs border border-[#2B2B2B] hover:border-[#D4AF37] bg-[#121212] text-[#D4AF37] shrink-0 font-medium text-xs cursor-pointer transition-colors"
            >
              <Tag className="w-3.5 h-3.5" />
              <span className="text-[11px] uppercase tracking-wider text-[#999999]">Tags</span>
              <span className="text-[10px] font-mono text-[#666666]">{interaction.tags?.length || 0}/15</span>
              <ChevronDown className={`w-3 h-3 text-[#888888] transition-transform ${tagsOpen ? 'rotate-180' : ''}`} />
            </button>

            <div className={tagsOpen ? 'contents' : 'hidden'}>
            {/* Existing Tag Chips */}
            {Array.isArray(interaction.tags) && interaction.tags.map((tag) => (
              <span
                key={tag}
                className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-xs bg-[#16140E] border border-[#352C16] text-[#E5C775] text-[11px] font-mono tracking-tight group transition-all"
              >
                <span className="text-[#887030]">#</span>
                <span>{tag}</span>
                <button
                  type="button"
                  id={`remove-tag-btn-${tag}`}
                  onClick={() => handleRemoveTag(tag)}
                  className="text-[#887030] hover:text-rose-400 p-0.5 rounded-xs transition-colors cursor-pointer"
                  title={`Remove #${tag}`}
                  aria-label={`Remove #${tag}`}
                >
                  <X className="w-3 h-3" />
                </button>
              </span>
            ))}

            {(!interaction.tags || interaction.tags.length === 0) && (
              <span className="text-[11px] text-[#555555] italic mr-1">
                No tags yet.
              </span>
            )}

            {/* Inline Add Tag Form */}
            <div className="flex items-center gap-1">
              <div className="relative flex items-center">
                <span className="absolute left-2 text-[#555555] font-mono text-[11px]">#</span>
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
                  className="w-28 sm:w-36 pl-5 pr-2 py-1 text-xs font-mono rounded-xs bg-[#121212] border border-[#2B2B2B] focus:border-[#D4AF37] focus:bg-[#161616] focus:outline-hidden text-[#E0E0E0] placeholder-[#555555] transition-all"
                />
              </div>
              <button
                id="add-tag-submit-btn"
                type="button"
                onClick={() => handleAddTag()}
                disabled={!tagInput.trim()}
                className="px-2 py-1 rounded-xs bg-[#141414] hover:bg-[#1F1C12] border border-[#2B2B2B] hover:border-[#D4AF37] text-xs font-medium text-[#D4AF37] disabled:opacity-30 disabled:pointer-events-none transition-all cursor-pointer flex items-center gap-1 shadow-xs active:scale-98"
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
                  backgroundColor: getMoodColor(interaction.mood).bg === 'bg-[#1C180E]' ? '#1C180E' : getMoodColor(interaction.mood).bg === 'bg-[#231215]' ? '#231215' : '#0E1A24',
                  borderColor: getMoodColor(interaction.mood).hex,
                  color: getMoodColor(interaction.mood).hex,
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
                className="text-[10px] uppercase tracking-wider font-mono text-[#777777] hover:text-rose-400 transition-colors cursor-pointer"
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
            <div id="tag-error-feedback" className="flex items-center gap-1.5 text-rose-400 font-sans">
              <AlertCircle className="w-3.5 h-3.5 shrink-0" />
              <span>{tagError}</span>
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 text-[#666666]">
              <span className="text-[10px] font-mono uppercase tracking-wider text-[#555555]">Quick Add:</span>
              {suggestedTags
                .filter((s) => !interaction.tags?.some((t) => t.toLowerCase() === s.toLowerCase()))
                .slice(0, 6)
                .map((suggested) => (
                  <button
                    key={suggested}
                    type="button"
                    onClick={() => handleAddTag(suggested)}
                    className="px-1.5 py-0.5 rounded-xs bg-[#121212] hover:bg-[#1A1812] border border-[#222222] hover:border-[#D4AF37] text-[10px] font-mono text-[#888888] hover:text-[#D4AF37] transition-colors cursor-pointer"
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
        <div className="bg-[#1F1111] border-b border-rose-900/60 px-8 py-3 flex items-center justify-between text-xs font-sans text-rose-300">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
            <span>{errorMessage}</span>
          </div>
          <button
            onClick={() => setErrorMessage(null)}
            className="text-rose-400 hover:text-rose-200 font-sans uppercase text-[10px] tracking-wider cursor-pointer"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Chat & Reflection Conversation Stream */}
      <div className="flex-1 overflow-y-auto px-6 sm:px-10 py-8 space-y-7 max-w-4xl w-full mx-auto">
        {interaction.messages.length === 0 ? (
          <div className="h-full min-h-[360px] flex flex-col items-center justify-center text-center p-8 border border-[#222222] rounded-sm bg-[#0D0D0D]/50">
            <div className="w-12 h-12 rounded-sm bg-[#161616] border border-[#333333] flex items-center justify-center text-[#D4AF37] mb-4 shadow-xs">
              <Sparkles className="w-6 h-6 text-[#D4AF37]" />
            </div>
            <h3 className="text-xl font-light tracking-wide text-[#E0E0E0] mb-2 font-serif">
              What moves your mind today?
            </h3>
            <p className="text-sm font-sans text-[#777777] max-w-md mb-8 leading-relaxed font-light italic">
              Pour out raw thoughts, reflect on recent decisions, or confront creative dilemmas. Gemini 3.6 Flash will assist with constructive perspectives.
            </p>

            <div className="flex flex-wrap items-center justify-center gap-2.5 font-sans">
              <button
                onClick={() => setInputText('Today I realized something fundamental about how I respond to pressure: ')}
                className="px-3.5 py-2 rounded-sm border border-[#262626] bg-[#141414] hover:border-[#D4AF37] hover:text-[#D4AF37] text-xs text-[#888888] transition-colors cursor-pointer"
              >
                &ldquo;Today I realized something fundamental about pressure...&rdquo;
              </button>
              <button
                onClick={() => setInputText('I am feeling blocked on a crucial creative direction: ')}
                className="px-3.5 py-2 rounded-sm border border-[#262626] bg-[#141414] hover:border-[#D4AF37] hover:text-[#D4AF37] text-xs text-[#888888] transition-colors cursor-pointer"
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
                  <div className="w-8 h-8 rounded-sm bg-[#161616] border border-[#333333] text-[#D4AF37] flex items-center justify-center shrink-0 mt-1">
                    <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                  </div>
                )}

                <div
                  className={`transition-all ${
                    isUser
                      ? 'max-w-[75%] bg-[#1A1A1A] p-5 border border-[#333333] rounded-sm text-sm leading-relaxed italic text-[#CCCCCC] font-serif shadow-xs'
                      : 'max-w-[85%] border-l-2 border-[#D4AF37] pl-6 py-2 text-[#AAAAAA] bg-[#0D0D0D]/40 rounded-r-sm'
                  }`}
                >
                  <div className="flex items-center justify-between gap-3 mb-2 text-[10px] font-sans uppercase tracking-widest">
                    <span className={`font-medium ${isUser ? 'text-[#888888]' : 'text-[#D4AF37]'}`}>
                      {isUser ? 'Journal Reflection' : 'Gemini 3.6 Flash'}
                    </span>
                    <div className="flex items-center gap-1.5 text-[#555555] font-mono">
                      <Clock className="w-3 h-3" />
                      <span>{formatDate(msg.createdAt).split('at')[1] || ''}</span>
                    </div>
                  </div>

                  {isUser ? (
                    <div className="text-sm whitespace-pre-wrap leading-relaxed font-serif font-light text-[#E0E0E0]">
                      {msg.content}
                    </div>
                  ) : (
                    <div className="text-sm leading-relaxed text-[#CCCCCC] font-serif prose prose-invert max-w-none">
                      <ReactMarkdown>{msg.content}</ReactMarkdown>
                    </div>
                  )}

                  {!isUser && msg.modelUsed && (
                    <div className="mt-3 pt-2.5 border-t border-[#1C1C1C] flex items-center gap-2 text-[9px] text-[#666666] font-sans uppercase tracking-widest">
                      <Cpu className="w-3 h-3 text-[#D4AF37]" />
                      <span>Engine: {msg.modelUsed}</span>
                      <span className="text-[#333333]">&bull;</span>
                      <span className="text-[#555555]">Owner-Isolated Verification Active</span>
                    </div>
                  )}
                </div>

                {isUser && (
                  <div className="w-8 h-8 rounded-sm bg-[#222222] border border-[#333333] text-[#D4AF37] flex items-center justify-center shrink-0 mt-1 font-bold text-xs font-sans">
                    U
                  </div>
                )}
              </div>
            );
          })
        )}

        {loading && (
          <div className="flex gap-4 items-start justify-start">
            <div className="w-8 h-8 rounded-sm bg-[#161616] border border-[#333333] text-[#D4AF37] flex items-center justify-center shrink-0">
              <Sparkles className="w-4 h-4 text-[#D4AF37] animate-pulse" />
            </div>
            <div className="max-w-[85%] border-l-2 border-[#D4AF37] pl-6 py-3 text-[#888888] bg-[#0D0D0D]/40 rounded-r-sm flex items-center gap-3">
              <span className="w-2 h-2 rounded-full bg-[#D4AF37] animate-ping" />
              <span className="text-xs font-sans uppercase tracking-widest text-[#D4AF37]">
                Synthesizing reflections with Gemini 3.6 Flash...
              </span>
            </div>
          </div>
        )}

        <div ref={messagesEndRef} />
      </div>

      {/* Input Composer Tray */}
      <div className="p-3 sm:p-4 bg-[#080808] border-t border-[#222222] shrink-0">
        <div className="max-w-4xl mx-auto">
          <div className="relative rounded-sm border border-[#2B2B2B] focus-within:border-[#D4AF37] transition-all bg-[#0D0D0D] p-2 sm:p-3">
            <textarea
              id="reflection-composer-input"
              ref={textareaRef}
              rows={1}
              value={inputText}
              onChange={(e) => setInputText(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="Inscribe your reflection or inquiry..."
              className="w-full bg-transparent p-2 text-sm text-[#E0E0E0] placeholder-[#555555] resize-none overflow-y-auto max-h-40 sm:max-h-56 focus:outline-hidden leading-relaxed font-serif"
            />

            <div className="flex items-center justify-between pt-2 mt-1 border-t border-[#1C1C1C] px-2 font-sans">
              <div className="hidden sm:flex items-center gap-2 text-[10px] uppercase tracking-widest text-[#666666]">
                <div className="h-[1px] w-6 bg-[#D4AF37]" />
                <span>Mode: <strong className="text-[#D4AF37] font-medium">{interaction.mode}</strong></span>
                <span className="text-[#333333]">&bull;</span>
                <span className="font-mono text-[#555555]">{inputText.length} chars</span>
                <span className="text-[#333333]">&bull;</span>
                <span className="normal-case tracking-normal text-[#555555]">Enter to send, Shift+Enter for newline</span>
              </div>

              <div className="flex items-center gap-2">
                <button
                  id="reflection-send-btn"
                  onClick={() => handleSendMessage()}
                  disabled={loading || !inputText.trim()}
                  className="inline-flex items-center justify-center gap-2 px-5 py-2.5 rounded-sm bg-[#D4AF37] text-black hover:bg-[#E5C158] active:scale-98 transition-all disabled:opacity-40 font-bold text-xs uppercase tracking-widest cursor-pointer shadow-sm"
                >
                  {loading ? (
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <>
                      <span>Reflect</span>
                      <Send className="w-3.5 h-3.5" />
                    </>
                  )}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </main>
  );
};
