import { useState } from 'react';
import { Field, Segmented } from '../../components/Fields';
import { Icon } from '../../components/Icon';
import { backend } from '../../data';
import { useApp } from '../../state/AppState';
import { BackLink } from './MorePage';

export function SettingsPage() {
  const { prefs, setPrefs, displayName, user, profile, fire, showToast } = useApp();
  const [name, setName] = useState(displayName);
  return (
    <div className="page">
      <BackLink />
      <header className="page-head"><h1>Settings</h1></header>

      <section className="card card-pad form">
        <Field label="Your name" hint="Shown next to the activities you log.">
          <div className="input-unit">
            <input className="input" value={name} onChange={(e) => setName(e.target.value)} />
            <button className="btn btn-secondary" disabled={!name.trim() || name.trim() === displayName}
              onClick={() => { fire(backend.updateDisplayName(user!.uid, profile?.familyId ?? null, name.trim())); showToast('Name updated'); }}>Save</button>
          </div>
        </Field>
        <Field label="Appearance">
          <Segmented value={prefs.theme} onChange={(theme) => setPrefs({ theme })}
            options={[{ value: 'system', label: 'Automatic' }, { value: 'light', label: 'Light' }, { value: 'dark', label: 'Dark' }]} />
        </Field>
        <Field label="Units" hint="Saved on this device. Amounts are stored precisely, so switching never loses data.">
          <Segmented value={prefs.units} onChange={(units) => setPrefs({ units })}
            options={[{ value: 'us', label: 'oz · lb · °F' }, { value: 'metric', label: 'ml · kg · °C' }]} />
        </Field>
      </section>

      <div className="list">
        <div className="list-row"><span className="grow">Signed in as</span><span className="muted small">{user?.email}</span></div>
        <button className="list-row" onClick={() => backend.signOut()} style={{ color: 'var(--danger)' }}>
          <Icon name="logout" size={20} /><span className="grow">Sign out</span>
        </button>
      </div>
      <p className="disclaimer">Nest {backend.mode === 'demo' ? '· demo mode (data stays on this device)' : ''}. Nest is a record-keeping tool, not medical advice.</p>
    </div>
  );
}
