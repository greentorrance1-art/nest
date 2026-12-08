/**
 * Security-rule tests. Run with:  npm run test:rules
 * (starts the Firestore emulator via firebase-tools; needs Java 11+ installed)
 */
import { readFileSync } from 'node:fs';
import { afterAll, beforeAll, beforeEach, describe, it } from 'vitest';
import { assertFails, assertSucceeds, initializeTestEnvironment, type RulesTestEnvironment } from '@firebase/rules-unit-testing';
import { Timestamp, doc, getDoc, serverTimestamp, setDoc, writeBatch, collection, query, where, getDocs } from 'firebase/firestore';

let env: RulesTestEnvironment;
const FID = 'fam1';
const DAY = 86_400_000;

const dad = () => env.authenticatedContext('dad', { email: 'dad@example.com', email_verified: true }).firestore();
const mom = (verified = true) => env.authenticatedContext('mom', { email: 'mom@example.com', email_verified: verified }).firestore();
const stranger = () => env.authenticatedContext('eve', { email: 'eve@example.com', email_verified: true }).firestore();
const anon = () => env.unauthenticatedContext().firestore();

async function createFamilyAsDad() {
  const db = dad();
  const b = writeBatch(db);
  b.set(doc(db, 'families', FID), { name: 'Greens', ownerUid: 'dad', createdAt: serverTimestamp() });
  b.set(doc(db, 'families', FID, 'members', 'dad'), { displayName: 'Dad', email: 'dad@example.com', role: 'owner', joinedAt: serverTimestamp() });
  b.set(doc(db, 'families', FID, 'babies', 'b1'), { name: 'Baby Green' });
  b.set(doc(db, 'users', 'dad'), { displayName: 'Dad', email: 'dad@example.com', familyId: FID, createdAt: serverTimestamp() });
  return b.commit();
}

async function inviteMom(code = 'ABCDEFGHJK') {
  return setDoc(doc(dad(), 'invites', code), {
    familyId: FID, email: 'mom@example.com', createdBy: 'dad', createdByName: 'Dad', createdAt: serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + 7 * DAY), usedBy: null,
  });
}

function joinBatch(db: ReturnType<typeof mom>, code = 'ABCDEFGHJK', consume = true) {
  const b = writeBatch(db);
  if (consume) b.update(doc(db, 'invites', code), { usedBy: 'mom', usedAt: serverTimestamp() });
  b.set(doc(db, 'families', FID, 'members', 'mom'), { displayName: 'Mom', email: 'mom@example.com', role: 'parent', inviteCode: code, joinedAt: serverTimestamp() });
  b.set(doc(db, 'users', 'mom'), { displayName: 'Mom', email: 'mom@example.com', familyId: FID }, { merge: true });
  return b.commit();
}

const event = (by: string) => ({
  babyId: 'b1', type: 'diaper', startAt: Timestamp.now(), endAt: null, data: { kind: 'wet' }, note: '',
  createdBy: by, createdByName: by, createdAt: Timestamp.now(), updatedBy: by, updatedByName: by, updatedAt: Timestamp.now(),
});

beforeAll(async () => {
  env = await initializeTestEnvironment({ projectId: 'demo-nest', firestore: { rules: readFileSync('firestore.rules', 'utf8') } });
});
afterAll(() => env.cleanup());
beforeEach(() => env.clearFirestore());

describe('family creation', () => {
  it('lets a signed-in user create a family atomically', async () => { await assertSucceeds(createFamilyAsDad()); });
  it('blocks anonymous access entirely', async () => {
    await createFamilyAsDad();
    await assertFails(getDoc(doc(anon(), 'families', FID)));
    await assertFails(getDoc(doc(anon(), 'families', FID, 'events', 'x')));
  });
  it('blocks claiming ownership of an existing family', async () => {
    await createFamilyAsDad();
    const db = stranger();
    await assertFails(setDoc(doc(db, 'families', FID, 'members', 'eve'), { displayName: 'Eve', email: 'eve@example.com', role: 'owner', joinedAt: serverTimestamp() }));
  });
  it('blocks pointing your profile at a family you are not in', async () => {
    await createFamilyAsDad();
    await assertFails(setDoc(doc(stranger(), 'users', 'eve'), { displayName: 'Eve', email: 'eve@example.com', familyId: FID, createdAt: serverTimestamp() }));
  });
});

