import { useMemo, useState } from 'react';
import type { ActivityEvent, Category, EventData, Side } from '../../types';
import { Sheet } from '../../components/Sheet';
import { Field, Segmented } from '../../components/Fields';
import { Icon } from '../../components/Icon';
import { useApp } from '../../state/AppState';
import { DAY, MIN, fmtAgo, fromLocalInput, isSameDay, toLocalInput } from '../../lib/time';
import { fromMl, toMl, volumeUnit } from '../../lib/units';
import { CATEGORIES, DIAPER_KINDS, eventDuration } from './categories';
import { useTracking } from './useTracking';

interface Props {
  type: Category;
  event?: ActivityEvent;     // editing
  defaultStart?: number;     // adding a missed activity on another day
  onClose: () => void;
}

type F = Record<string, string>;
const s = (v: unknown) => (v == null ? '' : String(v));
const minutes = (ms: number) => (ms ? String(Math.round(ms / MIN)) : '');

const SLEEP_KINDS = [{ value: 'nap', label: 'Nap' }, { value: 'night', label: 'Night' }] as const;
const MILK = [{ value: 'breast', label: 'Breast milk' }, { value: 'formula', label: 'Formula' }] as const;
const METHOD = [{ value: 'breast', label: 'Breast' }, { value: 'bottle', label: 'Bottle' }] as const;
const PUMP_SIDES = [{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }, { value: 'both', label: 'Both' }] as const;
const STORAGE = [{ value: 'fridge', label: 'Fridge' }, { value: 'freezer', label: 'Freezer' }, { value: 'fed', label: 'Fed' }, { value: 'none', label: '—' }] as const;
const REACTIONS = [{ value: 'loved', label: 'Loved' }, { value: 'liked', label: 'Liked' }, { value: 'neutral', label: 'Unsure' }, { value: 'disliked', label: 'Disliked' }] as const;
const TEMP_UNITS = [{ value: 'F', label: '°F' }, { value: 'C', label: '°C' }] as const;
const SIDES = [{ value: 'left', label: 'Left' }, { value: 'right', label: 'Right' }] as const;

function initialForm(type: Category, ev: ActivityEvent | undefined, start: number, units: 'us' | 'metric'): F {
  const d = ev?.data ?? {};
  const dur = ev ? eventDuration(ev) : 0;
  const hour = new Date(start).getHours();
  return {
    start: toLocalInput(ev?.startAt ?? start),
    end: toLocalInput(ev?.endAt ?? start),
    minutes: minutes(dur),
    kind: s(d.kind) || (type === 'sleep' ? (hour >= 19 || hour < 6 ? 'night' : 'nap') : 'wet'),
    method: s(d.method) || 'breast',
    milk: s(d.milk) || 'breast',
    amount: d.amountMl != null && d.amountMl !== '' ? String(fromMl(Number(d.amountMl), units)) : '',
    leftMin: minutes(Number(d.leftMs) || 0),
    rightMin: minutes(Number(d.rightMs) || 0),
    lastSide: s(d.lastSide) || 'left',
    side: s(d.side) || 'both',
    storage: s(d.storage) || 'fridge',
    food: s(d.food), reaction: s(d.reaction) || 'liked', allergyObs: s(d.allergyObs),
    products: s(d.products), name: s(d.name), dose: s(d.dose),
    value: s(d.value), unit: s(d.unit) || (units === 'us' ? 'F' : 'C'), tmethod: s(d.method) || 'rectal',
    observations: s(d.observations),
    note: ev?.note ?? '',
  };
}

