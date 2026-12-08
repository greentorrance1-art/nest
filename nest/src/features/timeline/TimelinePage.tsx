import { useEffect, useMemo, useState } from 'react';
import type { ActivityEvent, Category } from '../../types';
import { Icon } from '../../components/Icon';
import { Sheet } from '../../components/Sheet';
import { useApp, useNow } from '../../state/AppState';
import { backend } from '../../data';
import { errorMessage } from '../../data/backend';
import { DAY, addDays, dateKey, fmtClock, fmtDayLong, isSameDay, overlap, parseDateKey, startOfDay } from '../../lib/time';
import { CATEGORIES, CATEGORY_ORDER, eventDetail, eventTitle } from '../tracking/categories';
import { EventSheet } from '../tracking/EventSheet';
import { timerElapsed } from '../tracking/useTracking';

/** Events for one local day — reuses the shared 14-day listener when possible. */
function useDayEvents(day: number): { events: ActivityEvent[]; ready: boolean } {
  const { events, eventsReady, recentFrom, family, showToast } = useApp();
  const inRecent = day >= recentFrom;
  const [older, setOlder] = useState<ActivityEvent[]>([]);
  const [olderReady, setOlderReady] = useState(false);
  useEffect(() => {
    if (inRecent || !family) return;
    setOlderReady(false);
    // Include the previous evening so overnight sleep shows on the ribbon.
    return backend.watchEvents(family.id, day - DAY / 2, addDays(day, 1), (e) => { setOlder(e); setOlderReady(true); },
      (e) => { setOlderReady(true); showToast(errorMessage(e), { error: true }); });
  }, [inRecent, family, day, showToast]);
  const source = inRecent ? events : older;
  const end = addDays(day, 1);
  const filtered = useMemo(() => source.filter((e) => (e.startAt >= day && e.startAt < end) || (e.endAt != null && e.startAt < day && e.endAt > day)), [source, day, end]);
  return { events: filtered, ready: inRecent ? eventsReady : olderReady };
}

