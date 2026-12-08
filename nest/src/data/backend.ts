import type { ActiveTimer, ActivityEvent, AuthUser, Baby, Family, Invite, Member, Unsub, UserProfile } from '../types';

/**
 * Everything the UI needs from storage. Two implementations:
 *  - firebase.ts : production (Firebase Auth + Firestore, real-time, offline)
 *  - demo.ts     : local-only preview used when no Firebase config is present
 * Write methods resolve when the server acknowledges; when offline they stay
 * pending but the change is already visible locally, so the UI never awaits them
 * for display — it only uses them to surface errors.
 */
export interface Backend {
  mode: 'firebase' | 'demo';

  // Auth
  onAuth(cb: (u: AuthUser | null) => void): Unsub;
  signIn(email: string, password: string): Promise<void>;
  signUp(name: string, email: string, password: string): Promise<void>;
  signOut(): Promise<void>;
  resetPassword(email: string): Promise<void>;
  sendVerification(): Promise<void>;
  /** Reload the auth user and refresh the ID token (needed after verifying email). */
  refreshUser(): Promise<AuthUser | null>;

  // Profile & family
  watchProfile(uid: string, cb: (p: UserProfile | null) => void, onError: (e: Error) => void): Unsub;
  updateDisplayName(uid: string, familyId: string | null, name: string): Promise<void>;
  createFamily(user: AuthUser, displayName: string, familyName: string, baby: Omit<Baby, 'id'>): Promise<string>;
  redeemInvite(user: AuthUser, displayName: string, code: string): Promise<void>;
  watchFamily(familyId: string, cb: (f: Family | null) => void): Unsub;
  watchMembers(familyId: string, cb: (m: Member[]) => void): Unsub;
  watchBabies(familyId: string, cb: (b: Baby[]) => void): Unsub;
  saveBaby(familyId: string, baby: Baby): Promise<void>;

  // Invites
  createInvite(familyId: string, user: AuthUser, displayName: string, email: string): Promise<string>;
  watchInvites(familyId: string, cb: (i: Invite[]) => void): Unsub;
  revokeInvite(code: string): Promise<void>;

  // Activity
  watchEvents(familyId: string, from: number, to: number | null, cb: (e: ActivityEvent[]) => void, onError: (e: Error) => void): Unsub;
  saveEvent(familyId: string, ev: ActivityEvent): Promise<void>;
  deleteEvent(familyId: string, id: string): Promise<void>;
  watchTimers(familyId: string, cb: (t: ActiveTimer[]) => void): Unsub;
  saveTimer(familyId: string, t: ActiveTimer): Promise<void>;
  deleteTimer(familyId: string, id: string): Promise<void>;
  /** Atomically write the finished event and remove the timer. */
  finishTimer(familyId: string, timerId: string, ev: ActivityEvent): Promise<void>;

  /** Fires with true while there are local writes not yet on the server. */
  watchPendingWrites?(cb: (pending: boolean) => void): Unsub;
}

/** Friendly messages for Firebase error codes. */
export function errorMessage(e: unknown): string {
  const code = (e as { code?: string })?.code ?? '';
  const map: Record<string, string> = {
    'auth/invalid-credential': 'Email or password is incorrect.',
    'auth/wrong-password': 'Email or password is incorrect.',
    'auth/user-not-found': 'Email or password is incorrect.',
    'auth/email-already-in-use': 'An account with this email already exists. Try signing in.',
    'auth/weak-password': 'Use at least 8 characters for your password.',
    'auth/invalid-email': 'That email address doesn’t look right.',
    'auth/too-many-requests': 'Too many attempts. Wait a minute and try again.',
    'auth/network-request-failed': 'No connection. Check your internet and try again.',
    'permission-denied': 'You don’t have access to that. If you just joined, try signing out and back in.',
    'unavailable': 'You’re offline. Changes will sync when you reconnect.',
    'invite/not-found': 'That code isn’t valid for this email. Check the code and that you signed up with the invited email.',
    'invite/used': 'That invite has already been used.',
    'invite/expired': 'That invite has expired. Ask for a new one.',
    'invite/unverified': 'Verify your email address first, then try again.',
  };
  if (map[code]) return map[code];
  const msg = (e as Error)?.message;
  return msg && !msg.startsWith('Firebase') ? msg : 'Something went wrong. Please try again.';
}

export class AppError extends Error {
  code: string;
  constructor(code: string, message?: string) {
    super(message ?? code);
    this.code = code;
  }
}
