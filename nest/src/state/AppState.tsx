import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { ActiveTimer, ActivityEvent, AuthUser, Baby, Family, Member, ThemePref, Units, UserProfile } from '../types';
import { backend } from '../data';
import { errorMessage } from '../data/backend';
import { addDays, startOfDay } from '../lib/time';

export const RECENT_DAYS = 14;

export interface Prefs { theme: ThemePref; units: Units }
export interface ToastState { id: number; message: string; undo?: () => void; error?: boolean }

interface AppState {
  user: AuthUser | null;
  authReady: boolean;
  setUser: (u: AuthUser | null) => void;
  profile: UserProfile | null;
  profileReady: boolean;
  family: Family | null;
  members: Member[];
  babies: Baby[];
  baby: Baby | null;
  timers: ActiveTimer[];
  events: ActivityEvent[];      // last RECENT_DAYS days, newest first
  eventsReady: boolean;
  recentFrom: number;
  displayName: string;
  prefs: Prefs;
  setPrefs: (p: Partial<Prefs>) => void;
  toast: ToastState | null;
  showToast: (message: string, opts?: { undo?: () => void; error?: boolean }) => void;
  dismissToast: () => void;
  /** Run a write; surface errors as a toast. Never blocks the UI on network. */
  fire: (p: Promise<unknown>) => void;
  online: boolean;
  syncing: boolean;
}

const Ctx = createContext<AppState | null>(null);

function loadPrefs(): Prefs {
  try {
    const raw = localStorage.getItem('nest-prefs');
    if (raw) return { theme: 'system', units: 'us', ...JSON.parse(raw) };
  } catch { /* ignore */ }
  return { theme: 'system', units: 'us' };
}

export function AppStateProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AuthUser | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileReady, setProfileReady] = useState(false);
  const [family, setFamily] = useState<Family | null>(null);
  const [members, setMembers] = useState<Member[]>([]);
  const [babies, setBabies] = useState<Baby[]>([]);
  const [timers, setTimers] = useState<ActiveTimer[]>([]);
  const [events, setEvents] = useState<ActivityEvent[]>([]);
  const [eventsReady, setEventsReady] = useState(false);
  const [prefs, setPrefsState] = useState<Prefs>(loadPrefs);
  const [toast, setToast] = useState<ToastState | null>(null);
  const [online, setOnline] = useState(navigator.onLine);
  const [syncing, setSyncing] = useState(false);
  const [dayKey, setDayKey] = useState(() => startOfDay(Date.now()));
  const toastTimer = useRef<number | undefined>(undefined);

  // Auth
  useEffect(() => backend.onAuth((u) => { setUser(u); setAuthReady(true); }), []);

  // Profile
  useEffect(() => {
    setProfile(null); setProfileReady(false);
    if (!user) return;
    return backend.watchProfile(user.uid, (p) => { setProfile(p); setProfileReady(true); }, () => setProfileReady(true));
  }, [user?.uid]); // eslint-disable-line react-hooks/exhaustive-deps

  const familyId = profile?.familyId ?? null;

  // Family-scoped listeners
  useEffect(() => {
    setFamily(null); setMembers([]); setBabies([]); setTimers([]);
    if (!familyId) return;
    const offs = [
      backend.watchFamily(familyId, setFamily),
      backend.watchMembers(familyId, setMembers),
      backend.watchBabies(familyId, setBabies),
      backend.watchTimers(familyId, setTimers),
    ];
    return () => offs.forEach((f) => f());
  }, [familyId]);

  // Roll the recent window at midnight.
  useEffect(() => {
    const id = window.setInterval(() => {
      const k = startOfDay(Date.now());
      setDayKey((prev) => (prev === k ? prev : k));
    }, 60_000);
    return () => clearInterval(id);
  }, []);
  const recentFrom = useMemo(() => addDays(dayKey, -(RECENT_DAYS - 1)), [dayKey]);

  useEffect(() => {
    setEvents([]); setEventsReady(false);
    if (!familyId) return;
    return backend.watchEvents(familyId, recentFrom, null, (e) => { setEvents(e); setEventsReady(true); },
      (e) => { setEventsReady(true); showToastRef.current(errorMessage(e), { error: true }); });
  }, [familyId, recentFrom]);

  // Connectivity + pending writes
  useEffect(() => {
    const on = () => setOnline(true), off = () => setOnline(false);
    window.addEventListener('online', on); window.addEventListener('offline', off);
    const unsub = backend.watchPendingWrites?.(setSyncing);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); unsub?.(); };
  }, []);

  // Theme
  useEffect(() => {
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const apply = () => {
      const dark = prefs.theme === 'dark' || (prefs.theme === 'system' && mq.matches);
      document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    };
    apply();
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [prefs.theme]);

  const setPrefs = useCallback((p: Partial<Prefs>) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...p };
      try { localStorage.setItem('nest-prefs', JSON.stringify(next)); } catch { /* ignore */ }
      return next;
    });
  }, []);

  const dismissToast = useCallback(() => { clearTimeout(toastTimer.current); setToast(null); }, []);
  const showToast = useCallback((message: string, opts?: { undo?: () => void; error?: boolean }) => {
    clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, ...opts });
    toastTimer.current = window.setTimeout(() => setToast(null), opts?.undo ? 6000 : 3500);
  }, []);
  const showToastRef = useRef(showToast);
  showToastRef.current = showToast;

  const fire = useCallback((p: Promise<unknown>) => {
    p.catch((e) => showToastRef.current(errorMessage(e), { error: true }));
  }, []);

  const baby = babies[0] ?? null;
  const displayName = profile?.displayName || user?.displayName || user?.email?.split('@')[0] || 'Parent';

  const value: AppState = {
    user, authReady, setUser, profile, profileReady, family, members, babies, baby, timers, events, eventsReady,
    recentFrom, displayName, prefs, setPrefs, toast, showToast, dismissToast, fire, online, syncing,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp(): AppState {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp outside provider');
  return v;
}

/** Re-render on an interval; returns current time. */
export function useNow(intervalMs = 1000): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    const vis = () => setNow(Date.now());
    document.addEventListener('visibilitychange', vis);
    return () => { clearInterval(id); document.removeEventListener('visibilitychange', vis); };
  }, [intervalMs]);
  return now;
}
