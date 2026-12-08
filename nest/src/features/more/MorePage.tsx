import { Link, useNavigate } from 'react-router-dom';
import { Icon, type IconName } from '../../components/Icon';
import { Avatar } from '../../components/Fields';
import { useApp } from '../../state/AppState';

export function BackLink({ to = '/more', label = 'More' }: { to?: string; label?: string }) {
  const nav = useNavigate();
  return <button className="btn btn-ghost" style={{ alignSelf: 'flex-start', marginBottom: -20, paddingLeft: 0 }} onClick={() => nav(to)}><Icon name="chevronLeft" size={18} />{label}</button>;
}

const SOON: { icon: IconName; label: string; color: string }[] = [
  { icon: 'apple', label: 'Food Library', color: 'var(--rose)' },
  { icon: 'shield', label: 'Baby Safety', color: 'var(--sage)' },
  { icon: 'calendar', label: 'Calendar', color: 'var(--blue)' },
  { icon: 'bell', label: 'Reminders', color: 'var(--gold)' },
];

export function MorePage() {
  const { baby, family, members } = useApp();
  return (
    <div className="page">
      <header className="page-head"><h1>More</h1></header>
      <div className="list">
        <Link className="list-row" to="/more/profile">
          <Avatar name={baby?.name ?? ''} photo={baby?.photo} size={40} />
          <span className="grow"><b>{baby?.name}</b><br /><span className="small muted">Baby profile</span></span>
          <span className="chev"><Icon name="chevronRight" size={18} /></span>
        </Link>
        <Link className="list-row" to="/more/family" style={{ ['--c' as string]: 'var(--lavender)' }}>
          <span className="list-icon"><Icon name="users" size={18} /></span>
          <span className="grow">Family members<br /><span className="small muted">{family?.name} · {members.length} parent{members.length === 1 ? '' : 's'}</span></span>
          <span className="chev"><Icon name="chevronRight" size={18} /></span>
        </Link>
        <Link className="list-row" to="/more/settings" style={{ ['--c' as string]: 'var(--stone)' }}>
          <span className="list-icon"><Icon name="settings" size={18} /></span>
          <span className="grow">Settings</span>
          <span className="chev"><Icon name="chevronRight" size={18} /></span>
        </Link>
      </div>
      <section className="section">
        <p className="eyebrow">Coming in the next build phases</p>
        <div className="list">
          {SOON.map((s) => (
            <div key={s.label} className="list-row" aria-disabled="true" style={{ ['--c' as string]: s.color }}>
              <span className="list-icon"><Icon name={s.icon} size={18} /></span>
              <span className="grow">{s.label}</span>
              <span className="badge">Soon</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
