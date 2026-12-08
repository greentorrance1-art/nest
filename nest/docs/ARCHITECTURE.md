# Nest — Architecture & Plan

A private, real-time baby tracker for two parents. Runs entirely on free tiers (Firebase Spark + free static hosting).

## 1. Application architecture

| Layer | Choice | Why |
|---|---|---|
| App type | Installable PWA (Add to Home Screen on iPhone/Android, works on desktop) | One codebase, no App Store fees, instant updates |
| Framework | React 19 + TypeScript + Vite | Fast, typed, small bundles |
| Routing | `HashRouter` | Works on Firebase Hosting *and* GitHub Pages with no rewrite config |
| State | One React context (`AppState`) fed by Firestore real-time listeners | Listeners are the source of truth; no extra state library needed |
| Data access | `src/data/backend.ts` interface with two implementations: `firebase.ts` (production) and `demo.ts` (local, used automatically when no Firebase config is present) | All Firestore code lives in one file; UI never touches Firestore directly |
| Offline | Firestore persistent IndexedDB cache + multi-tab manager; service worker caches the app shell | Logs made offline appear instantly and sync when back online |
| Styling | Plain CSS with design tokens (CSS variables), light/dark themes | No framework lock-in, tiny CSS |

```
src/
  design/        tokens.css, base.css            ← design system
  components/    Icon, Sheet, Toast, Field, Segmented, Avatar, NavBar
  data/          backend.ts (interface), firebase.ts, demo.ts, index.ts
  state/         AppState.tsx (auth, family, baby, timers, events, prefs, toasts)
  features/
    auth/        Login, Signup, Reset
    onboarding/  Create family / Join with invite (+ email verification)
    home/        Dashboard
    tracking/    categories, timer logic, event forms, summaries
    timeline/    Day timeline + 24h ribbon
    insights/    7-day trends + plain-language observations
    family/      Members + invitations
    profile/     Baby profile (+ pregnancy mode via due date)
    more/        More menu, Settings
  lib/           time, units, ids, image compression
firestore.rules  ← server-side security
```

## 2. Database structure (Cloud Firestore)

```
users/{uid}                      displayName, email, familyId, createdAt
invites/{code}                   familyId, email (lowercase), createdBy, createdByName,
                                 createdAt, expiresAt (≤7 days), usedBy, usedAt
families/{familyId}              name, ownerUid, createdAt
  members/{uid}                  displayName, email, role ('owner'|'parent'), joinedAt, inviteCode?
  babies/{babyId}                name, birthDate, birthTime, dueDate, birthWeightG, birthLengthCm,
                                 photo (compressed data URL ≤ ~60 KB), pediatrician{name,practice,phone},
                                 allergies, medicalNotes, emergencyContacts
  events/{eventId}               babyId, type, startAt (Timestamp), endAt (Timestamp|null), data{…},
                                 note, createdBy/Name/At, updatedBy/Name/At
  timers/{babyId_type}           one active timer per category — deterministic ID makes duplicates impossible
                                 sessionId, startedAt, pausedAt, pausedTotalMs, side, sideSince, leftMs, rightMs, startedBy/Name
```

Design decisions:
- **One `events` collection for every activity type.** One listener powers the dashboard, timeline and insights. Queries are a single range on `startAt` → no composite indexes needed.
- **Timers store timestamps, not ticking counters.** Elapsed time = `now − startedAt − pausedTotalMs`, so timers are exact after the phone sleeps, the app is killed, or the other parent opens it.
- **Stopping a timer** writes the event (ID `t_{sessionId}`) and deletes the timer in one atomic batch. If both parents tap Stop at once, they write the same event ID → still one record.
- Volumes stored in **ml**, weight in **grams**, length in **cm**; displayed in your chosen units. Times stored in UTC, shown in the device's time zone; "today" is the local calendar day.

## 3. Authentication & family sharing

