# Nest — private baby tracker for two parents

React + TypeScript PWA on Firebase (Auth + Firestore). Runs at $0 on the Spark plan.
Architecture, data model and roadmap: [`docs/ARCHITECTURE.md`](docs/ARCHITECTURE.md).

Without Firebase config the app runs in **demo mode** (sample data, stays in the browser). Add config and it switches to the real, synced backend automatically.

---

## 1. Run it locally

Needs Node 24+.

```bash
npm install
npm run dev          # http://localhost:5173 (demo mode until .env.local exists)
```

## 2. Firebase setup (one time, ~10 minutes)

1. **Create project:** <https://console.firebase.google.com> → Add project → name it (e.g. `nest-green`). Google Analytics: off. Stay on the **Spark** (free) plan.
2. **Register the web app:** Project settings (gear) → *Your apps* → `</>` Web → nickname `nest` → Register. Copy the `firebaseConfig` values.
3. **Create `.env.local`** in the project root (copy from `.env.example`):
   ```
   VITE_FIREBASE_API_KEY=...
   VITE_FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
   VITE_FIREBASE_PROJECT_ID=your-project
   VITE_FIREBASE_STORAGE_BUCKET=your-project.firebasestorage.app
   VITE_FIREBASE_MESSAGING_SENDER_ID=...
   VITE_FIREBASE_APP_ID=...
   ```
   These are public identifiers, not secrets — access is controlled by `firestore.rules`. Never put a service-account / Admin key in this project.
4. **Authentication:** Build → Authentication → Get started → *Sign-in method* → **Email/Password** → Enable (leave "Email link" off).
   - Settings → **Authorized domains**: add the domain you deploy to (Firebase Hosting domains are added automatically; add `yourname.github.io` if using GitHub Pages).
   - Templates → customize the verification and password-reset emails if you like.
5. **Firestore:** Build → Firestore Database → Create database → **Production mode** → pick a region near you (e.g. `nam5` / `us-east1`). Region can't be changed later.
6. **Deploy the security rules** (do this before using the app):
   ```bash
   npx firebase-tools login
   npx firebase-tools use --add          # pick your project, alias "default"
   npm run deploy:rules
   ```
   Alternatively paste `firestore.rules` into Firestore → Rules → Publish.
7. *(Recommended)* **Restrict the API key:** Google Cloud console → APIs & Services → Credentials → your Browser key → Application restrictions → HTTP referrers → add your app's domain(s) and `localhost:5173`.

## 3. Deploy

**Firebase Hosting (recommended, free, HTTPS):**
```bash
npm run deploy        # builds, then deploys hosting + rules
```
Your app is live at `https://<project-id>.web.app`.

**GitHub Pages (alternative):** `npm run build`, then publish the `dist/` folder (e.g. with the `gh-pages` branch or a Pages action). Uses hash routing, so no rewrite config is needed. Add the Pages domain to Firebase Auth → Authorized domains.

**Install on phones:** open the URL in Safari (iPhone) → Share → *Add to Home Screen*; Chrome (Android) → ⋮ → *Install app*.

## 4. Test the security rules

Requires Java 11+ (`brew install openjdk@21` on Mac).
```bash
npm run test:rules
```
Runs `tests/rules.test.ts` against the Firestore emulator: anonymous access, strangers, self-promotion to owner, invite theft, expired/reused/unverified invites, and cross-family writes. All should pass before you deploy rule changes.

## 5. Two-parent testing checklist

Use two devices (or one normal + one private browser window).

**Accounts & family**
- [ ] Parent A: Create account → lands on "Create a family" / "I have an invite code".
- [ ] A creates family with baby name + birth (or due) date → Home shows "Day N".
- [ ] A: More → Family → invite B's email → code appears → Share sends instructions.
- [ ] Parent B: Create account **with that exact email** → verification email arrives → click link.
- [ ] B: "I have an invite code" → "I've verified" → enter code → lands on Home with the same baby.
- [ ] Reusing the same code (or a third account) fails with a clear message.
- [ ] Sign out → open the app URL → only the sign-in screen is reachable.
- [ ] Password reset email arrives and works.

**Real-time sync**
- [ ] A starts a feeding (Left) → B sees the live timer within ~1 s, counting the same time.
- [ ] B switches to Right, pauses, resumes → A sees each change.
- [ ] B taps Stop → timer disappears for both; entry appears in both Timelines, attributed correctly.
- [ ] A and B both tap the same quick "Sleep ▶" within a second → only **one** sleep timer exists.
- [ ] A logs a wet diaper → appears on B's Home "Diaper · Changed just now" and Today count.
- [ ] B edits A's entry time → A sees the update; entry shows "edited by B".
- [ ] Delete an entry → Undo restores it on both devices.

**Timers & reliability**
- [ ] Start sleep, lock the phone 10 minutes, reopen → elapsed time is correct.
- [ ] Start a timer, force-quit the app, reopen → timer still running with the right time.
- [ ] Airplane mode: log a diaper and start/stop a timer → shows instantly with "Syncing" badge; turn network on → other parent receives it.
- [ ] Log a past feeding with the Timeline "+ Add" on yesterday's date → appears on that day only.
- [ ] Sleep 10 PM → 2 AM splits across both days in Today/Insights totals.

**UX**
- [ ] Feeding can be started in one tap from Home (▶ on the Feeding card uses the suggested side).
- [ ] Diaper logs in two taps (card → type).
- [ ] Settings → Dark appearance; units switch between oz/ml and °F/°C without changing data.
- [ ] Baby profile: add photo, weight, pediatrician; Call button dials.

## Project layout

```
src/design      tokens.css (colors, type, radii), base.css (components)
src/components  Icon, Sheet, Toast, Fields, Shell
src/data        backend.ts (interface) · firebase.ts · demo.ts
src/state       AppState (auth, family, listeners, prefs, toasts)
src/features    auth · onboarding · home · tracking · timeline · insights · family · profile · more · milestones
firestore.rules security rules        tests/  rules tests
```

## Known limits (by design, to stay free)

- Photos are compressed into Firestore instead of Cloud Storage (Storage now needs the Blaze plan).
- No push notifications yet — planned for Phase 4 via your Cloudflare Worker/Telegram bot or Web Push.
- iOS pauses web apps in the background; timers stay accurate because they're timestamp-based, but there's no lock-screen live timer.
