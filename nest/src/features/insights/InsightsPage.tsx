import { useMemo, useState } from 'react';
import { Segmented } from '../../components/Fields';
import { useApp, useNow } from '../../state/AppState';
import { addDays, fmtDuration, fmtWeekday, startOfDay } from '../../lib/time';
import { fmtVolume } from '../../lib/units';
import { dayStats, type DayStats } from './stats';

type Metric = 'sleep' | 'feeds' | 'diapers' | 'tummy';
const METRICS = [
  { value: 'sleep', label: 'Sleep' }, { value: 'feeds', label: 'Feeds' },
  { value: 'diapers', label: 'Diapers' }, { value: 'tummy', label: 'Tummy' },
] as const;
const META: Record<Metric, { color: string; get: (s: DayStats) => number; fmt: (v: number) => string; title: string }> = {
  sleep:   { color: 'var(--blue)',   get: (s) => s.sleepMs, fmt: (v) => (v ? `${(v / 3600000).toFixed(1).replace(/\.0$/, '')}h` : '0'), title: 'Recorded sleep' },
  feeds:   { color: 'var(--peach)',  get: (s) => s.feeds,   fmt: String, title: 'Feedings' },
  diapers: { color: 'var(--yellow)', get: (s) => s.diapers, fmt: String, title: 'Diaper changes' },
  tummy:   { color: 'var(--sage)',   get: (s) => s.tummyMs, fmt: (v) => (v ? `${Math.round(v / 60000)}m` : '0'), title: 'Tummy time' },
};

export function InsightsPage() {
  const { events, baby, timers, prefs, eventsReady } = useApp();
  const now = useNow(60_000);
  const [metric, setMetric] = useState<Metric>('sleep');
  const today = startOfDay(now);

  const days = useMemo(() => Array.from({ length: 7 }, (_, i) => {
    const from = addDays(today, i - 6);
    return { from, stats: dayStats(events, baby?.id, from, addDays(from, 1), i === 6 ? timers : [], now) };
  }), [events, baby?.id, timers, today, now]);

  const m = META[metric];
  const values = days.map((d) => m.get(d.stats));
  const max = Math.max(...values, 1);
  const t = days[6].stats, y = days[5].stats;
  const week = days.reduce((acc, d) => ({ tummy: acc.tummy + d.stats.tummyCount, pumpMl: acc.pumpMl + d.stats.pumpMl, feeds: acc.feeds + d.stats.feeds }), { tummy: 0, pumpMl: 0, feeds: 0 });
  const recordedDays = days.filter((d) => d.stats.feeds + d.stats.diapers + d.stats.sleepCount > 0).length;

  const obs: string[] = [];
  if (t.feeds) obs.push(`${t.feeds} feeding${t.feeds === 1 ? '' : 's'} recorded so far today${y.feeds ? `; ${y.feeds} recorded all day yesterday` : ''}.`);
  if (t.sleepMs && y.sleepMs) obs.push(`Recorded sleep so far today is ${t.sleepMs >= y.sleepMs ? 'more than' : 'less than'} yesterday’s total of ${fmtDuration(y.sleepMs)}.`);
  if (t.diapers) obs.push(`${t.wet} wet and ${t.dirty} dirty diaper${t.dirty === 1 ? '' : 's'} recorded today.`);
  if (week.tummy) obs.push(`${week.tummy} tummy-time session${week.tummy === 1 ? '' : 's'} this week.`);
  if (week.pumpMl) obs.push(`${fmtVolume(week.pumpMl, prefs.units)} pumped in the last 7 days.`);
  if (recordedDays && recordedDays < 7) obs.push(`Only ${recordedDays} of the last 7 days have records, so trends may be incomplete.`);

  return (
    <div className="page">
      <header className="page-head"><div><h1>Insights</h1><p className="muted">Last 7 days</p></div></header>

      <section className="card card-pad" style={{ ['--c' as string]: m.color }}>
        <Segmented label="Metric" value={metric} options={METRICS} onChange={setMetric} />
        <div style={{ marginTop: 20 }}>
          <p className="eyebrow">{m.title} · 7-day avg</p>
          <p className="stat-value">{m.fmt(values.reduce((a, b) => a + b, 0) / 7)}</p>
        </div>
        <div className="bars" role="img" aria-label={`${m.title} per day for the last 7 days`}>
          {days.map((d, i) => (
            <div key={d.from} className={`bar${i === 6 ? ' today' : ''}`}>
              <b>{m.fmt(values[i])}</b>
              <i style={{ height: `${(values[i] / max) * 100}%` }} />
              <span>{fmtWeekday(d.from)}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Observations</h2>
        <div className="card card-pad">
          {!eventsReady ? <p className="muted">Loading…</p> : obs.length ? (
            <ul className="observations" style={{ margin: 0, padding: 0 }}>{obs.map((o) => <li key={o}>{o}</li>)}</ul>
          ) : <p className="muted">Log a few activities and simple observations will appear here.</p>}
        </div>
        <p className="disclaimer">Based only on what’s been recorded. These are summaries, not medical assessments — bring questions about feeding, sleep or growth to your pediatrician.</p>
      </section>
    </div>
  );
}
