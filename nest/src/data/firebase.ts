import { initializeApp, type FirebaseOptions } from 'firebase/app';
import {
  createUserWithEmailAndPassword, getAuth, onAuthStateChanged, reload, sendEmailVerification,
  sendPasswordResetEmail, signInWithEmailAndPassword, signOut, updateProfile, type User,
} from 'firebase/auth';
import {
  Timestamp, collection, deleteDoc, doc, getDoc, initializeFirestore, onSnapshot,
  orderBy, persistentLocalCache, persistentMultipleTabManager, query, serverTimestamp, setDoc,
  where, writeBatch, type DocumentData, type DocumentSnapshot, type QueryConstraint,
} from 'firebase/firestore';
import type { ActiveTimer, ActivityEvent, AuthUser, Baby, EventData, Member } from '../types';
import { inviteCode, normalizeCode } from '../lib/ids';
import { DAY } from '../lib/time';
import { AppError, type Backend } from './backend';

const toAuthUser = (u: User): AuthUser => ({
  uid: u.uid, email: u.email ?? '', emailVerified: u.emailVerified, displayName: u.displayName,
});
const ms = (v: unknown): number => (v instanceof Timestamp ? v.toMillis() : typeof v === 'number' ? v : Date.now());
const ts = (v: number) => Timestamp.fromMillis(v);

function eventFromDoc(d: DocumentSnapshot<DocumentData>): ActivityEvent {
  const x = d.data()!;
  return {
    id: d.id, babyId: x.babyId, type: x.type, startAt: ms(x.startAt), endAt: x.endAt ? ms(x.endAt) : null,
    data: (x.data ?? {}) as EventData, note: x.note ?? '',
    createdBy: x.createdBy, createdByName: x.createdByName ?? '', createdAt: ms(x.createdAt),
    updatedBy: x.updatedBy ?? x.createdBy, updatedByName: x.updatedByName ?? '', updatedAt: ms(x.updatedAt),
    pending: d.metadata.hasPendingWrites,
  };
}

function babyFromDoc(d: DocumentSnapshot<DocumentData>): Baby {
  const x = d.data()!;
  return {
    id: d.id, name: x.name ?? '', birthDate: x.birthDate ?? null, birthTime: x.birthTime ?? null, dueDate: x.dueDate ?? null,
    birthWeightG: x.birthWeightG ?? null, birthLengthCm: x.birthLengthCm ?? null, photo: x.photo ?? null,
    pediatrician: { name: '', practice: '', phone: '', ...(x.pediatrician ?? {}) },
    allergies: x.allergies ?? '', medicalNotes: x.medicalNotes ?? '', emergencyContacts: x.emergencyContacts ?? '',
  };
}

