// Shared domain types. Times in the app layer are epoch milliseconds;
// the Firebase backend converts to/from Firestore Timestamps.

export type Category =
  | 'sleep' | 'feeding' | 'diaper' | 'pumping' | 'solids'
  | 'tummy' | 'bath' | 'medication' | 'temperature' | 'custom';

export type Side = 'left' | 'right';
export type Units = 'us' | 'metric';
export type ThemePref = 'system' | 'light' | 'dark';

export interface AuthUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  displayName: string | null;
}

export interface UserProfile {
  uid: string;
  displayName: string;
  email: string;
  familyId: string | null;
}

export interface Family {
  id: string;
  name: string;
  ownerUid: string;
}

export interface Member {
  uid: string;
  displayName: string;
  email: string;
  role: 'owner' | 'parent';
}

export interface Pediatrician { name: string; practice: string; phone: string }

export interface Baby {
  id: string;
  name: string;
  birthDate: string | null;   // yyyy-mm-dd (local)
  birthTime: string | null;   // HH:mm
  dueDate: string | null;     // yyyy-mm-dd, used before birth
  birthWeightG: number | null;
  birthLengthCm: number | null;
  photo: string | null;       // compressed JPEG data URL
  pediatrician: Pediatrician;
  allergies: string;
  medicalNotes: string;
  emergencyContacts: string;
}

export interface Invite {
  code: string;
  familyId: string;
  email: string;
  createdBy: string;
  createdByName: string;
  expiresAt: number;
  usedBy: string | null;
}

export type EventData = Record<string, string | number | boolean | null>;

export interface ActivityEvent {
  id: string;
  babyId: string;
  type: Category;
  startAt: number;
  endAt: number | null;
  data: EventData;
  note: string;
  createdBy: string;
  createdByName: string;
  createdAt: number;
  updatedBy: string;
  updatedByName: string;
  updatedAt: number;
  pending?: boolean; // local write not yet confirmed by server
}

export interface ActiveTimer {
  id: string;           // `${babyId}_${type}` — one per category
  babyId: string;
  type: Category;
  sessionId: string;
  startedAt: number;
  pausedAt: number | null;
  pausedTotalMs: number;
  side: Side | null;    // breastfeeding / pumping side currently running
  sideSince: number | null;
  leftMs: number;
  rightMs: number;
  startedBy: string;
  startedByName: string;
}

export type Unsub = () => void;