export function TimelinePage() {
  const { baby, timers, prefs } = useApp();
  const now = useNow(30_000);
  const [day, setDay] = useState(() => startOfDay(Date.now()));
  const [filter, setFilter] = useState<Category | 'all'>('all');
  const [editing, setEditing] = useState<ActivityEvent | null>(null);
  const [adding, setAdding] = useState<Category | 'pick' | null>(null);
  const { events, ready } = useDayEvents(day);
  const isToday = isSameDay(day, now);
  const dayEnd = addDays(day, 1);

  const list = useMemo(() => events
    .filter((e) => e.babyId === baby?.id && (filter === 'all' || e.type === filter))
    .sort((a, b) => a.startAt - b.startAt), [events, baby?.id, filter]);

  const present = useMemo(() => new Set(events.filter((e) => e.babyId === baby?.id).map((e) => e.type)), [events, baby?.id]);
  const activeToday = isToday ? timers.filter((t) => t.babyId === baby?.id) : [];

  const pct = (ms: number) => `${((ms - day) / (dayEnd - day)) * 100}%`;

  return (
    <div className="page">
      <header className="page-head">
        <div><h1>Timeline</h1><p className="muted">{isToday ? 'Today' : fmtDayLong(day)}</p></div>
        <button className="btn btn-primary" onClick={() => setAdding('pick')}><Icon name="plus" size={18} />Add</button>
      </header>

      <div className="day-nav">
        <button className="icon-btn" aria-label="Previous day" onClick={() => setDay((d) => addDays(d, -1))}><Icon name="chevronLeft" size={20} /></button>
        <div className="date-label">
          {fmtDayLong(day)}
          <input type="date" aria-label="Pick a date" value={dateKey(day)} max={dateKey(now)} onChange={(e) => e.target.value && setDay(parseDateKey(e.target.value))} />
        </div>
        <button className="icon-btn" aria-label="Next day" disabled={isToday} style={{ opacity: isToday ? 0.35 : 1 }} onClick={() => !isToday && setDay((d) => addDays(d, 1))}><Icon name="chevronRight" size={20} /></button>
      </div>
      {!isToday && <button className="btn btn-ghost" style={{ alignSelf: 'center', marginTop: -16 }} onClick={() => setDay(startOfDay(Date.now()))}>Jump to today</button>}

      <section aria-label="24-hour overview">
        <div className="ribbon">
          {events.filter((e) => e.babyId === baby?.id).map((e) => {
            const color = CATEGORIES[e.type].color;
            if (e.endAt && overlap(e.startAt, e.endAt, day, dayEnd) > 0 && (e.type === 'sleep' || e.endAt - e.startAt > 10 * 60000)) {
              const s = Math.max(e.startAt, day), en = Math.min(e.endAt, dayEnd);
              return <i key={e.id} style={{ ['--c' as string]: color, left: pct(s), width: `calc(${pct(en)} - ${pct(s)})`, opacity: e.type === 'sleep' ? 1 : 0.85 }} />;
            }
            if (e.startAt < day) return null;
            return <i key={e.id} className="tick" style={{ ['--c' as string]: color, left: pct(e.startAt) }} />;
          })}
          {activeToday.map((t) => (
            <i key={t.id} style={{ ['--c' as string]: CATEGORIES[t.type].color, left: pct(Math.max(t.startedAt, day)), width: `calc(${pct(now)} - ${pct(Math.max(t.startedAt, day))})`, opacity: 0.6 }} />
          ))}
          {isToday && <i className="tick" style={{ ['--c' as string]: 'var(--text)', left: pct(now), width: 2 }} />}
        </div>
        <div className="ribbon-scale"><span>12a</span><span>6a</span><span>12p</span><span>6p</span><span>12a</span></div>
      </section>

      <div className="chips" role="group" aria-label="Filter by category">
        <button className="chip" aria-pressed={filter === 'all'} onClick={() => setFilter('all')}>All</button>
        {CATEGORY_ORDER.filter((c) => present.has(c) || filter === c).map((c) => (
          <button key={c} className="chip" aria-pressed={filter === c} onClick={() => setFilter(c)} style={{ ['--c' as string]: CATEGORIES[c].color }}>
            <span className="dot" />{CATEGORIES[c].label}
          </button>
        ))}
      </div>

      <section className="card" style={{ padding: '4px 16px 4px 12px' }}>
        {!ready ? <div className="empty">Loading…</div> : list.length === 0 && activeToday.length === 0 ? (
          <div className="empty">
            <Icon name="timeline" size={28} />
            <p>Nothing recorded {isToday ? 'yet today' : 'on this day'}.</p>
            <button className="btn btn-secondary" onClick={() => setAdding('pick')}>Add a missed activity</button>
          </div>
        ) : (
          <ul className="tl">
            {list.map((e) => (
              <li key={e.id}>
                <button className="tl-item" onClick={() => setEditing(e)} style={{ ['--c' as string]: CATEGORIES[e.type].color }}>
                  <span className="tl-time">{e.startAt < day ? 'Prev. day' : fmtClock(e.startAt)}</span>
                  <span className="tl-rail"><span className="dot" /></span>
                  <span className="tl-body">
                    <span className="tl-title">{eventTitle(e)}{e.pending && <span className="badge">Syncing</span>}</span>
                    <span className="tl-detail" style={{ display: 'block' }}>
                      {[e.endAt && e.type !== 'feeding' ? `${fmtClock(e.startAt)}–${fmtClock(e.endAt)}` : '', eventDetail(e, prefs.units)].filter(Boolean).join(' · ')}
                      <span className="faint">{e.endAt || eventDetail(e, prefs.units) ? ' · ' : ''}{e.createdByName || 'Parent'}</span>
                    </span>
                    {e.note && <span className="tl-note" style={{ display: 'block' }}>“{e.note}”</span>}
                  </span>
                </button>
              </li>
            ))}
            {activeToday.map((t) => (
              <li key={t.id}>
                <div className="tl-item" style={{ ['--c' as string]: CATEGORIES[t.type].color }}>
                  <span className="tl-time">{fmtClock(t.startedAt)}</span>
                  <span className="tl-rail"><span className="dot" /></span>
                  <span className="tl-body">
                    <span className="tl-title">{CATEGORIES[t.type].activeLabel}<span className="badge">In progress</span></span>
                    <span className="tl-detail" style={{ display: 'block' }}>{Math.round(timerElapsed(t, now) / 60000)} min so far · {t.startedByName}</span>
                  </span>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {editing && <EventSheet type={editing.type} event={editing} onClose={() => setEditing(null)} />}
      {adding === 'pick' && (
        <Sheet title="Add activity" onClose={() => setAdding(null)}>
          <div className="list">
            {CATEGORY_ORDER.map((c) => (
              <button key={c} className="list-row" onClick={() => setAdding(c)} style={{ ['--c' as string]: CATEGORIES[c].color }}>
                <span className="list-icon"><Icon name={CATEGORIES[c].icon} size={18} /></span>
                <span className="grow">{CATEGORIES[c].label}</span>
                <span className="chev"><Icon name="chevronRight" size={18} /></span>
              </button>
            ))}
          </div>
        </Sheet>
      )}
      {adding && adding !== 'pick' && (
        <EventSheet type={adding} defaultStart={isToday ? Date.now() : day + 12 * 3600000} onClose={() => setAdding(null)} />
      )}
    </div>
  );
}