export function createFirebaseBackend(config: FirebaseOptions): Backend {
  const app = initializeApp(config);
  const auth = getAuth(app); // IndexedDB persistence by default → sessions survive restarts
  const db = initializeFirestore(app, {
    localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }),
  });

  const family = (fid: string) => doc(db, 'families', fid);
  const sub = (fid: string, name: string) => collection(db, 'families', fid, name);

  let pending = 0;
  const pendingListeners = new Set<(p: boolean) => void>();
  const track = <T,>(p: Promise<T>): Promise<T> => {
    pending++; pendingListeners.forEach((f) => f(true));
    return p.finally(() => { pending--; if (pending === 0) pendingListeners.forEach((f) => f(false)); });
  };

  const eventDoc = (ev: ActivityEvent) => ({
    babyId: ev.babyId, type: ev.type, startAt: ts(ev.startAt), endAt: ev.endAt == null ? null : ts(ev.endAt),
    data: ev.data, note: ev.note,
    createdBy: ev.createdBy, createdByName: ev.createdByName, createdAt: ts(ev.createdAt),
    updatedBy: ev.updatedBy, updatedByName: ev.updatedByName, updatedAt: ts(ev.updatedAt),
  });
  const timerDoc = (t: ActiveTimer) => {
    const { id: _id, ...rest } = t;
    void _id;
    return rest;
  };

  return {
    mode: 'firebase',

    onAuth: (cb) => onAuthStateChanged(auth, (u) => cb(u ? toAuthUser(u) : null)),
    signIn: async (email, password) => { await signInWithEmailAndPassword(auth, email.trim(), password); },
    signUp: async (name, email, password) => {
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      await updateProfile(cred.user, { displayName: name });
      await setDoc(doc(db, 'users', cred.user.uid), {
        displayName: name, email: (cred.user.email ?? '').toLowerCase(), familyId: null, createdAt: serverTimestamp(),
      });
      try { await sendEmailVerification(cred.user); } catch { /* user can resend */ }
    },
    signOut: () => signOut(auth),
    resetPassword: (email) => sendPasswordResetEmail(auth, email.trim()),
    sendVerification: async () => { if (auth.currentUser) await sendEmailVerification(auth.currentUser); },
    refreshUser: async () => {
      const u = auth.currentUser;
      if (!u) return null;
      await reload(u);
      await u.getIdToken(true); // new token carries email_verified for security rules
      return toAuthUser(auth.currentUser!);
    },

    watchProfile: (uid, cb, onError) =>
      onSnapshot(doc(db, 'users', uid), (s) => {
        const x = s.data();
        cb(x ? { uid, displayName: x.displayName ?? '', email: x.email ?? '', familyId: x.familyId ?? null } : null);
      }, onError),

    updateDisplayName: async (uid, familyId, name) => {
      if (auth.currentUser) await updateProfile(auth.currentUser, { displayName: name });
      const b = writeBatch(db);
      b.set(doc(db, 'users', uid), { displayName: name }, { merge: true });
      if (familyId) b.update(doc(db, 'families', familyId, 'members', uid), { displayName: name });
      await track(b.commit());
    },

    createFamily: async (user, displayName, familyName, baby) => {
      const famRef = doc(collection(db, 'families'));
      const b = writeBatch(db);
      b.set(famRef, { name: familyName, ownerUid: user.uid, createdAt: serverTimestamp() });
      b.set(doc(famRef, 'members', user.uid), {
        displayName, email: user.email.toLowerCase(), role: 'owner', joinedAt: serverTimestamp(),
      });
      b.set(doc(collection(famRef, 'babies')), baby);
      b.set(doc(db, 'users', user.uid), {
        displayName, email: user.email.toLowerCase(), familyId: famRef.id, createdAt: serverTimestamp(),
      }, { merge: true });
      await b.commit();
      return famRef.id;
    },

    redeemInvite: async (user, displayName, rawCode) => {
      const code = normalizeCode(rawCode);
      if (!user.emailVerified) throw new AppError('invite/unverified');
      let snap;
      try { snap = await getDoc(doc(db, 'invites', code)); }
      catch { throw new AppError('invite/not-found'); } // rules deny unless the email matches
      if (!snap.exists()) throw new AppError('invite/not-found');
      const inv = snap.data();
      if (inv.usedBy) throw new AppError('invite/used');
      if (ms(inv.expiresAt) < Date.now()) throw new AppError('invite/expired');
      const fid = inv.familyId as string;
      const b = writeBatch(db);
      b.update(doc(db, 'invites', code), { usedBy: user.uid, usedAt: serverTimestamp() });
      b.set(doc(db, 'families', fid, 'members', user.uid), {
        displayName, email: user.email.toLowerCase(), role: 'parent', inviteCode: code, joinedAt: serverTimestamp(),
      });
      b.set(doc(db, 'users', user.uid), { displayName, email: user.email.toLowerCase(), familyId: fid }, { merge: true });
      await b.commit();
    },

    watchFamily: (fid, cb) =>
      onSnapshot(family(fid), (s) => {
        const x = s.data();
        cb(x ? { id: s.id, name: x.name, ownerUid: x.ownerUid } : null);
      }, () => cb(null)),

    watchMembers: (fid, cb) =>
      onSnapshot(sub(fid, 'members'), (s) =>
        cb(s.docs.map((d) => ({ uid: d.id, ...(d.data() as Omit<Member, 'uid'>) }))), () => cb([])),

    watchBabies: (fid, cb) =>
      onSnapshot(sub(fid, 'babies'), (s) => cb(s.docs.map(babyFromDoc)), () => cb([])),

    saveBaby: (fid, baby) => {
      const { id, ...rest } = baby;
      return track(setDoc(doc(db, 'families', fid, 'babies', id), rest));
    },

    createInvite: async (fid, user, displayName, email) => {
      const code = inviteCode();
      await setDoc(doc(db, 'invites', code), {
        familyId: fid, email: email.trim().toLowerCase(), createdBy: user.uid, createdByName: displayName,
        createdAt: serverTimestamp(), expiresAt: ts(Date.now() + 7 * DAY), usedBy: null,
      });
      return code;
    },

    watchInvites: (fid, cb) =>
      onSnapshot(query(collection(db, 'invites'), where('familyId', '==', fid)), (s) =>
        cb(s.docs.map((d) => {
          const x = d.data();
          return { code: d.id, familyId: x.familyId, email: x.email, createdBy: x.createdBy, createdByName: x.createdByName ?? '', expiresAt: ms(x.expiresAt), usedBy: x.usedBy ?? null };
        })), () => cb([])),

    revokeInvite: (code) => deleteDoc(doc(db, 'invites', code)),

    watchEvents: (fid, from, to, cb, onError) => {
      const cons: QueryConstraint[] = [where('startAt', '>=', ts(from))];
      if (to != null) cons.push(where('startAt', '<', ts(to)));
      cons.push(orderBy('startAt', 'desc'));
      return onSnapshot(query(sub(fid, 'events'), ...cons), { includeMetadataChanges: true },
        (s) => cb(s.docs.map(eventFromDoc)), onError);
    },
    saveEvent: (fid, ev) => track(setDoc(doc(db, 'families', fid, 'events', ev.id), eventDoc(ev))),
    deleteEvent: (fid, id) => track(deleteDoc(doc(db, 'families', fid, 'events', id))),

    watchTimers: (fid, cb) =>
      onSnapshot(sub(fid, 'timers'), (s) => cb(s.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<ActiveTimer, 'id'>) }))), () => cb([])),
    saveTimer: (fid, t) => track(setDoc(doc(db, 'families', fid, 'timers', t.id), timerDoc(t))),
    deleteTimer: (fid, id) => track(deleteDoc(doc(db, 'families', fid, 'timers', id))),
    finishTimer: (fid, timerId, ev) => {
      const b = writeBatch(db);
      b.set(doc(db, 'families', fid, 'events', ev.id), eventDoc(ev));
      b.delete(doc(db, 'families', fid, 'timers', timerId));
      return track(b.commit());
    },

    watchPendingWrites: (cb) => {
      pendingListeners.add(cb);
      cb(pending > 0);
      return () => { pendingListeners.delete(cb); };
    },
  };
}
