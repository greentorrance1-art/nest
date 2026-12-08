import type { ActiveTimer, ActivityEvent, AuthUser, Baby, Family, Invite, Member, UserProfile } from '../types';
import { inviteCode, normalizeCode, randomId } from '../lib/ids';
import { DAY, HOUR, MIN, addDays, dateKey, startOfDay } from '../lib/time';
import { AppError, type Backend } from './backend';

/**
 * Local-only backend used when no Firebase config is set. Lets you click through
 * the full app (e.g. in a preview) with realistic sample data. Nothing leaves the
 * browser and nothing syncs between devices in this mode.
 */
interface Store {
  user: AuthUser | null;
  profile: UserProfile | null;
  family: Family | null;
  members: Member[];
  babies: Baby[];
  invites: Invite[];
  events: ActivityEvent[];
  timers: ActiveTimer[];
}

const KEY = 'nest-demo-v1';
const DEMO_USER: AuthUser = { uid: 'demo-dad', email: 'dad@example.com', emailVerified: true, displayName: 'Dad' };

function seed(): Store {
  const now = Date.now();
  const fid = 'demo-family';
  const babyId = 'demo-baby';
  const birth = addDays(startOfDay(now), -11);
  const events: ActivityEvent[] = [];
  let seedN = 7;
  const rnd = () => ((seedN = (seedN * 16807) % 2147483647) / 2147483647);
  const who = () => (rnd() > 0.45 ? { by: 'demo-mom', name: 'Mom' } : { by: 'demo-dad', name: 'Dad' });
  const add = (type: ActivityEvent['type'], start: number, end: number | null, data: ActivityEvent['data'] = {}, note = '') => {
    if (start > now) return;
    const w = who();
    events.push({ id: randomId(), babyId, type, startAt: start, endAt: end && end > now ? now : end, data, note,
      createdBy: w.by, createdByName: w.name, createdAt: start, updatedBy: w.by, updatedByName: w.name, updatedAt: start });
  };
  for (let d = 6; d >= 0; d--) {
    const day = addDays(startOfDay(now), -d);
    let t = day + 20 * MIN;
    let side: 'left' | 'right' = 'left';
    while (t < day + DAY - HOUR) {
      const l = Math.round((6 + rnd() * 8) * MIN), r = Math.round((5 + rnd() * 8) * MIN);
      if (rnd() > 0.2) add('feeding', t, t + l + r, { method: 'breast', leftMs: side === 'left' ? l : r, rightMs: side === 'left' ? r : l, lastSide: side === 'left' ? 'right' : 'left' });
      else add('feeding', t, t + 15 * MIN, { method: 'bottle', milk: 'breast', amountMl: 60 + Math.round(rnd() * 4) * 15 });
      side = side === 'left' ? 'right' : 'left';
      const diaper = rnd();
      add('diaper', t + 28 * MIN, null, { kind: diaper > 0.7 ? 'both' : diaper > 0.35 ? 'wet' : 'dirty' });
      const sleepStart = t + 40 * MIN;
      const sleepLen = Math.round((1.1 + rnd() * 1.4) * HOUR);
      add('sleep', sleepStart, sleepStart + sleepLen, { kind: new Date(sleepStart).getHours() >= 19 || new Date(sleepStart).getHours() < 6 ? 'night' : 'nap' });
      if (rnd() > 0.65 && new Date(t).getHours() > 8 && new Date(t).getHours() < 19) add('tummy', sleepStart + sleepLen + 10 * MIN, sleepStart + sleepLen + 14 * MIN);
      t = sleepStart + sleepLen + 25 * MIN;
    }
    if (d % 2 === 0) add('pumping', day + 10 * HOUR, day + 10 * HOUR + 18 * MIN, { side: 'both', amountMl: 120 + Math.round(rnd() * 3) * 15, storage: 'fridge' });
    if (d === 2) add('bath', day + 18 * HOUR, day + 18 * HOUR + 12 * MIN, { products: 'Mild baby wash' });
  }
  // Drop the very latest sleep so the baby is "currently sleeping" via a live timer.
  events.sort((a, b) => b.startAt - a.startAt);
  const lastSleep = events.find((e) => e.type === 'sleep' && e.endAt && e.endAt >= now - 1);
  if (lastSleep) events.splice(events.indexOf(lastSleep), 1);
  const timers: ActiveTimer[] = [{
    id: `${babyId}_sleep`, babyId, type: 'sleep', sessionId: randomId(), startedAt: now - 32 * MIN, pausedAt: null, pausedTotalMs: 0,
    side: null, sideSince: null, leftMs: 0, rightMs: 0, startedBy: 'demo-mom', startedByName: 'Mom',
  }];
  return {
    user: DEMO_USER,
    profile: { uid: DEMO_USER.uid, displayName: 'Dad', email: DEMO_USER.email, familyId: fid },
    family: { id: fid, name: 'The Green Family', ownerUid: DEMO_USER.uid },
    members: [
      { uid: 'demo-dad', displayName: 'Dad', email: 'dad@example.com', role: 'owner' },
      { uid: 'demo-mom', displayName: 'Mom', email: 'mom@example.com', role: 'parent' },
    ],
    babies: [{
      id: babyId, name: 'Baby Green', birthDate: dateKey(birth), birthTime: '04:12', dueDate: null,
      birthWeightG: 3430, birthLengthCm: 51, photo: null, pediatrician: { name: '', practice: '', phone: '' },
      allergies: '', medicalNotes: '', emergencyContacts: '',
    }],
    invites: [],
    events,
    timers,
  };
}

