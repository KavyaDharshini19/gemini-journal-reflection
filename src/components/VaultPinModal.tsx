import React, { useState, useEffect, useRef } from 'react';
import {
  Lock,
  Unlock,
  ShieldCheck,
  AlertCircle,
  X,
  Eye,
  EyeOff,
  KeyRound,
  RefreshCw,
} from 'lucide-react';
import { hashPin, verifyPin, generateSalt, validatePinFormat } from '../utils/security';
import { database } from '../firebase';
import { VaultSecuritySettings } from '../types';

interface VaultPinModalProps {
  isOpen: boolean;
  mode: 'setup' | 'unlock' | 'change';
  userId: string;
  securitySettings: VaultSecuritySettings;
  onClose: () => void;
  onSuccess: () => void;
  onSecurityUpdated?: (newSec: VaultSecuritySettings) => void;
}

export const VaultPinModal: React.FC<VaultPinModalProps> = ({
  isOpen,
  mode,
  userId,
  securitySettings,
  onClose,
  onSuccess,
  onSecurityUpdated,
}) => {
  const [pin, setPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [currentPin, setCurrentPin] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [showDigits, setShowDigits] = useState(false);

  // Brute-force rate-limiting defense
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockoutRemaining, setLockoutRemaining] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);

  // Focus input when modal opens
  useEffect(() => {
    if (isOpen) {
      setPin('');
      setConfirmPin('');
      setCurrentPin('');
      setError(null);
      setTimeout(() => inputRef.current?.focus(), 100);
    }
  }, [isOpen, mode]);

  // Lockout countdown timer
  useEffect(() => {
    if (lockoutRemaining <= 0) return;
    const interval = setInterval(() => {
      setLockoutRemaining((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [lockoutRemaining]);

    // When the lockout ends, clear the stale error and give a fresh set of attempts
    const wasLocked = useRef(false);
    useEffect(() => {
      if (lockoutRemaining > 0) {
        wasLocked.current = true;
        return;
      }
      if (wasLocked.current) {
        wasLocked.current = false;
        setError(null);
        setFailedAttempts(0);
      }
    }, [lockoutRemaining]);

  if (!isOpen) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (lockoutRemaining > 0) return;
    setError(null);

    // Scenario 1: Unlocking the Vault
    if (mode === 'unlock') {
      const val = validatePinFormat(pin);
      if (!val.isValid) {
        setError(val.error || 'Please enter a valid PIN.');
        return;
      }

      if (!securitySettings.pinHash || !securitySettings.pinSalt) {
        setError('Vault PIN is not configured. Please set up a PIN first.');
        return;
      }

      setLoading(true);
      try {
        const isValid = await verifyPin(pin, securitySettings.pinSalt, securitySettings.pinHash);
        if (isValid) {
          setFailedAttempts(0);
          onSuccess();
          onClose();
        } else {
          const nextAttempts = failedAttempts + 1;
          setFailedAttempts(nextAttempts);
          setPin('');
          if (nextAttempts >= 5) {
            setLockoutRemaining(30); // 30s lockout
            setError('Too many incorrect attempts. Vault locked for 30 seconds.');
          } else {
            setError(`Incorrect PIN. ${5 - nextAttempts} attempts remaining.`);
          }
        }
      } catch (err: any) {
        setError(err.message || 'Verification error occurred.');
      } finally {
        setLoading(false);
      }
      return;
    }

    // Scenario 2: Setting up a new PIN
    if (mode === 'setup') {
      const val = validatePinFormat(pin);
      if (!val.isValid) {
        setError(val.error || 'PIN must be 4 to 6 numeric digits.');
        return;
      }
      if (pin !== confirmPin) {
        setError('PIN confirmation does not match.');
        return;
      }

      setLoading(true);
      try {
        const salt = generateSalt(16);
        const hash = await hashPin(pin, salt);
        await database.saveVaultSecurity(userId, hash, salt);

        const newSec: VaultSecuritySettings = {
          hasPin: true,
          pinHash: hash,
          pinSalt: salt,
          updatedAt: Date.now(),
        };
        onSecurityUpdated?.(newSec);
        onSuccess();
        onClose();
      } catch (err: any) {
        setError(err.message || 'Failed to save vault PIN.');
      } finally {
        setLoading(false);
      }
      return;
    }

    // Scenario 3: Changing existing PIN
    if (mode === 'change') {
      if (!securitySettings.pinHash || !securitySettings.pinSalt) {
        setError('No active PIN found to change.');
        return;
      }

      setLoading(true);
      try {
        // Verify current PIN first
        const isCurrentValid = await verifyPin(currentPin, securitySettings.pinSalt, securitySettings.pinHash);
        if (!isCurrentValid) {
          setError('Current PIN is incorrect.');
          setLoading(false);
          return;
        }

        const val = validatePinFormat(pin);
        if (!val.isValid) {
          setError(val.error || 'New PIN must be 4 to 6 numeric digits.');
          setLoading(false);
          return;
        }

        if (pin !== confirmPin) {
          setError('New PIN confirmation does not match.');
          setLoading(false);
          return;
        }

        const salt = generateSalt(16);
        const hash = await hashPin(pin, salt);
        await database.saveVaultSecurity(userId, hash, salt);

        const newSec: VaultSecuritySettings = {
          hasPin: true,
          pinHash: hash,
          pinSalt: salt,
          updatedAt: Date.now(),
        };
        onSecurityUpdated?.(newSec);
        onSuccess();
        onClose();
      } catch (err: any) {
        setError(err.message || 'Failed to update vault PIN.');
      } finally {
        setLoading(false);
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 backdrop-blur-xs font-sans">
      <div
        className="w-full max-w-sm rounded-sm bg-[#0C0C0C] border border-[#2B2B2B] shadow-2xl p-6 relative animate-in fade-in zoom-in-95 duration-150"
        role="dialog"
        aria-modal="true"
        aria-labelledby="vault-modal-title"
      >
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute top-4 right-4 text-[#777777] hover:text-white transition-colors cursor-pointer"
          title="Close dialog"
        >
          <X className="w-4 h-4" />
        </button>

        {/* Modal Header */}
        <div className="text-center space-y-2 mb-6">
          <div className="w-12 h-12 rounded-full bg-[#1A160C] border border-[#423315] mx-auto flex items-center justify-center text-[#D4AF37]">
            {mode === 'unlock' ? (
              <KeyRound className="w-5 h-5" />
            ) : mode === 'setup' ? (
              <KeyRound className="w-5 h-5" />
            ) : (
              <ShieldCheck className="w-5 h-5" />
            )}
          </div>
          <h2 id="vault-modal-title" className="text-lg font-serif font-light text-[#F0F0F0]">
            {mode === 'unlock'
              ? 'Unlock Private Vault'
              : mode === 'setup'
              ? 'Set Up Vault PIN'
              : 'Change Vault PIN'}
          </h2>
          <p className="text-xs text-[#777777]">
            {mode === 'unlock'
              ? 'Enter your 4–6 digit PIN to view hidden reflections'
              : mode === 'setup'
              ? 'Create a 4–6 digit PIN to protect your private journal entries'
              : 'Enter your current PIN and choose a new 4–6 digit PIN'}
          </p>
        </div>

        {/* Error / Lockout Banner */}
        {error && (
          <div
            id="vault-pin-error-msg"
            className="mb-4 p-2.5 rounded-xs bg-[#241212] border border-rose-900/60 text-xs text-rose-300 flex items-start gap-2 animate-in shake"
          >
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
            <span className="leading-snug">{error}</span>
          </div>
        )}

        {lockoutRemaining > 0 && (
          <div className="mb-4 p-2.5 rounded-xs bg-[#241B0D] border border-amber-900/60 text-xs text-amber-300 flex items-center justify-between">
            <span>Rate limited: Security cooldown</span>
            <span className="font-mono font-bold">{lockoutRemaining}s</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Current PIN (Change Mode Only) */}
          {mode === 'change' && (
            <div className="space-y-1">
              <label className="text-[11px] font-mono text-[#999999] uppercase tracking-wider">
                Current PIN
              </label>
              <input
                type={showDigits ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                value={currentPin}
                onChange={(e) => setCurrentPin(e.target.value.replace(/\D/g, ''))}
                placeholder="Current 4–6 digits"
                className="w-full px-3 py-2 text-center text-sm font-mono tracking-widest rounded-xs bg-[#141414] border border-[#2B2B2B] focus:border-[#D4AF37] focus:outline-hidden text-white placeholder-[#555555]"
                required
              />
            </div>
          )}

          {/* Primary PIN Input */}
          <div className="space-y-1">
            <div className="flex items-center justify-between">
              <label className="text-[11px] font-mono text-[#999999] uppercase tracking-wider">
                {mode === 'change' ? 'New PIN' : 'PIN (4–6 Digits)'}
              </label>
              <button
                type="button"
                onClick={() => setShowDigits(!showDigits)}
                className="text-[10px] text-[#777777] hover:text-[#CCCCCC] flex items-center gap-1 cursor-pointer"
              >
                {showDigits ? <EyeOff className="w-3 h-3" /> : <Eye className="w-3 h-3" />}
                <span>{showDigits ? 'Hide' : 'Show'}</span>
              </button>
            </div>
            <input
              ref={inputRef}
              id="vault-pin-input"
              type={showDigits ? 'text' : 'password'}
              inputMode="numeric"
              pattern="[0-9]*"
              maxLength={6}
              disabled={lockoutRemaining > 0 || loading}
              value={pin}
              onChange={(e) => setPin(e.target.value.replace(/\D/g, ''))}
              placeholder="••••"
              className="w-full px-3 py-2.5 text-center text-lg font-mono tracking-[0.3em] rounded-xs bg-[#141414] border border-[#2B2B2B] focus:border-[#D4AF37] focus:bg-[#181818] focus:outline-hidden text-white placeholder-[#444444] disabled:opacity-40 transition-all"
              autoFocus
              required
            />
          </div>

          {/* Confirm PIN (Setup & Change Modes) */}
          {(mode === 'setup' || mode === 'change') && (
            <div className="space-y-1">
              <label className="text-[11px] font-mono text-[#999999] uppercase tracking-wider">
                Confirm PIN
              </label>
              <input
                id="vault-pin-confirm-input"
                type={showDigits ? 'text' : 'password'}
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={6}
                disabled={lockoutRemaining > 0 || loading}
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, ''))}
                placeholder="••••"
                className="w-full px-3 py-2.5 text-center text-lg font-mono tracking-[0.3em] rounded-xs bg-[#141414] border border-[#2B2B2B] focus:border-[#D4AF37] focus:bg-[#181818] focus:outline-hidden text-white placeholder-[#444444] disabled:opacity-40 transition-all"
                required
              />
            </div>
          )}

          {/* Visual Digit Counter */}
          <div className="flex justify-center gap-2 pt-1">
            {[0, 1, 2, 3, 4, 5].map((idx) => (
              <span
                key={idx}
                className={`w-2 h-2 rounded-full transition-all ${
                  idx < pin.length ? 'bg-[#D4AF37] scale-110' : 'bg-[#2B2B2B]'
                }`}
              />
            ))}
          </div>

          {/* Action Buttons */}
          <div className="pt-2 flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="flex-1 py-2 rounded-xs border border-[#262626] bg-[#141414] hover:bg-[#1F1F1F] text-xs font-sans text-[#888888] hover:text-white transition-colors cursor-pointer"
            >
              Cancel
            </button>
            <button
              id="vault-pin-submit-btn"
              type="submit"
              disabled={pin.length < 4 || lockoutRemaining > 0 || loading}
              className="flex-1 py-2 rounded-xs bg-[#D4AF37] hover:bg-[#E5C158] text-black font-sans font-bold text-xs uppercase tracking-wider transition-all disabled:opacity-30 disabled:pointer-events-none cursor-pointer flex items-center justify-center gap-1.5 shadow-xs active:scale-98"
            >
              {loading ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  <span>Verifying...</span>
                </>
              ) : mode === 'unlock' ? (
                <>
                  <Unlock className="w-3.5 h-3.5" />
                  <span>Unlock</span>
                </>
              ) : mode === 'setup' ? (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>Set PIN</span>
                </>
              ) : (
                <>
                  <KeyRound className="w-3.5 h-3.5" />
                  <span>Save PIN</span>
                </>
              )}
            </button>
          </div>
        </form>

        {/* Security Hygiene Notice */}
        <p className="text-[10px] text-center text-[#555555] font-mono mt-4">
          PIN-protected on this device with a salted hash • Zero plaintext storage
        </p>
      </div>
    </div>
  );
};
