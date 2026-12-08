import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppStateProvider, useApp } from './state/AppState';
import { Shell } from './components/Shell';
import { Toast } from './components/Toast';
import { LoginPage, ResetPage, SignupPage } from './features/auth/AuthPages';
import { OnboardingPage } from './features/onboarding/OnboardingPage';
import { HomePage } from './features/home/HomePage';
import { TimelinePage } from './features/timeline/TimelinePage';
import { InsightsPage } from './features/insights/InsightsPage';
import { MilestonesPage } from './features/milestones/MilestonesPage';
import { MorePage } from './features/more/MorePage';
import { SettingsPage } from './features/more/SettingsPage';
import { FamilyPage } from './features/family/FamilyPage';
import { BabyProfilePage } from './features/profile/BabyProfilePage';

function Splash() {
  return <div className="splash" aria-label="Loading"><img src="./favicon.svg" alt="" /></div>;
}

/** Client-side gate for UX only — real protection is enforced by firestore.rules. */
function Gate() {
  const { user, authReady, profile, profileReady, baby } = useApp();
  if (!authReady) return <Splash />;

  if (!user) {
    return (
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/signup" element={<SignupPage />} />
        <Route path="/reset" element={<ResetPage />} />
        <Route path="*" element={<Navigate to="/login" replace />} />
      </Routes>
    );
  }
  if (!profileReady) return <Splash />;
  if (!profile?.familyId) return <><OnboardingPage /><Toast /></>;
  if (!baby) return <Splash />;

  return (
    <Routes>
      <Route element={<Shell />}>
        <Route index element={<HomePage />} />
        <Route path="timeline" element={<TimelinePage />} />
        <Route path="insights" element={<InsightsPage />} />
        <Route path="milestones" element={<MilestonesPage />} />
        <Route path="more" element={<MorePage />} />
        <Route path="more/profile" element={<BabyProfilePage />} />
        <Route path="more/family" element={<FamilyPage />} />
        <Route path="more/settings" element={<SettingsPage />} />
      </Route>
      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <HashRouter>
      <AppStateProvider>
        <Gate />
      </AppStateProvider>
    </HashRouter>
  );
}
