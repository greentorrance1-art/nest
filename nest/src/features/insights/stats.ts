import type { ActiveTimer, ActivityEvent } from '../../types';
import { overlap } from '../../lib/time';
import { eventDuration } from '../tracking/categories';
import { timerElapsed } from '../tracking/useTracking';

export interface DayStats {
  sleepMs: number;
  sleepCount: number;
  feeds: number;
  breastMs: number;
  bottleMl: number;
  wet: number;
  dirty: number;
  diapers: number;
  pumps: number;
  pumpMl: number;
  tummyMs: number;
  tummyCount: number;
}

const n = (v: unknown) => (typeof v === 'number' && !isNaN(v) ? v : 0);

/** Totals for [from, to). Sleep spanning midnight is split between days; active timers count live. */
export function dayStats(events: ActivityEvent[], babyId: string | undefined, from: number, to: number, timers: ActiveTimer[] = [], now = Date.now()): DayStats {
  const s: DayStats = { sleepMs: 0, sleepCount: 0, feeds: 0, breastMs: 0, bottleMl: 0, wet: 0, dirty: 0, diapers: 0, pumps: 0, pumpMl: 0, tummyMs: 0, tummyCount: 0 };
  for (const e of events) {
    if (babyId && e.babyId !== babyId) continue;
    if (e.type === 'sleep' && e.endAt) {
      const o = overlap(e.startAt, e.endAt, from, to);
      if (o > 0) {
        const total = e.endAt - e.startAt || 1;
        s.sleepMs += o * (eventDuration(e) / total); // scale out paused time
        if (e.startAt >= from && e.startAt < to) s.sleepCount++;
      }
      continue;
    }
    if (e.startAt < from || e.startAt >= to) continue;
    switch (e.type) {
      case 'feeding':
        s.feeds++;
        if (e.data.method === 'bottle') s.bottleMl += n(e.data.amountMl);
        else s.breastMs += n(e.data.leftMs) + n(e.data.rightMs) || eventDuration(e);
        break;
      case 'diaper':
        s.diapers++;
        if (e.data.kind === 'wet' || e.data.kind === 'both') s.wet++;
        if (e.data.kind === 'dirty' || e.data.kind === 'both') s.dirty++;
        break;
      case 'pumping': s.pumps++; s.pumpMl += n(e.data.amountMl); break;
      case 'tummy': s.tummyMs += eventDuration(e); s.tummyCount++; break;
    }
  }
  for (const t of timers) {
    if (babyId && t.babyId !== babyId) continue;
    if (t.type === 'sleep') s.sleepMs += overlap(Math.max(t.startedAt, now - timerElapsed(t, now)), now, from, to);
    if (t.type === 'tummy' && t.startedAt >= from) s.tummyMs += timerElapsed(t, now);
  }
  return s;
}