export function createDemoBackend(): Backend {
  let store: Store;
  try {
    const raw = localStorage.getItem(KEY);
    store = raw ? (JSON.parse(raw) as Store) : seed();
  } catch { store = seed(); }

  const listeners = new Set<() => void>();
  const commit = () => {
    try { localStorage.setItem(KEY, JSON.stringify(store)); } catch { /* storage unavailable: keep in memory */ }
    listeners.forEach((f) => f());
  };
  const watch = (fn: () => void) => { listeners.add(fn); queueMicrotask(fn); return () => { listeners.delete(fn); }; };
  const ok = () => Promise.resolve();

  return {
    mode: 'demo',
    onAuth: (cb) => watch(() => cb(store.user)),
    signIn: async (email) => {
      store.user = { ...DEMO_USER, email: email || DEMO_USER.email };
      commit();
    },
    signUp: async (name, email) => {
      store = { ...seed(), user: { uid: 'demo-new', email, emailVerified: true, displayName: name },
        profile: { uid: 'demo-new', displayName: name, email, familyId: null }, family: null, members: [], babies: [], events: [], timers: [] };
      commit();
    },
    signOut: async () => { store.user = null; commit(); },
    resetPassword: ok,
    sendVerification: ok,
    refreshUser: async () => store.user,

    watchProfile: (_uid, cb) => watch(() => cb(store.profile)),
    updateDisplayName: async (uid, _fid, name) => {
      if (store.profile) store.profile.displayName = name;
      store.members = store.members.map((m) => (m.uid === uid ? { ...m, displayName: name } : m));
      commit();
    },
    createFamily: async (user, displayName, familyName, baby) => {
      const fid = 'fam-' + randomId(8);
      store.family = { id: fid, name: familyName, ownerUid: user.uid };
      store.members = [{ uid: user.uid, displayName, email: user.email, role: 'owner' }];
      store.babies = [{ id: randomId(), ...baby }];
      store.profile = { uid: user.uid, displayName, email: user.email, familyId: fid };
      commit();
      return fid;
    },
    redeemInvite: async (_user, _name, code) => {
      if (!store.invites.some((i) => i.code === normalizeCode(code))) throw new AppError('invite/not-found');
    },
    watchFamily: (_fid, cb) => watch(() => cb(store.family)),
    watchMembers: (_fid, cb) => watch(() => cb(store.members)),
    watchBabies: (_fid, cb) => watch(() => cb(store.babies)),
    saveBaby: async (_fid, baby) => { store.babies = store.babies.map((b) => (b.id === baby.id ? baby : b)); commit(); },

    createInvite: async (fid, user, displayName, email) => {
      const code = inviteCode();
      store.invites.push({ code, familyId: fid, email: email.toLowerCase(), createdBy: user.uid, createdByName: displayName, expiresAt: Date.now() + 7 * DAY, usedBy: null });
      commit();
      return code;
    },
    watchInvites: (_fid, cb) => watch(() => cb([...store.invites])),
    revokeInvite: async (code) => { store.invites = store.invites.filter((i) => i.code !== code); commit(); },

    watchEvents: (_fid, from, to, cb) =>
      watch(() => cb(store.events.filter((e) => e.startAt >= from && (to == null || e.startAt < to)).sort((a, b) => b.startAt - a.startAt))),
    saveEvent: async (_fid, ev) => { store.events = [...store.events.filter((e) => e.id !== ev.id), ev]; commit(); },
    deleteEvent: async (_fid, id) => { store.events = store.events.filter((e) => e.id !== id); commit(); },
    watchTimers: (_fid, cb) => watch(() => cb([...store.timers])),
    saveTimer: async (_fid, t) => { store.timers = [...store.timers.filter((x) => x.id !== t.id), t]; commit(); },
    deleteTimer: async (_fid, id) => { store.timers = store.timers.filter((x) => x.id !== id); commit(); },
    finishTimer: async (_fid, timerId, ev) => {
      store.timers = store.timers.filter((x) => x.id !== timerId);
      store.events = [...store.events.filter((e) => e.id !== ev.id), ev];
      commit();
    },
  };
}
