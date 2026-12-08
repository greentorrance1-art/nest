import { useCallback } from 'react';
import type { ActiveTimer, ActivityEvent, Category, EventData, Side } from '../../types';
import { backend } from '../../data';
import { useApp } from '../../state/AppState';
import { randomId } from '../../lib/ids';
import { CATEGORIES } from './categories';

/** Elapsed active time of a timer (excludes paused time). Timestamp-based → survives backgrounding. */
export function timerElapsed(t: ActiveTimer, now: number): number {
  const end = t.pausedAt ?? now;
  return Math.max(0, end - t.startedAt - t.pausedTotalMs);
}

/** Per-side totals including the currently running side. */
export function timerSides(t: ActiveTimer, now: number): { left: number; right: number } {
  const running = t.side && t.sideSince && !t.pausedAt ? Math.max(0, now - t.sideSince) : 0;
  return {
    left: t.leftMs + (t.side === 'left' ? running : 0),
    right: t.rightMs + (t.side === 'right' ? running : 0),
  };
}

export interface NewEventInput {
  type: Category;
  startAt: number;
  endAt?: number | null;
  data?: EventData;
  note?: string;
}

export function useTracking() {
  const { family, baby, user, displayName, timers, fire, showToast } = useApp();
  const fid = family?.id;

  const stamp = useCallback(() => ({ by: user?.uid ?? '', name: displayName, at: Date.now() }), [user?.uid, displayName]);

  const logEvent = useCallback((input: NewEventInput, message?: string) => {
    if (!fid || !baby) return;
    const s = stamp();
    const ev: ActivityEvent = {
      id: randomId(), babyId: baby.id, type: input.type, startAt: input.startAt, endAt: input.endAt ?? null,
      data: input.data ?? {}, note: input.note ?? '',
      createdBy: s.by, createdByName: s.name, createdAt: s.at, updatedBy: s.by, updatedByName: s.name, updatedAt: s.at,
    };
    fire(backend.saveEvent(fid, ev));
    showToast(message ?? `${CATEGORIES[input.type].label} logged`, { undo: () => fire(backend.deleteEvent(fid, ev.id)) });
    return ev;
  }, [fid, baby, stamp, fire, showToast]);

  const updateEvent = useCallback((prev: ActivityEvent, patch: Partial<Pick<ActivityEvent, 'startAt' | 'endAt' | 'data' | 'note'>>) => {
    if (!fid) return;
    const s = stamp();
    const { pending: _p, ...clean } = prev;
    void _p;
    const next: ActivityEvent = { ...clean, ...patch, updatedBy: s.by, updatedByName: s.name, updatedAt: s.at };
    fire(backend.saveEvent(fid, next));
    // Restores are stamped as the current user (security rules require updatedBy == you).
    showToast('Changes saved', { undo: () => fire(backend.saveEvent(fid, { ...clean, updatedBy: s.by, updatedByName: s.name, updatedAt: Date.now() })) });
  }, [fid, stamp, fire, showToast]);

  const removeEvent = useCallback((ev: ActivityEvent) => {
    if (!fid) return;
    const { pending: _p, ...clean } = ev;
    void _p;
    const s = stamp();
    fire(backend.deleteEvent(fid, ev.id));
    showToast('Entry deleted', { undo: () => fire(backend.saveEvent(fid, { ...clean, updatedBy: s.by, updatedByName: s.name, updatedAt: Date.now() })) });
  }, [fid, stamp, fire, showToast]);

  const timerFor = useCallback((type: Category) => timers.find((t) => t.type === type && t.babyId === baby?.id) ?? null, [timers, baby?.id]);

  const startTimer = useCallback((type: Category, side?: Side) => {
    if (!fid || !baby) return;
    const existing = timerFor(type);
    if (existing) return existing; // never two timers for one category
    const now = Date.now();
    const s = stamp();
    const t: ActiveTimer = {
      id: `${baby.id}_${type}`, babyId: baby.id, type, sessionId: randomId(), startedAt: now, pausedAt: null, pausedTotalMs: 0,
      side: side ?? null, sideSince: side ? now : null, leftMs: 0, rightMs: 0, startedBy: s.by, startedByName: s.name,
    };
    fire(backend.saveTimer(fid, t));
    return t;
  }, [fid, baby, timerFor, stamp, fire]);

  const pauseTimer = useCallback((t: ActiveTimer) => {
    if (!fid || t.pausedAt) return;
    const now = Date.now();
    const sides = timerSides(t, now);
    fire(backend.saveTimer(fid, { ...t, pausedAt: now, leftMs: sides.left, rightMs: sides.right, sideSince: null }));
  }, [fid, fire]);

  const resumeTimer = useCallback((t: ActiveTimer) => {
    if (!fid || !t.pausedAt) return;
    const now = Date.now();
    fire(backend.saveTimer(fid, { ...t, pausedAt: null, pausedTotalMs: t.pausedTotalMs + (now - t.pausedAt), sideSince: t.side ? now : null }));
  }, [fid, fire]);

  const switchSide = useCallback((t: ActiveTimer, side: Side) => {
    if (!fid || t.side === side) return;
    const now = Date.now();
    const sides = timerSides(t, now);
    if (t.pausedAt) {
      // Switching while paused resumes on the new side — matches how feeding actually happens.
      fire(backend.saveTimer(fid, { ...t, side, sideSince: now, leftMs: sides.left, rightMs: sides.right, pausedAt: null, pausedTotalMs: t.pausedTotalMs + (now - t.pausedAt) }));
    } else {
      fire(backend.saveTimer(fid, { ...t, side, sideSince: now, leftMs: sides.left, rightMs: sides.right }));
    }
  }, [fid, fire]);

  const stopTimer = useCallback((t: ActiveTimer) => {
    if (!fid) return;
    const now = Date.now();
    const end = t.pausedAt ?? now;
    const sides = timerSides(t, now);
    const s = stamp();
    const data: EventData = {};
    if (t.type === 'feeding') Object.assign(data, { method: 'breast', leftMs: sides.left, rightMs: sides.right, lastSide: t.side });
    if (t.type === 'pumping') Object.assign(data, { side: 'both', storage: 'none' });
    if (t.type === 'sleep') {
      const h = new Date(t.startedAt).getHours();
      data.kind = h >= 19 || h < 6 ? 'night' : 'nap';
    }
    // Keep the real start/end; record paused time so durations exclude it.
    if (t.pausedTotalMs) data.pausedMs = t.pausedTotalMs;
    const ev: ActivityEvent = {
      id: `t_${t.sessionId}`, babyId: t.babyId, type: t.type, startAt: t.startedAt, endAt: end, data, note: '',
      createdBy: t.startedBy, createdByName: t.startedByName, createdAt: t.startedAt, updatedBy: s.by, updatedByName: s.name, updatedAt: s.at,
    };
    fire(backend.finishTimer(fid, t.id, ev));
    showToast(`${CATEGORIES[t.type].label} saved`, {
      undo: () => { fire(backend.deleteEvent(fid, ev.id)); fire(backend.saveTimer(fid, t)); },
    });
    return ev;
  }, [fid, stamp, fire, showToast]);

  const discardTimer = useCallback((t: ActiveTimer) => {
    if (!fid) return;
    fire(backend.deleteTimer(fid, t.id));
    showToast('Timer discarded', { undo: () => fire(backend.saveTimer(fid, t)) });
  }, [fid, fire, showToast]);

  return { logEvent, updateEvent, removeEvent, timerFor, startTimer, pauseTimer, resumeTimer, switchSide, stopTimer, discardTimer };
}