- Firebase Auth email/password, persistent sessions (IndexedDB), password reset, email verification.
- Every screen except sign-in is behind the auth gate **and** every read/write is enforced by `firestore.rules` — the URL alone exposes nothing.
- **Create family:** one batched write creates the family, your `owner` membership, the baby profile and your `users` doc. Rules only allow claiming `owner` on a family ID that did not exist before that batch.
- **Invite:** a member enters the other parent's email → a 10-character random code (~50 bits) is created, bound to that email, expiring in 7 days. Share the code by text.
- **Join:** the invited parent signs up with *that* email, verifies it, enters the code. One batch marks the invite used and creates their membership. Rules check: code exists, email matches the verified sign-in email, not expired, not used, and is consumed in the same write. Invites cannot be listed or read by anyone else; there is no public link.
- Members can read/write only their own family's data. Nobody can edit another member's role or add themselves to a family without a valid invite.

## 4. Design system

- **Palette:** off-white `#F8F7F4` canvas, cream `#F3EFE8` secondary surfaces, charcoal `#242424` text and primary buttons. Category colours appear only as small tints and icon chips: sleep blue, feeding peach, diaper yellow, solids rose, pumping lavender, tummy sage, bath teal, medication sand, temperature coral, milestones gold.
- **Type:** SF Pro (system) with Inter fallback. Large display headings (34/28 px, tight tracking), 15–17 px body, tabular numerals on all timers and stats.
- **Shape:** 18–28 px radii, hairline borders, one soft shadow level, generous 20–24 px gutters.
- **Dark mode:** warm near-black (`#121110`), no shadows, same hierarchy. System / Light / Dark setting.
- **Touch:** every primary target ≥ 48 px; primary actions sit in the bottom half of the screen for one-handed use.

## 5. Screens

- **Home:** greeting, baby name, "Day 12 · 1 week, 4 days", date, avatar → live current-activity card(s) with pause/resume/stop and L/R switching → quick-track grid (10 categories; each shows "last" info and a one-tap action) → today overview tiles.
- **Timeline:** date stepper, 24-hour ribbon showing when sleep/feeds/diapers happened, category filters, chronological list; tap to edit, swipe-free delete with undo, "+ Add missed activity".
- **Insights:** 7-day bars for sleep, feeds, diapers, tummy time; plain observations ("6 recorded feeds today, 1 more than yesterday") with no medical conclusions.
- **Milestones, Food library, Safety, Calendar, Reminders:** Phase 3–4.
- **More:** Baby profile, Family members & invites, Settings (name, theme, units), sign out.
- Desktop/tablet ≥ 900 px: sidebar navigation, wider content column.

## 6. Limitations & services

| Topic | Status |
|---|---|
| Cost | $0 on Firebase **Spark**. Expected use (~2 parents, ~40 logs/day) is far below 50K reads / 20K writes per day. |
| Photos | Cloud Storage now requires the paid Blaze plan for new projects. To stay on Spark, the baby photo is compressed in the browser (≈256 px JPEG) and stored in Firestore. Milestone photos later will use the same approach (one compressed image per document). |
| Push notifications | Sending pushes needs a server (Cloud Functions = Blaze). Plan for Phase 4: reuse your existing **Cloudflare Worker + Telegram bot** for reminders, or Web Push via the Worker. In-app reminders work without any of this. |
| iPhone background | iOS suspends web apps in the background. Timers stay correct (timestamp-based) but cannot show a lock-screen live activity. |
| Car-seat recalls | Will link to NHTSA's official lookup and registration; no automatic monitoring is claimed. |
| Medical content | Milestones, food and safety guidance will be sourced from CDC/AAP and labelled educational, never diagnostic. The app never suggests doses or interprets temperatures. |

## Build phases

1. **Foundation (done):** design system, shell, auth, family create/invite/join, security rules, baby profile, settings.
2. **Core tracking (done):** dashboard, timers (sleep, breastfeeding L/R, pumping, tummy), all 10 log types, edit/delete/undo, real-time sync, offline, today overview, day timeline, 7-day insights.
3. History & analytics: weekly/monthly views, day comparison, calendar.
4. Parenting tools: milestones, food library, safe-sleep room guide, car seat, reminders/notifications.
5. Polish: animation pass, accessibility audit, rules unit tests in the emulator.
