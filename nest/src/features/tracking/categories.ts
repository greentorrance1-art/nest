import type { ActivityEvent, Category, Units } from '../../types';
import type { IconName } from '../../components/Icon';
import { fmtDuration } from '../../lib/time';
import { fmtVolume } from '../../lib/units';

export interface CategoryMeta {
  label: string;
  color: string;      // CSS var
  icon: IconName;
  timer: boolean;     // supports a live timer
  activeLabel: string;
  lastVerb: string;   // "Fed", "Changed" …
}

export const CATEGORIES: Record<Category, CategoryMeta> = {
  sleep:       { label: 'Sleep',       color: 'var(--blue)',     icon: 'moon',        timer: true,  activeLabel: 'Sleeping',     lastVerb: 'Woke' },
  feeding:     { label: 'Feeding',     color: 'var(--peach)',    icon: 'bottle',      timer: true,  activeLabel: 'Feeding',      lastVerb: 'Fed' },
  diaper:      { label: 'Diaper',      color: 'var(--yellow)',   icon: 'diaper',      timer: false, activeLabel: '',             lastVerb: 'Changed' },
  pumping:     { label: 'Pumping',     color: 'var(--lavender)', icon: 'pump',        timer: true,  activeLabel: 'Pumping',      lastVerb: 'Pumped' },
  solids:      { label: 'Solids',      color: 'var(--rose)',     icon: 'spoon',       timer: false, activeLabel: '',             lastVerb: 'Ate' },
  tummy:       { label: 'Tummy Time',  color: 'var(--sage)',     icon: 'tummy',       timer: true,  activeLabel: 'Tummy time',   lastVerb: 'Tummy time' },
  bath:        { label: 'Bath',        color: 'var(--teal)',     icon: 'bath',        timer: false, activeLabel: '',             lastVerb: 'Bathed' },
  medication:  { label: 'Medication',  color: 'var(--sand)',     icon: 'pill',        timer: false, activeLabel: '',             lastVerb: 'Given' },
  temperature: { label: 'Temperature', color: 'var(--coral)',    icon: 'thermometer', timer: false, activeLabel: '',             lastVerb: 'Taken' },
  custom:      { label: 'Custom',      color: 'var(--stone)',    icon: 'sparkle',     timer: false, activeLabel: '',             lastVerb: 'Logged' },
};

export const CATEGORY_ORDER: Category[] = ['sleep', 'feeding', 'diaper', 'pumping', 'solids', 'tummy', 'bath', 'medication', 'temperature', 'custom'];

export const DIAPER_KINDS = [
  { value: 'wet', label: 'Wet' },
  { value: 'dirty', label: 'Dirty' },
  { value: 'both', label: 'Both' },
  { value: 'dry', label: 'Dry' },
] as const;

const str = (v: unknown) => (typeof v === 'string' ? v : '');
const num = (v: unknown) => (typeof v === 'number' && !isNaN(v) ? v : 0);
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function eventDuration(e: ActivityEvent): number {
  return e.endAt ? Math.max(0, e.endAt - e.startAt - num(e.data.pausedMs)) : 0;
}

/** Title for timeline rows, e.g. "Wet diaper", "Bottle". */
export function eventTitle(e: ActivityEvent): string {
  const d = e.data;
  switch (e.type) {
    case 'sleep': return d.kind === 'night' ? 'Night sleep' : 'Nap';
    case 'feeding': return d.method === 'bottle' ? 'Bottle' : 'Breastfeeding';
    case 'diaper': return d.kind === 'both' ? 'Wet + dirty diaper' : `${cap(str(d.kind) || 'wet')} diaper`;
    case 'custom': return str(d.name) || 'Custom';
    case 'medication': return str(d.name) || 'Medication';
    case 'solids': return str(d.food) || 'Solids';
    default: return CATEGORIES[e.type].label;
  }
}

/** One-line detail, e.g. "L 8m · R 6m", "4 oz · Fridge". */
export function eventDetail(e: ActivityEvent, units: Units): string {
  const d = e.data;
  const dur = eventDuration(e);
  const parts: string[] = [];
  switch (e.type) {
    case 'sleep':
    case 'tummy':
      if (dur) parts.push(fmtDuration(dur));
      break;
    case 'feeding':
      if (d.method === 'bottle') {
        if (num(d.amountMl)) parts.push(fmtVolume(num(d.amountMl), units));
        parts.push(d.milk === 'formula' ? 'Formula' : 'Breast milk');
      } else {
        if (num(d.leftMs)) parts.push(`L ${fmtDuration(num(d.leftMs))}`);
        if (num(d.rightMs)) parts.push(`R ${fmtDuration(num(d.rightMs))}`);
        if (!num(d.leftMs) && !num(d.rightMs) && dur) parts.push(fmtDuration(dur));
      }
      break;
    case 'diaper':
      if (str(d.observations)) parts.push(str(d.observations));
      break;
    case 'pumping':
      if (d.side) parts.push(d.side === 'both' ? 'Both sides' : `${cap(str(d.side))} side`);
      if (num(d.amountMl)) parts.push(fmtVolume(num(d.amountMl), units));
      if (dur) parts.push(fmtDuration(dur));
      if (d.storage && d.storage !== 'none') parts.push(d.storage === 'fed' ? 'Fed to baby' : cap(str(d.storage)));
      break;
    case 'solids':
      if (str(d.reaction)) parts.push(cap(str(d.reaction)));
      if (str(d.allergyObs)) parts.push(`Observed: ${str(d.allergyObs)}`);
      break;
    case 'bath':
      if (dur) parts.push(fmtDuration(dur));
      if (str(d.products)) parts.push(str(d.products));
      break;
    case 'medication':
      if (str(d.dose)) parts.push(str(d.dose));
      break;
    case 'temperature':
      if (num(d.value)) parts.push(`${d.value} °${d.unit === 'C' ? 'C' : 'F'}`);
      if (str(d.method)) parts.push(cap(str(d.method)));
      break;
    case 'custom':
      if (dur) parts.push(fmtDuration(dur));
      break;
  }
  return parts.join(' · ');
}

/** For sleep, "last" is when the baby woke; for everything else, when it started. */
export function lastReference(e: ActivityEvent): number {
  return e.type === 'sleep' && e.endAt ? e.endAt : e.startAt;
}
