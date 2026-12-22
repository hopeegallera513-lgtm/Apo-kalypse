import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangleIcon,
  CheckMedallionIcon,
  CopyTabletsIcon,
  DeviceSlateIcon,
  DownloadScrollIcon,
  FileLedgerIcon,
  HardDriveVaultIcon,
  RefreshCycleIcon,
  SafeZoneCrestIcon,
  UploadScrollIcon,
} from './FantasyIcons';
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
    void offlineSaveManager.getLiveRecoveryString(currentState);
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
    <div className="space-y-[calc(10*var(--ui-u))] rounded-[calc(12*var(--ui-u))] border border-[#cbbba0] bg-[#f7f2e7]/92 p-[calc(12*var(--ui-u))] text-[#3a3126]">
      <div className="flex flex-wrap items-center justify-between gap-[calc(6*var(--ui-u))]">
        <div className="flex items-center gap-[calc(6*var(--ui-u))]">
          <HardDriveVaultIcon className="h-[max(14px,calc(15*var(--ui-u)))] w-[max(14px,calc(15*var(--ui-u)))] text-[#0891b2]" />
          <h3 className="font-display text-[max(11.5px,calc(13.5*var(--ui-u)))] font-bold text-[#352c21]">
            Offline Save &amp; Recovery
          </h3>
        </div>
        <span className="inline-flex items-center gap-1 rounded-[calc(6*var(--ui-u))] border border-[#cbbba0] bg-[#ebe2cf] px-[calc(6*var(--ui-u))] py-[calc(2*var(--ui-u))] font-mono-num text-[max(9.5px,calc(10*var(--ui-u)))] font-bold text-[#0369a1]">
          <SafeZoneCrestIcon className="h-[max(10px,calc(11*var(--ui-u)))] w-[max(10px,calc(11*var(--ui-u)))]" />
          Offline · v{snapshot.saveVersion}
        </span>
      </div>

      <p className="text-[max(10px,calc(11*var(--ui-u)))] leading-snug text-[#6b5c48]">
        Auto-saves locally to <span className="font-semibold text-[#352c21]">localStorage</span> &amp;{' '}
        <span className="font-semibold text-[#352c21]">IndexedDB</span>. Copy or export your compact{' '}
        <span className="font-mono font-semibold text-amber-700">APO2-</span> string to restore offline.
      </p>

      {/* Device ID */}
      <div className="space-y-[calc(4*var(--ui-u))]">
        <div className="flex items-center justify-between text-[max(9.5px,calc(10.5*var(--ui-u)))]">
          <span className="inline-flex items-center gap-1 font-semibold uppercase tracking-wider text-[#5c4f3d]">
            <DeviceSlateIcon className="h-[max(11px,calc(12*var(--ui-u)))] w-[max(11px,calc(12*var(--ui-u)))] text-[#0369a1]" />
            Device ID
          </span>
          <span className="font-mono-num text-[max(9px,calc(10*var(--ui-u)))] text-[#75654f] truncate max-w-[calc(160*var(--ui-u))]">
            {formattedLastUpdated}
          </span>
        </div>
        <div className="flex items-center gap-[calc(6*var(--ui-u))]">
          <input
            type="text"
            readOnly
            aria-label="Persistent Device ID"
            value={snapshot.deviceId || 'Resolving Device ID...'}
            className="min-h-[var(--ui-hit-min)] min-w-0 flex-1 rounded-[calc(8*var(--ui-u))] border border-[#cbbba0] bg-[#faf6ee] px-[calc(8*var(--ui-u))] font-mono text-[max(10px,calc(11*var(--ui-u)))] text-[#352c21] select-all focus:border-[#0891b2] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => void copyText(snapshot.deviceId, 'Device ID')}
            disabled={!snapshot.deviceId}
            aria-label="Copy Device ID"
            className="ui-square-btn inline-flex h-[max(var(--ui-hit-min),calc(44*var(--ui-u)))] w-[max(var(--ui-hit-min),calc(44*var(--ui-u)))] shrink-0 items-center justify-center rounded-[calc(8*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] text-[#3a3126] hover:bg-white disabled:opacity-50"
          >
            <CopyTabletsIcon className="h-[max(14px,calc(15*var(--ui-u)))] w-[max(14px,calc(15*var(--ui-u)))]" />
          </button>
        </div>
      </div>

      {/* Live Recovery Save String */}
      <div className="space-y-[calc(5*var(--ui-u))]">
        <label
          htmlFor="apo-recovery-string"
          className="flex items-center justify-between text-[max(9.5px,calc(10.5*var(--ui-u)))] font-semibold uppercase tracking-wider text-[#5c4f3d]"
        >
          <span>Recovery Save String</span>
          <span className="font-mono text-[max(9px,calc(10*var(--ui-u)))] font-semibold text-emerald-700">
            {snapshot.recoveryString ? `${snapshot.recoveryString.length} chars · ` : ''}AES-GCM
          </span>
        </label>
        <textarea
          id="apo-recovery-string"
          readOnly
          rows={2}
          value={snapshot.recoveryString || 'Generating encrypted recovery key...'}
          className="w-full resize-none rounded-[calc(8*var(--ui-u))] border border-[#cbbba0] bg-[#faf6ee] p-[calc(8*var(--ui-u))] font-mono text-[max(10px,calc(10.5*var(--ui-u)))] leading-snug text-[#5c4f3d] break-all select-all focus:border-[#0891b2] focus:outline-none"
        />
        <div className="grid grid-cols-2 gap-[calc(6*var(--ui-u))]">
          <button
            type="button"
            onClick={() => void copyText(snapshot.recoveryString, 'Save String')}
            disabled={!snapshot.recoveryString}
            className="inline-flex min-h-[var(--ui-hit-min)] items-center justify-center gap-[calc(5*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-extrabold text-white hover:bg-[#0e7490] active:scale-[0.98] disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660]"
          >
            <CopyTabletsIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))] shrink-0" />
            <span className="truncate">Copy String</span>
          </button>
          <button
            type="button"
            onClick={() => void handleExportBackup()}
            disabled={busyAction !== null}
            className="inline-flex min-h-[var(--ui-hit-min)] items-center justify-center gap-[calc(5*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-bold text-[#3a3126] hover:bg-white active:scale-[0.98] disabled:opacity-50"
          >
            <DownloadScrollIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))] shrink-0" />
            <span className="truncate">{busyAction === 'export' ? 'Exporting...' : 'Export .txt'}</span>
          </button>
        </div>
      </div>

      {/* Restore from Save String / Import Backup File */}
      <div className="space-y-[calc(6*var(--ui-u))] border-t border-[#d4c7af] pt-[calc(8*var(--ui-u))]">
        <label
          htmlFor="apo-restore-input"
          className="flex items-center gap-1 text-[max(9.5px,calc(10.5*var(--ui-u)))] font-semibold uppercase tracking-wider text-[#5c4f3d]"
        >
          <FileLedgerIcon className="h-[max(11px,calc(12*var(--ui-u)))] w-[max(11px,calc(12*var(--ui-u)))] text-[#0369a1]" />
          <span>Restore from Save String</span>
        </label>
        <textarea
          id="apo-restore-input"
          rows={2}
          value={restoreInput}
          onChange={(e) => setRestoreInput(e.target.value)}
          placeholder="Paste APO2-... / APO1-... Save String or backup .txt"
          className="w-full rounded-[calc(8*var(--ui-u))] border border-[#cbbba0] bg-[#faf6ee] p-[calc(8*var(--ui-u))] font-mono text-[max(10px,calc(11*var(--ui-u)))] text-[#352c21] placeholder:text-[#8c7b64] focus:border-[#0891b2] focus:outline-none"
        />
        <input
          ref={fileInputRef}
          type="file"
          accept=".txt,text/plain"
          onChange={(e) => void handleImportFileChange(e)}
          className="hidden"
          aria-label="Import Backup File"
        />
        <div className="grid grid-cols-2 gap-[calc(6*var(--ui-u))]">
          <button
            type="button"
            onClick={() => void runRestore(restoreInput, 'restore')}
            disabled={busyAction !== null || !restoreInput.trim()}
            className="inline-flex min-h-[var(--ui-hit-min)] items-center justify-center gap-[calc(5*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#0e7490] bg-[#0891b2] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-extrabold text-white hover:bg-[#0e7490] active:scale-[0.98] disabled:border-[#c2b59b] disabled:bg-[#d5cab4] disabled:text-[#847660]"
          >
            <RefreshCycleIcon className={`h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))] shrink-0 ${busyAction === 'restore' ? 'animate-spin' : ''}`} />
            <span className="truncate">{busyAction === 'restore' ? 'Verifying...' : 'Restore'}</span>
          </button>
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={busyAction !== null}
            className="inline-flex min-h-[var(--ui-hit-min)] items-center justify-center gap-[calc(5*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border border-[#b49d76] bg-[#faf6ee] px-[calc(8*var(--ui-u))] text-[max(10.5px,calc(11.5*var(--ui-u)))] font-bold text-[#3a3126] hover:bg-white active:scale-[0.98] disabled:opacity-50"
          >
            <UploadScrollIcon className="h-[max(12px,calc(13*var(--ui-u)))] w-[max(12px,calc(13*var(--ui-u)))] shrink-0" />
            <span className="truncate">{busyAction === 'import' ? 'Importing...' : 'Import .txt'}</span>
          </button>
        </div>
      </div>

      {/* Inline status / toast feedback */}
      {feedback && (
        <div
          role="status"
          aria-live="polite"
          className={`flex items-start gap-[calc(6*var(--ui-u))] rounded-[calc(8*var(--ui-u))] border px-[calc(10*var(--ui-u))] py-[calc(6*var(--ui-u))] text-[max(10px,calc(11*var(--ui-u)))] ${
            feedback.kind === 'success'
              ? 'border-[#38bdf8]/60 bg-[#e0f2fe]/95 text-[#0c4a6e]'
              : 'border-red-400/60 bg-red-50/95 text-red-800'
          }`}
        >
          {feedback.kind === 'success' ? (
            <CheckMedallionIcon className="mt-0.5 h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] shrink-0 text-[#0891b2]" />
          ) : (
            <AlertTriangleIcon className="mt-0.5 h-[max(13px,calc(14*var(--ui-u)))] w-[max(13px,calc(14*var(--ui-u)))] shrink-0 text-red-600" />
          )}
          <span className="leading-snug font-medium">{feedback.message}</span>
        </div>
      )}
    </div>
  );
};