describe('data isolation', () => {
  it('members can read and write; strangers cannot', async () => {
    await createFamilyAsDad();
    await assertSucceeds(setDoc(doc(dad(), 'families', FID, 'events', 'e1'), event('dad')));
    await assertSucceeds(getDoc(doc(dad(), 'families', FID, 'events', 'e1')));
    await assertFails(getDoc(doc(stranger(), 'families', FID, 'events', 'e1')));
    await assertFails(setDoc(doc(stranger(), 'families', FID, 'events', 'e2'), event('eve')));
    await assertFails(getDoc(doc(stranger(), 'families', FID, 'babies', 'b1')));
  });
  it('rejects events stamped as someone else', async () => {
    await createFamilyAsDad();
    await assertFails(setDoc(doc(dad(), 'families', FID, 'events', 'e1'), { ...event('dad'), updatedBy: 'mom' }));
  });
});

describe('invitations', () => {
  it('only members can create invites', async () => {
    await createFamilyAsDad();
    await assertSucceeds(inviteMom());
    await assertFails(setDoc(doc(stranger(), 'invites', 'ZZZZZZZZZZ'), { familyId: FID, email: 'eve@example.com', createdBy: 'eve', createdByName: 'Eve', createdAt: serverTimestamp(), expiresAt: Timestamp.fromMillis(Date.now() + DAY), usedBy: null }));
  });
  it('invite is readable only by the invited email or family members', async () => {
    await createFamilyAsDad(); await inviteMom();
    await assertSucceeds(getDoc(doc(mom(), 'invites', 'ABCDEFGHJK')));
    await assertFails(getDoc(doc(stranger(), 'invites', 'ABCDEFGHJK')));
    await assertFails(getDocs(collection(stranger(), 'invites')));
    await assertSucceeds(getDocs(query(collection(dad(), 'invites'), where('familyId', '==', FID))));
  });
  it('requires a verified email to join', async () => {
    await createFamilyAsDad(); await inviteMom();
    await assertFails(joinBatch(mom(false)));
  });
  it('lets the verified invitee join, and grants access', async () => {
    await createFamilyAsDad(); await inviteMom();
    await assertSucceeds(joinBatch(mom()));
    await assertSucceeds(getDoc(doc(mom(), 'families', FID)));
  });
  it('requires consuming the invite in the same write', async () => {
    await createFamilyAsDad(); await inviteMom();
    await assertFails(joinBatch(mom(), 'ABCDEFGHJK', false));
  });
  it('blocks a different person using the code', async () => {
    await createFamilyAsDad(); await inviteMom();
    const db = stranger();
    const b = writeBatch(db);
    b.update(doc(db, 'invites', 'ABCDEFGHJK'), { usedBy: 'eve', usedAt: serverTimestamp() });
    b.set(doc(db, 'families', FID, 'members', 'eve'), { displayName: 'Eve', email: 'eve@example.com', role: 'parent', inviteCode: 'ABCDEFGHJK', joinedAt: serverTimestamp() });
    await assertFails(b.commit());
  });
  it('blocks expired and reused invites', async () => {
    await createFamilyAsDad();
    await env.withSecurityRulesDisabled(async (ctx) => {
      await setDoc(doc(ctx.firestore(), 'invites', 'EXPIREDXXX'), { familyId: FID, email: 'mom@example.com', createdBy: 'dad', createdByName: 'Dad', expiresAt: Timestamp.fromMillis(Date.now() - DAY), usedBy: null });
      await setDoc(doc(ctx.firestore(), 'invites', 'USEDXXXXXX'), { familyId: FID, email: 'mom@example.com', createdBy: 'dad', createdByName: 'Dad', expiresAt: Timestamp.fromMillis(Date.now() + DAY), usedBy: 'someone' });
    });
    await assertFails(joinBatch(mom(), 'EXPIREDXXX'));
    await assertFails(joinBatch(mom(), 'USEDXXXXXX'));
  });
  it('parents cannot promote themselves to owner', async () => {
    await createFamilyAsDad(); await inviteMom(); await joinBatch(mom());
    await assertFails(setDoc(doc(mom(), 'families', FID, 'members', 'mom'), { displayName: 'Mom', email: 'mom@example.com', role: 'owner', inviteCode: 'ABCDEFGHJK' }, { merge: true }));
  });
});
