import React, { useEffect, useRef, useState } from 'react';
import { Palette, Check } from 'lucide-react';
import { THEMES, ThemeId, applyTheme, getStoredTheme } from '../theme';

export const ThemePicker: React.FC = () => {
  const [open, setOpen] = useState(false);
  const [current, setCurrent] = useState<ThemeId>(getStoredTheme());
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent | TouchEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('touchstart', onDown);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('touchstart', onDown);
    };
  }, [open]);

  const choose = (id: ThemeId) => {
    applyTheme(id);
    setCurrent(id);
    setOpen(false);
  };

  return (
    <div className="relative shrink-0" ref={ref}>
      <button
        id="theme-picker-btn"
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-label="Change color theme"
        title="Change color theme"
        className="p-1.5 text-[color:var(--c-666666)] hover:text-[color:var(--c-D4AF37)] hover:bg-[color:var(--c-1A1A1A)] rounded-sm transition-colors cursor-pointer"
      >
        <Palette className="w-4 h-4" />
      </button>
      {open && (
        <div
          id="theme-picker-menu"
          className="absolute bottom-full right-0 mb-2 z-50 w-52 max-h-[60vh] overflow-y-auto rounded-sm border border-[color:var(--c-2B2B2B)] bg-[color:var(--c-0D0D0D)] p-1 shadow-2xl font-sans"
        >
          {THEMES.map((t) => (
            <button
              key={t.id}
              id={`theme-option-${t.id}`}
              type="button"
              onClick={() => choose(t.id)}
              className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xs text-xs text-[color:var(--c-E0E0E0)] hover:bg-[color:var(--c-1A1A1A)] cursor-pointer text-left"
            >
              <span className="flex shrink-0 -space-x-1">
                {t.swatch.map((c, i) => (
                  <span
                    key={i}
                    className="w-3.5 h-3.5 rounded-full border border-black/20"
                    style={{ backgroundColor: c }}
                  />
                ))}
              </span>
              <span className="flex-1 truncate">{t.name}</span>
              {current === t.id && <Check className="w-3.5 h-3.5 text-[color:var(--c-D4AF37)] shrink-0" />}
            </button>
          ))}
        </div>
      )}
    </div>
  );
};
