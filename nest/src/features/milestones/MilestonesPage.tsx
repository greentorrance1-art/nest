import { Icon } from '../../components/Icon';

export function MilestonesPage() {
  return (
    <div className="page">
      <header className="page-head"><div><h1>Milestones</h1><p className="muted">Phase 4</p></div></header>
      <div className="card empty" style={{ ['--c' as string]: 'var(--gold)' }}>
        <span className="quick-icon"><Icon name="star" size={20} /></span>
        <p style={{ maxWidth: 420 }}>
          Age-based checklists from the CDC’s “Learn the Signs. Act Early.” guidance — newborn through 5 years — with
          observation dates, notes and photos. Being built in Phase 4 alongside the food library and safety guides.
        </p>
      </div>
    </div>
  );
}
