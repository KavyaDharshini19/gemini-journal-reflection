import React from 'react';
import { motion } from 'motion/react';
import { Sparkles, ShieldCheck, Database, BookOpen, KeyRound, ArrowRight } from 'lucide-react';

interface LandingProps {
  onSignIn: () => Promise<void>;
  onQuickDemoUser: (name: string, email: string) => Promise<void>;
  loading: boolean;
  errorMessage?: string | null;
}

export const LandingPage: React.FC<LandingProps> = ({
  onSignIn,
  onQuickDemoUser,
  loading,
  errorMessage,
}) => {
  return (
    <div className="min-h-screen bg-[#0A0A0A] text-[#E0E0E0] flex flex-col justify-between selection:bg-[#D4AF37] selection:text-black font-serif">
      {/* Navigation Bar */}
      <header className="w-full border-b border-[#222222] bg-[#0A0A0A]/90 backdrop-blur-md sticky top-0 z-30">
        <div className="max-w-6xl mx-auto px-6 h-20 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-sm bg-[#161616] border border-[#333333] flex items-center justify-center text-[#D4AF37] shadow-xs">
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <div>
              <h1 className="text-xl font-light tracking-widest uppercase text-[#D4AF37]">
                Aura
              </h1>
              <p className="text-[10px] uppercase tracking-[0.2em] text-[#666666] font-sans">
                Gemini 3.6 Flash &bull; Firestore
              </p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <button
              id="landing-nav-signin-btn"
              onClick={onSignIn}
              disabled={loading}
              className="inline-flex items-center justify-center gap-2 px-5 py-2.5 text-[11px] uppercase tracking-widest font-sans font-bold rounded-sm bg-[#D4AF37] text-black hover:bg-[#E5C158] active:scale-98 transition-all disabled:opacity-50 cursor-pointer shadow-xs"
            >
              {loading ? (
                <span className="inline-block w-4 h-4 border-2 border-black/30 border-t-black rounded-full animate-spin" />
              ) : (
                <>
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Sign In</span>
                </>
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Hero Section */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-16 max-w-4xl mx-auto text-center">
        {errorMessage && (
          <div className="mb-8 w-full p-4 rounded-sm bg-[#1F1111] border border-rose-900/60 text-rose-300 text-xs font-sans flex items-center justify-between text-left">
            <span>{errorMessage}</span>
          </div>
        )}

        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4 }}
          className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-sm bg-[#141414] border border-[#2E2E2E] text-[#D4AF37] text-[11px] uppercase tracking-widest font-sans mb-8"
        >
          <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
          <span>Zero-Trust Architecture &bull; User-Bound Firestore Isolation</span>
        </motion.div>

        <motion.h1
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.1 }}
          className="text-4xl sm:text-5xl lg:text-6xl font-light tracking-tight text-[#E0E0E0] mb-6 leading-[1.15]"
        >
          A quiet sanctuary for contemplative thought and clarity.
        </motion.h1>

        <motion.p
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2 }}
          className="text-lg sm:text-xl text-[#888888] max-w-2xl mx-auto mb-10 leading-relaxed font-light italic"
        >
          Pen raw reflections, unpick creative friction, and let Gemini 3.6 Flash illuminate hidden patterns, synthesize core insights, and guide your daily progress.
        </motion.p>

        {/* Primary Action Button */}
        <motion.div
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.3 }}
          className="flex flex-col sm:flex-row items-center justify-center gap-4 w-full max-w-md mb-14"
        >
          <button
            id="hero-signin-google-btn"
            onClick={onSignIn}
            disabled={loading}
            className="w-full sm:w-auto flex-1 flex items-center justify-center gap-3 px-8 py-4 rounded-sm bg-[#D4AF37] text-black font-sans font-bold text-xs uppercase tracking-widest hover:bg-[#E5C158] active:scale-[0.99] transition-all cursor-pointer shadow-lg disabled:opacity-60"
          >
            <svg className="w-4 h-4 fill-current" viewBox="0 0 24 24">
              <path d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" fill="#000000" />
              <path d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" fill="#000000" />
              <path d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z" fill="#000000" />
              <path d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z" fill="#000000" />
            </svg>
            <span>Continue with Google</span>
            <ArrowRight className="w-4 h-4 text-black" />
          </button>
        </motion.div>

        {/* Multi-User Isolation Tester Card */}
        <div className="w-full max-w-xl p-6 rounded-sm bg-[#111111] border border-[#222222] text-left mb-14">
          <div className="flex items-center justify-between mb-3 border-b border-[#1E1E1E] pb-3">
            <span className="text-[10px] font-sans font-medium uppercase tracking-widest text-[#D4AF37] flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
              Multi-User Isolation Switcher
            </span>
            <span className="text-[10px] font-sans uppercase tracking-widest text-[#555555]">Strict UID Path Scoping</span>
          </div>
          <p className="text-xs text-[#888888] mb-4 font-sans leading-relaxed">
            Verify that journal records written by one identity can never be accessed or viewed by another identity:
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              id="test-user-kavya-btn"
              onClick={() => onQuickDemoUser('Kavya Dharshini', 'kavya2000dharshini@gmail.com')}
              className="flex items-center gap-3 p-3 rounded-sm bg-[#161616] border border-[#2B2B2B] hover:border-[#D4AF37] transition-all text-left cursor-pointer group"
            >
              <div className="w-8 h-8 rounded-full bg-[#D4AF37] text-black flex items-center justify-center font-bold text-xs font-sans">
                KD
              </div>
              <div className="overflow-hidden">
                <div className="text-xs font-sans font-medium text-[#E0E0E0] group-hover:text-[#D4AF37] transition-colors truncate">
                  Kavya Dharshini
                </div>
                <div className="text-[10px] text-[#666666] font-mono truncate">kavya2000dharshini@gmail.com</div>
              </div>
            </button>

            <button
              id="test-user-alex-btn"
              onClick={() => onQuickDemoUser('Alex Mercer', 'alex.mercer@example.com')}
              className="flex items-center gap-3 p-3 rounded-sm bg-[#161616] border border-[#2B2B2B] hover:border-[#D4AF37] transition-all text-left cursor-pointer group"
            >
              <div className="w-8 h-8 rounded-full bg-[#2A2A2A] border border-[#444444] text-[#D4AF37] flex items-center justify-center font-bold text-xs font-sans">
                AM
              </div>
              <div className="overflow-hidden">
                <div className="text-xs font-sans font-medium text-[#E0E0E0] group-hover:text-[#D4AF37] transition-colors truncate">
                  Alex Mercer (Alt User)
                </div>
                <div className="text-[10px] text-[#666666] font-mono truncate">alex.mercer@example.com</div>
              </div>
            </button>
          </div>
        </div>

        {/* Feature Highlights Grid */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 w-full text-left font-serif">
          <div className="p-6 rounded-sm bg-[#111111] border border-[#222222]">
            <div className="w-9 h-9 rounded-sm bg-[#161616] border border-[#333333] flex items-center justify-center text-[#D4AF37] mb-4">
              <BookOpen className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <h2 className="text-base font-light text-[#E0E0E0] mb-1.5">Multi-Turn Reflections</h2>
            <p className="text-xs text-[#777777] font-sans leading-relaxed">
              Engage in multi-turn dialogues around personal intentions, cognitive blockers, and creative breakthroughs.
            </p>
          </div>

          <div className="p-6 rounded-sm bg-[#111111] border border-[#222222]">
            <div className="w-9 h-9 rounded-sm bg-[#161616] border border-[#333333] flex items-center justify-center text-[#D4AF37] mb-4">
              <Sparkles className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <h2 className="text-base font-light text-[#E0E0E0] mb-1.5">Gemini 3.6 Flash</h2>
            <p className="text-xs text-[#777777] font-sans leading-relaxed">
              Synthesizes thoughts into high-clarity executive summaries, thematic extractions, and actionable prompts.
            </p>
          </div>

          <div className="p-6 rounded-sm bg-[#111111] border border-[#222222]">
            <div className="w-9 h-9 rounded-sm bg-[#161616] border border-[#333333] flex items-center justify-center text-[#D4AF37] mb-4">
              <Database className="w-4 h-4 text-[#D4AF37]" />
            </div>
            <h2 className="text-base font-light text-[#E0E0E0] mb-1.5">Strict Isolation</h2>
            <p className="text-xs text-[#777777] font-sans leading-relaxed">
              Saved strictly under owner-scoped Firestore documents. Zero cross-tenant leakage guaranteed by database rules.
            </p>
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="border-t border-[#222222] py-6 px-6 text-center text-xs font-sans text-[#555555] bg-[#080808]">
        <div className="max-w-6xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="h-[1px] w-8 bg-[#D4AF37]" />
            <span className="text-[11px] uppercase tracking-widest text-[#888888]">Aura &bull; Reflective Intelligence</span>
          </div>
          <span className="text-[10px] uppercase tracking-wider text-[#555555]">
            Gemini 3.6 Flash &bull; Cloud Firestore Realtime &bull; OWASP Compliant
          </span>
        </div>
      </footer>
    </div>
  );
};
