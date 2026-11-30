// Mount once near the app root (layout/shell), NOT inside the queue page, so the auto-call
// keeps running and the announcement shows wherever the doctor is.
import { useEffect } from 'react';
import { useQueueStore } from './store';
import { callNextPatient, unlockAudio } from './audio';

export function useQueueRuntime({ shortcut = true }: { shortcut?: boolean } = {}) {
  // audio unlock on the first gesture
  useEffect(() => {
    const on = () => unlockAudio();
    window.addEventListener('pointerdown', on, { once: true });
    window.addEventListener('keydown', on, { once: true });
    return () => { window.removeEventListener('pointerdown', on); window.removeEventListener('keydown', on); };
  }, []);

  // the auto-call clock: when the countdown reaches zero, call the next patient
  useEffect(() => {
    const t = setInterval(() => {
      const q = useQueueStore.getState().queue;
      if (q.countdownEndsAt && !q.paused && Date.now() >= q.countdownEndsAt) callNextPatient();
    }, 200);
    return () => clearInterval(t);
  }, []);

  // Ctrl/Cmd + Shift + B = bring next patient
  useEffect(() => {
    if (!shortcut) return;
    const onKey = (e: KeyboardEvent) => {
      const ctrl = e.ctrlKey || e.metaKey;
      if (ctrl && e.shiftKey && (e.key === 'B' || e.key === 'b')) { e.preventDefault(); callNextPatient(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shortcut]);
}
