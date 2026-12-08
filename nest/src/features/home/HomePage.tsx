import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import type { ActivityEvent, Category } from '../../types';
import { Icon } from '../../components/Icon';
import { Avatar } from '../../components/Fields';
import { useApp, useNow } from '../../state/AppState';
import { addDays, babyAge, fmtAgo, fmtDayLong, fmtDuration, fmtTimer, greeting, startOfDay } from '../../lib/time';
import { fmtVolume } from '../../lib/units';
import { CATEGORIES, CATEGORY_ORDER, eventDetail, lastReference } from '../tracking/categories';
import { EventSheet } from '../tracking/EventSheet';
import { timerElapsed, useTracking } from '../tracking/useTracking';
import { dayStats } from '../insights/stats';
import { ActiveTimerCard } from './ActiveTimerCard';

export function HomePage() {
  const { baby, events, timers, prefs, eventsReady } = useApp();
  const now = useNow(timers.length ? 1000 : 15_000);
  const tracking = useTracking();
  const [sheet, setSheet] = useState<Category | null>(null);

  const babyTimers = timers.filter((t) => t.babyId === baby?.id).sort((a, b) => a.startedAt - b.startedAt);
  const age = baby ? babyAge(baby.birthDate, baby.dueDate, now) : null;

  const latest = useMemo(() => {
    const m = new Map<Category, ActivityEvent>();
    for (const e of events) if (e.babyId === baby?.id && !m.has(e.type)) m.set(e.type, e); // events are newest-first
    return m;
  }, [events, baby?.id]);

  const today = startOfDay(now);
  const stats = useMemo(() => dayStats(events, baby?.id, today, addDays(today, 1), babyTimers, now), [events, baby?.id, today, babyTimers, now]);

  const lastFeed = latest.get('feeding');
  const nextSide = lastFeed?.data.lastSide === 'left' ? 'right' : 'left';

  function quickAction(type: Category) {
    const meta = CATEGORIES[type];
    if (type === 'feeding') { tracking.startTimer('feeding', nextSide); return; }
    if (meta.timer && type !== 'pumping') { tracking.startTimer(type); return; }
    setSheet(type);
  }

  if (!baby) return null;

  return (
    <div className="page">
      <header className="hero">
        <div>
          <p className="eyebrow">{greeting(now)}</p>
          <h1>{baby.name}</h1>
          <p className="sub">
            {age?.born ? <>Day {age.dayNumber} of your little adventure</> : age ? age.label : 'Add a birth date in the profile'}
          </p>
          <p className="faint small" style={{ marginTop: 4 }}>{age?.born && age.days >= 14 ? `${age.label} old · ` : ''}{fmtDayLong(now)}</p>
        </div>
        <Link to="/more/profile" aria-label="Baby profile"><Avatar name={baby.name} photo={baby.photo} size={60} /></Link>
      </header>

      <section className="now" aria-label="Current activity">
        {babyTimers.length > 0 ? (
          babyTimers.map((t) => <ActiveTimerCard key={t.id} timer={t} />)
        ) : (
          <div className="idle-card card">
            <div>
              <p className="eyebrow">Right now</p>
              <p style={{ fontWeight: 600, marginTop: 4 }}>{awakeLabel(latest.get('sleep'), now)}</p>
            </div>
            <div className="idle-actions">
              <button className="btn btn-secondary" onClick={() => tracking.startTimer('sleep')}><Icon name="moon" size={18} />Sleep</button>
              <button className="btn btn-primary" onClick={() => tracking.startTimer('feeding', nextSide)}><Icon name="bottle" size={18} />Feed {nextSide === 'left' ? 'L' : 'R'}</button>
            </div>
          </div>
        )}
      </section>

      <section className="section" aria-label="Quick tracking">
        <div className="section-head"><h2>Track</h2></div>
        <div className="quick-grid">
          {CATEGORY_ORDER.map((type) => {
            const meta = CATEGORIES[type];
            const live = babyTimers.find((t) => t.type === type);
            const last = latest.get(type);
            const actionIcon = meta.timer && type !== 'pumping' ? 'play' : 'plus';
            return (
              <div key={type} className={`quick-card${live ? ' live' : ''}`} style={{ ['--c' as string]: meta.color }}>
                <button className="quick-icon" style={{ border: 0 }} onClick={() => setSheet(type)} aria-label={`Open ${meta.label}`}>
                  <Icon name={meta.icon} size={20} />
                </button>
                <button onClick={() => setSheet(type)} style={{ all: 'unset', cursor: 'pointer', display: 'block' }}>
                  <div className="quick-name">{meta.label}</div>
                  <div className="quick-last num">
                    {live ? `In progress · ${fmtTimer(timerElapsed(live, now))}` : last ? lastLine(last, now, prefs.units) : eventsReady ? 'Nothing yet' : '…'}
                  </div>
                </button>
                {!live && (
                  <button className="icon-btn quick-action" onClick={() => quickAction(type)}
                    aria-label={actionIcon === 'play' ? `Start ${meta.label}${type === 'feeding' ? ` on ${nextSide}` : ''}` : `Log ${meta.label}`}>
                    <Icon name={actionIcon} size={actionIcon === 'play' ? 16 : 20} filled={actionIcon === 'play'} />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </section>

      <section className="section" aria-label="Today">
        <div className="section-head"><h2>Today</h2><Link className="small muted" to="/timeline">Timeline</Link></div>
        <div className="stats">
          <Stat color="var(--blue)" label="Sleep" value={fmtDuration(stats.sleepMs) || '0m'} sub={`${stats.sleepCount} session${stats.sleepCount === 1 ? '' : 's'}`} pct={stats.sleepMs / (24 * 3600000)} />
          <Stat color="var(--peach)" label="Feedings" value={String(stats.feeds)}
            sub={[stats.breastMs ? fmtDuration(stats.breastMs) + ' nursing' : '', stats.bottleMl ? fmtVolume(stats.bottleMl, prefs.units) + ' bottle' : ''].filter(Boolean).join(' · ') || 'None yet'} />
          <Stat color="var(--yellow)" label="Diapers" value={String(stats.diapers)} sub={`${stats.wet} wet · ${stats.dirty} dirty`} />
          <Stat color="var(--lavender)" label="Pumping" value={String(stats.pumps)} sub={stats.pumpMl ? fmtVolume(stats.pumpMl, prefs.units) : 'sessions'} />
          <Stat color="var(--sage)" label="Tummy time" value={fmtDuration(stats.tummyMs) || '0m'} sub={`${stats.tummyCount} session${stats.tummyCount === 1 ? '' : 's'}`} />
        </div>
        <p className="disclaimer">Totals reflect what’s been recorded, not everything that happened.</p>
      </section>

      {sheet && <EventSheet type={sheet} onClose={() => setSheet(null)} />}
    </div>
  );
}

function Stat({ label, value, sub, color, pct }: { label: string; value: string; sub: string; color: string; pct?: number }) {
  return (
    <div className="stat" style={{ ['--c' as string]: color }}>
      <div className="stat-label"><span className="dot" />{label}</div>
      <div className="stat-value">{value}</div>
      <div className="stat-sub">{sub}</div>
      {pct != null && <div className="meter"><i style={{ width: `${Math.min(100, pct * 100)}%` }} /></div>}
    </div>
  );
}

function lastLine(e: ActivityEvent, now: number, units: 'us' | 'metric'): string {
  const meta = CATEGORIES[e.type];
  const detail = eventDetail(e, units);
  const when = fmtAgo(lastReference(e), now);
  return `${meta.lastVerb} ${when}${detail ? ' · ' + detail : ''}`;
}

function awakeLabel(lastSleep: ActivityEvent | undefined, now: number): string {
  if (!lastSleep?.endAt) return 'No active timer';
  return `Awake for ${fmtDuration(now - lastSleep.endAt)}`;
}
