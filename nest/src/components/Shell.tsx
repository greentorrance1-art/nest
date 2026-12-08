import { NavLink, Outlet } from 'react-router-dom';
import { Icon, type IconName } from './Icon';
import { Toast } from './Toast';
import { useApp } from '../state/AppState';

const TABS: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Home', icon: 'home' },
  { to: '/timeline', label: 'Timeline', icon: 'timeline' },
  { to: '/insights', label: 'Insights', icon: 'chart' },
  { to: '/milestones', label: 'Milestones', icon: 'star' },
  { to: '/more', label: 'More', icon: 'grid' },
];

export function Shell() {
  const { online, syncing } = useApp();
  return (
    <div className="app-shell">
      <nav className="nav" aria-label="Main">
        <div className="nav-brand"><img src="./favicon.svg" alt="" width={28} height={28} />Nest</div>
        {TABS.map((t) => (
          <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => (isActive ? 'active' : '')}>
            <Icon name={t.icon} size={22} />{t.label}
          </NavLink>
        ))}
      </nav>
      <main className="main">
        {!online && <div className="banner" style={{ marginBottom: 12 }}><Icon name="cloudOff" size={18} />Offline — everything you log is saved and will sync automatically.</div>}
        {online && syncing && <div className="sr-only" role="status">Syncing</div>}
        <Outlet />
      </main>
      <Toast />
    </div>
  );
}