export function EventSheet({ type, event, defaultStart, onClose }: Props) {
  const { prefs, events, baby } = useApp();
  const meta = CATEGORIES[type];
  const tracking = useTracking();
  const now = Date.now();
  const [f, setF] = useState<F>(() => initialForm(type, event, defaultStart ?? now, prefs.units));
  const [error, setError] = useState('');
  const set = (k: string) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  const editing = !!event;
  const isToday = isSameDay(defaultStart ?? now, now);
  const activeTimer = tracking.timerFor(type);
  const canStartTimer = !editing && isToday && meta.timer && !activeTimer;

  const lastFeed = useMemo(() => events.find((e) => e.type === 'feeding' && e.data.method === 'breast' && e.babyId === baby?.id), [events, baby?.id]);
  const nextSide: Side = lastFeed?.data.lastSide === 'left' ? 'right' : 'left';

  function build(): { startAt: number; endAt: number | null; data: EventData } | string {
    const startAt = fromLocalInput(f.start);
    if (isNaN(startAt)) return 'Enter a valid time.';
    if (startAt > Date.now() + MIN) return 'That time is in the future.';
    const mins = Number(f.minutes) || 0;
    const plus = (m: number) => (m > 0 ? startAt + m * MIN : null);
    const amountMl = f.amount ? Math.round(toMl(Number(f.amount), prefs.units)) : null;
    if (f.amount && (isNaN(Number(f.amount)) || Number(f.amount) < 0)) return 'Amount must be a number.';
    switch (type) {
      case 'sleep': {
        let endAt = fromLocalInput(f.end);
        if (isNaN(endAt)) return 'Enter when sleep ended.';
        if (endAt <= startAt) endAt += DAY; // crossed midnight
        if (endAt - startAt > DAY) return 'Sleep can’t be longer than 24 hours — check the times.';
        return { startAt, endAt, data: { kind: f.kind } };
      }
      case 'feeding':
        if (f.method === 'bottle') return { startAt, endAt: plus(mins), data: { method: 'bottle', milk: f.milk, amountMl } };
        {
          const l = (Number(f.leftMin) || 0) * MIN, r = (Number(f.rightMin) || 0) * MIN;
          if (!l && !r) return 'Enter minutes on at least one side.';
          return { startAt, endAt: startAt + l + r, data: { method: 'breast', leftMs: l, rightMs: r, lastSide: f.lastSide } };
        }
      case 'diaper': return { startAt, endAt: null, data: { kind: f.kind, observations: f.observations.trim() } };
      case 'pumping': return { startAt, endAt: plus(mins), data: { side: f.side, amountMl, storage: f.storage } };
      case 'solids':
        if (!f.food.trim()) return 'Enter the food.';
        return { startAt, endAt: null, data: { food: f.food.trim(), reaction: f.reaction, allergyObs: f.allergyObs.trim() } };
      case 'tummy':
        if (!mins) return 'Enter how many minutes.';
        return { startAt, endAt: plus(mins), data: {} };
      case 'bath': return { startAt, endAt: plus(mins), data: { products: f.products.trim() } };
      case 'medication':
        if (!f.name.trim()) return 'Enter the medication name.';
        return { startAt, endAt: null, data: { name: f.name.trim(), dose: f.dose.trim() } };
      case 'temperature': {
        const v = Number(f.value);
        if (!f.value || isNaN(v)) return 'Enter the reading.';
        return { startAt, endAt: null, data: { value: v, unit: f.unit, method: f.tmethod } };
      }
      case 'custom':
        if (!f.name.trim()) return 'Give this activity a name.';
        return { startAt, endAt: plus(mins), data: { name: f.name.trim() } };
    }
  }

  function save() {
    const r = build();
    if (typeof r === 'string') { setError(r); return; }
    if (event) tracking.updateEvent(event, { ...r, note: f.note.trim() });
    else tracking.logEvent({ type, ...r, note: f.note.trim() });
    onClose();
  }

  function quickDiaper(kind: string) {
    const startAt = fromLocalInput(f.start);
    tracking.logEvent({ type: 'diaper', startAt: isNaN(startAt) ? Date.now() : startAt, data: { kind, observations: f.observations.trim() }, note: f.note.trim() },
      `${DIAPER_KINDS.find((k) => k.value === kind)?.label} diaper logged`);
    onClose();
  }

  function start(side?: Side) {
    tracking.startTimer(type, side);
    onClose();
  }

  const unit = volumeUnit(prefs.units);
  const whenField = <Field label={type === 'sleep' ? 'Fell asleep' : 'Time'}><input className="input" type="datetime-local" value={f.start} onChange={(e) => set('start')(e.target.value)} /></Field>;
  const minutesField = (label = 'Duration (minutes)') => (
    <Field label={label}><input className="input" inputMode="numeric" type="number" min={0} value={f.minutes} onChange={(e) => set('minutes')(e.target.value)} placeholder="Optional" /></Field>
  );
  const noteField = <Field label="Note"><textarea className="input" value={f.note} onChange={(e) => set('note')(e.target.value)} placeholder="Optional" maxLength={1000} /></Field>;

  const quickDiaperMode = type === 'diaper' && !editing;

  return (
    <Sheet
      title={<><span className="quick-icon" style={{ ['--c' as string]: meta.color, width: 34, height: 34, borderRadius: 10 }}><Icon name={meta.icon} size={18} /></span>{editing ? `Edit ${meta.label.toLowerCase()}` : meta.label}</>}
      onClose={onClose}
      footer={quickDiaperMode ? undefined : (
        <>
          {editing && <button className="btn btn-danger" onClick={() => { tracking.removeEvent(event!); onClose(); }}><Icon name="trash" size={18} />Delete</button>}
          <button className="btn btn-primary btn-lg" onClick={save}>{editing ? 'Save changes' : 'Save'}</button>
        </>
      )}
    >
      {activeTimer && !editing && (
        <div className="banner"><Icon name="play" size={16} /> A {meta.label.toLowerCase()} timer is already running on Home.</div>
      )}

      {canStartTimer && type !== 'feeding' && (
        <button className="btn btn-primary btn-lg btn-block" onClick={() => start()}><Icon name="play" size={18} filled />Start {meta.activeLabel.toLowerCase()} timer</button>
      )}

      {type === 'feeding' && (
        <Segmented label="Feeding method" value={f.method as 'breast' | 'bottle'} options={METHOD} onChange={set('method')} />
      )}
      {canStartTimer && type === 'feeding' && f.method === 'breast' && (
        <div className="section">
          <div className="sides" style={{ marginBottom: 0 }}>
            {(['left', 'right'] as const).map((side) => (
              <button key={side} className="btn btn-lg" style={{ background: side === nextSide ? 'var(--primary)' : 'var(--surface-2)', color: side === nextSide ? 'var(--on-primary)' : 'var(--text)' }} onClick={() => start(side)}>
                <Icon name="play" size={16} filled /> {side === 'left' ? 'Left' : 'Right'}
              </button>
            ))}
          </div>
          {lastFeed && <p className="small muted">Last feed ended on the {String(lastFeed.data.lastSide ?? 'left')} side, {fmtAgo(lastFeed.startAt, now)}. Suggested: {nextSide}.</p>}
        </div>
      )}

      {(canStartTimer && !(type === 'feeding' && f.method === 'bottle')) && <p className="eyebrow">Or log one that already happened</p>}

      {quickDiaperMode ? (
        <>
          <div className="sides" style={{ gridTemplateColumns: '1fr 1fr', marginBottom: 0 }}>
            {DIAPER_KINDS.map((k) => (
              <button key={k.value} className="btn btn-lg btn-secondary" style={{ minHeight: 72 }} onClick={() => quickDiaper(k.value)}>{k.label}</button>
            ))}
          </div>
          <p className="small muted">Tap a type to log it. Change the time or add observations first if you need to.</p>
          {whenField}
          <Field label="Observations"><input className="input" value={f.observations} onChange={(e) => set('observations')(e.target.value)} placeholder="Optional — color, consistency, rash…" /></Field>
          {noteField}
        </>
      ) : (
        <div className="form">
          {type === 'diaper' && <Segmented label="Diaper type" value={f.kind} options={DIAPER_KINDS} onChange={set('kind')} />}
          {whenField}

          {type === 'sleep' && (
            <>
              <Field label="Woke up"><input className="input" type="datetime-local" value={f.end} onChange={(e) => set('end')(e.target.value)} /></Field>
              <Segmented label="Sleep type" value={f.kind as 'nap' | 'night'} options={SLEEP_KINDS} onChange={set('kind')} />
            </>
          )}

          {type === 'feeding' && f.method === 'breast' && (
            <>
              <div className="field-row">
                <Field label="Left (min)"><input className="input" type="number" inputMode="numeric" min={0} value={f.leftMin} onChange={(e) => set('leftMin')(e.target.value)} /></Field>
                <Field label="Right (min)"><input className="input" type="number" inputMode="numeric" min={0} value={f.rightMin} onChange={(e) => set('rightMin')(e.target.value)} /></Field>
              </div>
              <Field label="Finished on"><Segmented value={f.lastSide as Side} options={SIDES} onChange={set('lastSide')} /></Field>
            </>
          )}
          {type === 'feeding' && f.method === 'bottle' && (
            <>
              <Segmented label="Milk" value={f.milk as 'breast' | 'formula'} options={MILK} onChange={set('milk')} />
              <Field label={`Amount (${unit})`}><input className="input" type="number" inputMode="decimal" min={0} step="any" value={f.amount} onChange={(e) => set('amount')(e.target.value)} /></Field>
              {minutesField()}
            </>
          )}

          {type === 'diaper' && <Field label="Observations"><input className="input" value={f.observations} onChange={(e) => set('observations')(e.target.value)} placeholder="Optional" /></Field>}

          {type === 'pumping' && (
            <>
              <Field label="Side"><Segmented value={f.side} options={PUMP_SIDES} onChange={set('side')} /></Field>
              <div className="field-row">
                <Field label={`Amount (${unit})`}><input className="input" type="number" inputMode="decimal" min={0} step="any" value={f.amount} onChange={(e) => set('amount')(e.target.value)} /></Field>
                {minutesField('Minutes')}
              </div>
              <Field label="Stored in"><Segmented value={f.storage} options={STORAGE} onChange={set('storage')} /></Field>
            </>
          )}

          {type === 'solids' && (
            <>
              <Field label="Food"><input className="input" value={f.food} onChange={(e) => set('food')(e.target.value)} placeholder="e.g. Avocado" /></Field>
              <Field label="Reaction"><Segmented value={f.reaction} options={REACTIONS} onChange={set('reaction')} /></Field>
              <Field label="Possible allergic reaction observed" hint="Record what you saw. For any concerning symptoms, contact your pediatrician; call 911 for trouble breathing or swelling."><input className="input" value={f.allergyObs} onChange={(e) => set('allergyObs')(e.target.value)} placeholder="Optional — e.g. rash around mouth" /></Field>
            </>
          )}

          {type === 'tummy' && minutesField('Minutes')}
          {type === 'bath' && (<>{minutesField('Minutes')}<Field label="Products used"><input className="input" value={f.products} onChange={(e) => set('products')(e.target.value)} placeholder="Optional" /></Field></>)}

          {type === 'medication' && (
            <>
              <Field label="Medication"><input className="input" value={f.name} onChange={(e) => set('name')(e.target.value)} placeholder="Name as on the label" /></Field>
              <Field label="Dose given (as prescribed)"><input className="input" value={f.dose} onChange={(e) => set('dose')(e.target.value)} placeholder="e.g. 1.25 ml" /></Field>
              <p className="disclaimer">Nest records what you give; it does not suggest doses. Follow your pediatrician’s or pharmacist’s instructions.</p>
            </>
          )}

          {type === 'temperature' && (
            <>
              <div className="field-row">
                <Field label="Reading"><input className="input" type="number" inputMode="decimal" step="0.1" value={f.value} onChange={(e) => set('value')(e.target.value)} /></Field>
                <Field label="Unit"><Segmented value={f.unit as 'F' | 'C'} options={TEMP_UNITS} onChange={set('unit')} /></Field>
              </div>
              <Field label="Method">
                <select className="input" value={f.tmethod} onChange={(e) => set('tmethod')(e.target.value)}>
                  <option value="rectal">Rectal</option><option value="axillary">Underarm</option><option value="temporal">Forehead (temporal)</option>
                  <option value="ear">Ear</option><option value="oral">Oral</option>
                </select>
              </Field>
              <p className="disclaimer">Nest records readings only and doesn’t interpret them. For a newborn with a fever, call your pediatrician.</p>
            </>
          )}

          {type === 'custom' && (<><Field label="Activity"><input className="input" value={f.name} onChange={(e) => set('name')(e.target.value)} placeholder="e.g. Walk outside" /></Field>{minutesField()}</>)}

          {noteField}
          {error && <p className="error" role="alert">{error}</p>}
          {editing && <p className="faint small">Logged by {event!.createdByName || 'a parent'}{event!.updatedByName && event!.updatedAt !== event!.createdAt ? ` · edited by ${event!.updatedByName}` : ''}</p>}
        </div>
      )}
    </Sheet>
  );
}
