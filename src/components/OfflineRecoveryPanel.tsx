import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  FileText,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Upload,
} from 'lucide-react';
import { RecoverySnapshot, offlineSaveManager } from '../save/saveManager';
import { OfflineSaveState, RestoredSummary } from '../save/saveTypes';

interface OfflineRecoveryPanelProps {
  currentState: OfflineSaveState;
  onStateRestored: (summary: RestoredSummary) => void;
}

export const OfflineRecoveryPanel: React.FC<OfflineRecoveryPanelProps> = ({
  currentState,
  onStateRestored,
}) => {
  const [snapshot, setSnapshot] = useState<RecoverySnapshot>(() => offlineSaveManager.getSnapshot());
  const [restoreInput, setRestoreInput] = useState('');
  const [busyAction, setBusyAction] = useState<'export' | 'restore' | 'import' | null>(null);
  const [feedback, setFeedback] = useState<{ kind: 'success' | 'error'; message: string } | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    const unsubscribe = offlineSaveManager.subscribe(setSnapshot);
    if (!offlineSaveManager.getSnapshot().recoveryString) {
      void offlineSaveManager.getLiveRecoveryString(currentState);
    }
    return () => {
      unsubscribe();
      if (toastTimerRef.current !== null) {
        window.clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showFeedback = (kind: 'success' | 'error', message: string) => {
    setFeedback({ kind, message });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      toastTimerRef.current = null;
      setFeedback(null);
    }, 5000);
  };

  const copyText = async (value: string, label: string) => {
    if (!value) return;
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(value);
      } else {
        const area = document.createElement('textarea');
        area.value = value;
        area.style.position = 'fixed';
        area.style.opacity = '0';
        document.body.appendChild(area);
        area.select();
        document.execCommand('copy');
        document.body.removeChild(area);
      }
      showFeedback('success', `${label} copied to clipboard.`);
    } catch {
      showFeedback('error', `Could not copy ${label}. Select and copy it manually.`);
    }
  };

  const handleExportBackup = async () => {
    setBusyAction('export');
    try {
      const result = await offlineSaveManager.exportBackup(currentState);
      if (result.method === 'native_share') {
        showFeedback('success', `Backup exported (${result.filename}) and opened in Share sheet.`);
      } else if (result.method === 'native_file') {
        showFeedback('success', `Backup saved to Documents/${result.filename}.`);
      } else {
        showFeedback('success', `Downloaded ${result.filename}. Store it safely outside the app.`);
      }
    } catch (err) {
      showFeedback('error', err instanceof Error ? err.message : 'Failed to export backup file.');
    } finally {
      setBusyAction(null);
    }
  };

  const runRestore = async (rawPayload: string, source: 'restore' | 'import') => {
    setBusyAction(source);
    try {
      const summary = await offlineSaveManager.restoreFromRecoveryInput(rawPayload);
      onStateRestored(summary);
      setRestoreInput('');
      const migrationNote =
        summary.migratedFromVersion !== undefined
          ? ` (migrated v${summary.migratedFromVersion} → v${summary.state.saveVersion})`
          : '';
      showFeedback(
        'success',
        `Restored Level ${summary.restoredLevel} · ${summary.servantCount} Servants · Wave ${summary.bestWave}${migrationNote}`
      );
    } catch (err) {
      showFeedback(
        'error',
        err instanceof Error ? err.message : 'Invalid or corrupted Recovery Save String.'
      );
    } finally {
      setBusyAction(null);
    }
  };

  const handleImportFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      setRestoreInput(text.trim());
      await runRestore(text, 'import');
    } catch {
      showFeedback('error', 'Failed to read the selected backup file.');
    }
  };

  const formattedLastUpdated = snapshot.lastUpdated
    ? new Date(snapshot.lastUpdated).toLocaleString()
    : 'Not yet saved';

  return (
    <div className="space-y-3.5 rounded-xl border border-emerald-500/35 bg-stone-900/95 p-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <HardDrive className="h-4 w-4 text-emerald-300" />
          <h3 className="font-display text-sm font-bold text-stone-100">
            Offline Save &amp; Reinstall Recovery
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md border border-emerald-500/30 bg-emerald-950/60 px-2 py-0.5 font-mono-num text-[10px] font-bold text-emerald-300">
          <ShieldCheck className="h-3 w-3" />
          100% Offline · v{snapshot.saveVersion}
        </span>
      </div>

      <p className="text-[11px] leading-relaxed text-stone-400">
        Progress auto-saves locally to both <span className="text-stone-200">localStorage</span> and{' '}
        <span className="text-stone-200">IndexedDB</span>. Export or copy your encrypted{' '}
        <span className="font-mono text-amber-300">APO1-</span> Save String before uninstalling to restore
        with zero internet connection.
      </p>

      {/* Device ID */}
      <div className="space-y-1">
        <div className="flex items-center justify-between text-[11px]">
          <span className="inline-flex items-center gap-1.5 font-semibold uppercase tracking-wider text-stone-400">
            <Smartphone className="h-3.5 w-3.5 text-sky-300" />
            Device ID
          </span>
          <span className="font-mono-num text-[10px] text-stone-500">
            Saved: {formattedLastUpdated}
          </span>
        </div>
        <div className="flex items-center gap-2">
          <input
            type="text"
            readOnly
            aria-label="Persistent Device ID"
            value={snapshot.deviceId || 'Resolving Device ID...'}
            className="min-w-0 flex-1 rounded-lg border border-stone-700/80 bg-stone-950/90 px-2.5 py-2 font-mono text-xs text-stone-200 select-all focus:border-sky-400 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void copyText(snapshot.deviceId, 'Device ID')}
            disabled={!snapshot.deviceId}
            aria-label="Copy Device ID"
            className="inline-flex min-h-[40px] shrink-0 items-center justify-center rounded-lg border border-stone-700 bg-stone-800 px-3 text-xs font-bold text-stone-200 hover:bg-stone-700 disabled:opacity-50"
          >
            <Copy className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Live Recovery Save String */}
      <div className="space-y-1.5">
        <label
          htmlFor="apo-recovery-string"
          className="flex items-center justify-between text-[11px] font-semibold uppercase tracking-wider text-stone-400"
        >
          <span>Live Recovery Save String</span>
          <span className="font-mono text-[10px] font-normal text-emerald-400">AES-GCM + SHA-256</span>
        </label>
        <textarea
          id="apo-recovery-string"
          readOnly
          rows={2}
          value={snapshot.recoveryString || 'Generating encrypted recovery key...'}
          className="w-full resize-none rounded-lg border border-stone-700/80 bg-stone-950/90 p-2.5 font-mono text-[11px] leading-snug text-amber-200/95 break-all select-all focus:border-amber-400 focus:outline-none"
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void copyText(snapshot.recoveryString, 'Save String')}
            disabled={!snapshot.recoveryString}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-amber-400 px-3 text-xs font-extrabold text-stone-950 hover:bg-amber-300 active:scale-[0.98] disabled:opacity-50"
          >
            <Copy className="h-3.5 w-3.5" />
            <span>Copy Save String</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            disabled={busyAction !== null}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-emerald-500/40 bg-emerald-950/60 px-3 text-xs font-bold text-emerald-200 hover:bg-emerald-900/70 active:scale-[0.98] disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>{busyAction === 'export' ? 'Exporting...' : 'Export Backup (.txt)'}</span>
          </button>
        </div>
      </div>

      {/* Restore from Save String / Import Backup File */}
      <div className="space-y-2 border-t border-stone-800 pt-3">
        <label
          htmlFor="apo-restore-input"
          className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-stone-300"
        >
          <FileText className="h-3.5 w-3.5 text-sky-300" />
          <span>Restore from Save String</span>
        </label>
        <textarea
          id="apo-restore-input"
          rows={3}
          value={restoreInput}
          onChange={(e) => setRestoreInput(e.target.value)}
          placeholder="Paste your APO1-... Save String (or full backup .txt contents) here"
          className="w-full rounded-lg border border-stone-700 bg-stone-950/90 p-2.5 font-mono text-xs text-stone-100 placeholder:text-stone-500 focus:border-sky-400 focus:outline-none"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,text/plain"
          onChange={(e) => void handleImportFileChange(e)}
          className="hidden"
          aria-label="Import Backup File"
        />
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <button
            type="button"
            onClick={() => void runRestore(restoreInput, 'restore')}
            disabled={busyAction !== null || !restoreInput.trim()}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg bg-sky-500 px-3 text-xs font-extrabold text-stone-950 hover:bg-sky-400 active:scale-[0.98] disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${busyAction === 'restore' ? 'animate-spin' : ''}`} />
            <span>{busyAction === 'restore' ? 'Verifying...' : 'Restore Save String'}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busyAction !== null}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-lg border border-sky-500/40 bg-sky-950/50 px-3 text-xs font-bold text-sky-200 hover:bg-sky-900/60 active:scale-[0.98] disabled:opacity-50"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>{busyAction === 'import' ? 'Importing...' : 'Import Backup File'}</span>
          </button>
        </div>
      </div>

      {/* Inline status / toast feedback */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
            feedback.kind === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/80 text-emerald-200'
              : 'border-red-500/40 bg-red-950/80 text-red-200'
          }`}
        >
          {feedback.kind === 'success' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
          ) : (
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
          )}
          <span className="leading-snug font-medium">{feedback.message}</span>
        </div>
      )}
    </div>
  );
};
