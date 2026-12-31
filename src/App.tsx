import React, { useState, useEffect, useRef } from 'react';
import { auth, database } from './firebase';
import { JournalInteraction, AuthUserProfile, VaultSecuritySettings } from './types';
import { LandingPage } from './components/LandingPage';
import { Sidebar } from './components/Sidebar';
import { JournalEditor } from './components/JournalEditor';
import { CalendarView } from './components/CalendarView';
import { MoodAnalytics } from './components/MoodAnalytics';
import { HiddenVaultView } from './components/HiddenVaultView';
import { VaultPinModal } from './components/VaultPinModal';
import { AlertTriangle, ShieldCheck, Sparkles, Menu, BookOpen, Lock } from 'lucide-react';

const DEFAULT_TITLES = ['New Reflection', 'Confidential Reflection', 'Untitled Entry', ''];
const isEmptyDraft = (e: JournalInteraction) =>
  e.messages.length === 0 &&
  (!Array.isArray(e.tags) || e.tags.length === 0) &&
  DEFAULT_TITLES.includes((e.title || '').trim());

export default function App() {
  const [currentUser, setCurrentUser] = useState<AuthUserProfile | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [authError, setAuthError] = useState<string | null>(null);

  const [interactions, setInteractions] = useState<JournalInteraction[]>([]);
  const [activeInteractionId, setActiveInteractionId] = useState<string | null>(null);
  const [isLoadingInteractions, setIsLoadingInteractions] = useState(false);
  const [currentView, setCurrentView] = useState<'editor' | 'calendar' | 'analytics' | 'vault'>('editor');
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  // A brand-new reflection lives only in memory until its first message is sent
  const [draft, setDraft] = useState<JournalInteraction | null>(null);

  // Vault Security & Unlock State
  const [isVaultUnlocked, setIsVaultUnlocked] = useState(false);
  const [vaultSecurity, setVaultSecurity] = useState<VaultSecuritySettings | null>(null);
  const [isPinModalOpen, setIsPinModalOpen] = useState(false);
  // Small floating confirmation (e.g. "Moved to vault"); lives here so it survives the editor swapping entries
  const [toast, setToast] = useState<string | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showToast = (message: string) => {
    setToast(message);
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3000);
  };
  const [pinModalMode, setPinModalMode] = useState<'setup' | 'unlock' | 'change'>('unlock');

  // Subscribe to auth state
  useEffect(() => {
    const unsubscribe = auth.subscribe((user) => {
      setCurrentUser(user);
      setAuthLoading(false);
    });
    return () => unsubscribe();
  }, []);

  // When currentUser changes, reload isolated interactions and vault security strictly for this user
  useEffect(() => {
    if (!currentUser) {
      setInteractions([]);
      setActiveInteractionId(null);
      setDraft(null);
      setIsVaultUnlocked(false);
      setVaultSecurity(null);
      return;
    }

    let isMounted = true;
    const fetchUserData = async () => {
      setIsLoadingInteractions(true);
      try {
        const [userEntries, secSettings] = await Promise.all([
          database.getUserInteractions(currentUser.uid),
          database.getVaultSecurity(currentUser.uid),
        ]);

        if (isMounted) {
          // Remove empty leftovers from earlier sessions (nothing was ever written in them)
          userEntries
            .filter(isEmptyDraft)
            .forEach((e) => database.deleteInteraction(currentUser.uid, e.id).catch(() => {}));
          setInteractions(userEntries.filter((e) => !isEmptyDraft(e)));
          setVaultSecurity(secSettings);
          // Always open on a fresh, blank reflection
          startDraft('reflect');
        }
      } catch (err) {
        console.error('Failed to fetch user interactions:', err);
      } finally {
        if (isMounted) setIsLoadingInteractions(false);
      }
    };

    fetchUserData();

    return () => {
      isMounted = false;
    };
  }, [currentUser?.uid]);

  // Leaving an unsent draft (another entry, calendar, moods, vault...) silently discards it
  useEffect(() => {
    if (draft && (currentView !== 'editor' || activeInteractionId !== draft.id)) {
      setDraft(null);
    }
  }, [draft, currentView, activeInteractionId]);

  const handleSignInGoogle = async () => {
    try {
      setAuthLoading(true);
      setAuthError(null);
      const user = await auth.signInWithGoogle();
      setCurrentUser(user);
    } catch (err: any) {
      console.error('Sign-in error:', err);
      setAuthError(err.message || 'Sign in encountered an error.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleSignOut = async () => {
    await auth.signOut();
    setCurrentUser(null);
    setInteractions([]);
    setActiveInteractionId(null);
    setDraft(null);
    setIsVaultUnlocked(false);
    setVaultSecurity(null);
  };

  // Starts a blank reflection in memory only. It is saved (and appears in the entries
  // list) when its first message is sent; an empty one simply disappears.
  const startDraft = (mode: 'reflect' | 'summarize' | 'brainstorm' = 'reflect', hidden = false) => {
    if (!currentUser) return;

    if (draft && Boolean(draft.isHidden) === hidden && draft.messages.length === 0) {
      setActiveInteractionId(draft.id);
      setCurrentView('editor');
      return;
    }

    const now = Date.now();
    const newEntry: JournalInteraction = {
      id: 'entry_' + now + '_' + Math.random().toString(36).substring(2, 6),
      userId: currentUser.uid,
      title: hidden ? 'Confidential Reflection' : 'New Reflection',
      mode,
      messages: [],
      tags: [],
      createdAt: now,
      updatedAt: now,
      isHidden: hidden,
    };

    setDraft(newEntry);
    setActiveInteractionId(newEntry.id);
    setCurrentView('editor');
  };

  const handleUpdateInteraction = async (updated: JournalInteraction) => {
    if (!currentUser) return;

    // Draft: keep in memory until there is real content, then save it for the first time
    if (draft && updated.id === draft.id) {
      if (updated.messages.length === 0) {
        setDraft(updated);
        return;
      }
      setDraft(null);
      setInteractions((prev) => [updated, ...prev.filter((i) => i.id !== updated.id)]);
      await database.saveInteraction(currentUser.uid, updated);
      return;
    }

    setInteractions((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );

    // Guaranteed Transaction Verification (Input-to-Save Completeness)
    await database.saveInteraction(currentUser.uid, updated);
  };

  const handleDeleteInteraction = async (id: string) => {
    if (!currentUser) return;

    await database.deleteInteraction(currentUser.uid, id);
    setInteractions((prev) => prev.filter((i) => i.id !== id));

    if (activeInteractionId === id) {
      if (currentView === 'editor') startDraft('reflect');
      else setActiveInteractionId(null);
    }
  };

  const handleUnhideInteraction = async (entry: JournalInteraction) => {
    if (!currentUser) return;

    const updated: JournalInteraction = {
      ...entry,
      isHidden: false,
      updatedAt: Date.now(),
    };

    await handleUpdateInteraction(updated);
  };

  const handleOpenVaultTrigger = () => {
    if (isVaultUnlocked) {
      setCurrentView('vault');
    } else if (!vaultSecurity?.hasPin) {
      setPinModalMode('setup');
      setIsPinModalOpen(true);
    } else {
      setPinModalMode('unlock');
      setIsPinModalOpen(true);
    }
  };

  const handleLockVault = () => {
    setIsVaultUnlocked(false);
    if (draft?.isHidden) setDraft(null);
    if (currentView === 'vault') {
      setCurrentView('editor');
    }
    // If the active interaction was hidden, switch away from it
    const active = interactions.find((i) => i.id === activeInteractionId);
    if (active?.isHidden) {
      const firstPublic = interactions.find((i) => !i.isHidden);
      setActiveInteractionId(firstPublic?.id || null);
    }
  };

  const handlePinModalSuccess = () => {
    setIsVaultUnlocked(true);
    setIsPinModalOpen(false);
    setCurrentView('vault');
  };

  if (authLoading) {
    return (
      <div className="min-h-screen bg-[color:var(--c-0A0A0A)] flex items-center justify-center font-serif">
        <div className="flex flex-col items-center gap-4">
          <div className="w-9 h-9 rounded-full border-2 border-[color:var(--c-262626)] border-t-[color:var(--c-D4AF37)] animate-spin" />
          <span className="text-xs text-[color:var(--c-888888)] font-sans tracking-widest uppercase text-[10px]">
            Initializing secure session...
          </span>
        </div>
      </div>
    );
  }

  // Not signed in -> Landing Page
  if (!currentUser) {
    return (
      <LandingPage
        onSignIn={handleSignInGoogle}
        loading={authLoading}
        errorMessage={authError}
      />
    );
  }

  // Filtered lists based on hidden attribute & vault state
  const unhiddenInteractions = interactions.filter((i) => !i.isHidden);
  const hiddenInteractions = interactions.filter((i) => i.isHidden === true);

  // Active interaction: when vault is locked, cannot view hidden reflections
  const visibleInteractions = isVaultUnlocked ? interactions : unhiddenInteractions;
  const activeInteraction =
    draft && activeInteractionId === draft.id
      ? draft
      : visibleInteractions.find((i) => i.id === activeInteractionId) || visibleInteractions[0];

  return (
    <div className="flex flex-col md:flex-row h-dvh w-screen overflow-hidden bg-[color:var(--c-0A0A0A)] text-[color:var(--c-E0E0E0)] font-serif selection:bg-[color:var(--c-D4AF37)] selection:text-[color:var(--on-accent)]">
      {/* Mobile top bar (phones only) */}
      <header className="md:hidden shrink-0 h-11 px-3 flex items-center gap-3 border-b border-[color:var(--c-222222)] bg-[color:var(--c-111111)] z-20">
        <button
          onClick={() => setIsSidebarOpen(true)}
          aria-label="Open menu"
          className="p-2 -ml-1 rounded-sm text-[color:var(--c-D4AF37)] hover:bg-[color:var(--c-1A1A1A)] cursor-pointer"
        >
          <Menu className="w-5 h-5" />
        </button>
      </header>

      <div
        className={`fixed inset-y-0 left-0 z-40 w-[85vw] max-w-xs transition-transform duration-200 ease-out md:static md:z-auto md:w-80 md:max-w-none md:translate-x-0 md:shrink-0 ${isSidebarCollapsed ? 'md:hidden' : ''} ${isSidebarOpen ? 'translate-x-0' : '-translate-x-full'}`}
      >
      {/* Sidebar: Entry History & Navigation */}
      <Sidebar
        interactions={unhiddenInteractions}
        activeId={activeInteraction?.id || null}
        currentView={currentView}
        onViewChange={(v) => {
          if (v === 'editor') startDraft('reflect');
          else setCurrentView(v);
          setIsSidebarOpen(false);
        }}
        onSelect={(entry) => {
          setActiveInteractionId(entry.id);
          setCurrentView('editor');
          setIsSidebarOpen(false);
        }}
        onNew={(mode) => {
          startDraft(mode || 'reflect');
          setIsSidebarOpen(false);
        }}
        onDelete={handleDeleteInteraction}
        userDisplayName={currentUser.displayName || 'Journaler'}
        userEmail={currentUser.email || 'user@isolated.domain'}
        onSignOut={handleSignOut}
        hiddenCount={hiddenInteractions.length}
        isVaultUnlocked={isVaultUnlocked}
        onOpenVault={() => { setIsSidebarOpen(false); handleOpenVaultTrigger(); }}
        onLockVault={handleLockVault}
        onToggleSidebar={() => {
          if (window.matchMedia('(min-width: 768px)').matches) setIsSidebarCollapsed(true);
          else setIsSidebarOpen(false);
        }}
      />
      </div>
      {isSidebarOpen && (
        <div
          className="fixed inset-0 z-30 bg-[color:var(--scrim-60)] md:hidden"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {isSidebarCollapsed && (
        <div className="hidden md:flex flex-col items-center w-14 shrink-0 border-r border-[color:var(--c-222222)] bg-[color:var(--c-111111)] py-5">
          <button
            type="button"
            onClick={() => setIsSidebarCollapsed(false)}
            title="Show sidebar"
            aria-label="Show sidebar"
            className="w-8 h-8 rounded-sm bg-[color:var(--c-161616)] border border-[color:var(--c-333333)] hover:border-[color:var(--c-D4AF37)] flex items-center justify-center text-[color:var(--c-D4AF37)] cursor-pointer transition-colors"
          >
            <BookOpen className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Main Content Area: Journal Editor OR Calendar View OR Mood Analytics OR Hidden Vault */}
      <div className="flex-1 min-w-0 min-h-0 flex overflow-hidden">
      {currentView === 'vault' ? (
        <HiddenVaultView
          hiddenInteractions={hiddenInteractions}
          onSelectEntry={(entry) => {
            setActiveInteractionId(entry.id);
            setCurrentView('editor');
          }}
          onNewHiddenEntry={() => startDraft('reflect', true)}
          onUnhideEntry={handleUnhideInteraction}
          onDeleteEntry={handleDeleteInteraction}
          onLockVault={handleLockVault}
          onChangePin={() => {
            setPinModalMode('change');
            setIsPinModalOpen(true);
          }}
          onBackToJournal={() => setCurrentView('editor')}
        />
      ) : currentView === 'calendar' ? (
        <CalendarView
          interactions={visibleInteractions}
          onSelectEntry={(entry) => {
            setActiveInteractionId(entry.id);
            setCurrentView('editor');
          }}
        />
      ) : currentView === 'analytics' ? (
        <MoodAnalytics
          interactions={visibleInteractions}
          onSelectEntry={(entry) => {
            setActiveInteractionId(entry.id);
            setCurrentView('editor');
          }}
        />
      ) : activeInteraction ? (
        <JournalEditor
          key={activeInteraction.id}
          interaction={activeInteraction}
          onUpdateInteraction={handleUpdateInteraction}
          userId={currentUser.uid}
          hasVaultPin={Boolean(vaultSecurity?.hasPin)}
          vaultSecurity={vaultSecurity}
          onVaultSecurityUpdated={(sec) => setVaultSecurity(sec)}
          onNotify={showToast}
          onOpenVault={handleOpenVaultTrigger}
        />
      ) : (
        <div className="flex-1 flex flex-col items-center justify-center bg-[color:var(--app-bg)] text-[color:var(--c-777777)] p-8">
          <Sparkles className="w-8 h-8 text-[color:var(--c-D4AF37)] mb-3" />
          <p className="text-sm font-serif text-[color:var(--c-CCCCCC)] mb-4">No active reflection open</p>
          <div className="flex items-center gap-3">
            <button
              onClick={() => startDraft('reflect')}
              className="px-5 py-2.5 rounded-sm bg-[color:var(--c-D4AF37)] text-[color:var(--on-accent)] font-sans font-bold text-xs uppercase tracking-widest cursor-pointer hover:bg-[color:var(--c-E5C158)] transition-colors"
            >
              Create New Reflection
            </button>
            <button
              onClick={() => setCurrentView('calendar')}
              className="px-5 py-2.5 rounded-sm bg-[color:var(--c-161616)] border border-[color:var(--c-2B2B2B)] text-[color:var(--c-CCCCCC)] font-sans font-medium text-xs uppercase tracking-wider cursor-pointer hover:border-[color:var(--c-D4AF37)] hover:text-[color:var(--c-D4AF37)] transition-colors"
            >
              Open Calendar
            </button>
          </div>
        </div>
      )}
      </div>

      {/* Floating confirmation */}
      {toast && (
        <div
          id="app-toast"
          role="status"
          aria-live="polite"
          className="fixed left-1/2 -translate-x-1/2 bottom-24 z-[60] max-w-[90vw] px-4 py-2.5 rounded-sm bg-[color:var(--c-0D0D0D)] border border-[color:var(--c-D4AF37)]/60 shadow-2xl flex items-center gap-2 text-xs font-sans text-[color:var(--c-E8D9A0)] animate-in fade-in slide-in-from-bottom-2 duration-200"
        >
          <Lock className="w-3.5 h-3.5 text-[color:var(--c-D4AF37)] shrink-0" />
          <span>{toast}</span>
        </div>
      )}

      {/* Vault PIN Setup / Unlock Modal */}
      {isPinModalOpen && (
        <VaultPinModal
          isOpen={isPinModalOpen}
          mode={pinModalMode}
          securitySettings={vaultSecurity || { hasPin: false }}
          userId={currentUser.uid}
          onSuccess={handlePinModalSuccess}
          onSecurityUpdated={(newSec) => setVaultSecurity(newSec)}
          onClose={() => setIsPinModalOpen(false)}
        />
      )}
    </div>
  );
}
