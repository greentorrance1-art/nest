import { useState, type FormEvent } from 'react';
import { Field, Segmented } from '../../components/Fields';
import { Icon } from '../../components/Icon';
import { backend } from '../../data';
import { errorMessage } from '../../data/backend';
import { useApp } from '../../state/AppState';
import { dateKey } from '../../lib/time';

type Mode = 'choose' | 'create' | 'join';

export function OnboardingPage() {
  const { user, setUser, displayName } = useApp();
  const [mode, setMode] = useState<Mode>('choose');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');

  const [familyName, setFamilyName] = useState('');
  const [babyName, setBabyName] = useState('');
  const [arrived, setArrived] = useState<'yes' | 'no'>('yes');
  const [date, setDate] = useState(dateKey(Date.now()));
  const [time, setTime] = useState('');
  const [code, setCode] = useState('');

  if (!user) return null;

  const run = async (fn: () => Promise<void>) => {
    setBusy(true); setError('');
    try { await fn(); } catch (e) { setError(errorMessage(e)); } finally { setBusy(false); }
  };

  const create = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      await backend.createFamily(user, displayName, familyName.trim() || `${babyName.trim()}’s family`, {
        name: babyName.trim(), birthDate: arrived === 'yes' ? date : null, birthTime: arrived === 'yes' && time ? time : null,
        dueDate: arrived === 'no' ? date : null, birthWeightG: null, birthLengthCm: null, photo: null,
        pediatrician: { name: '', practice: '', phone: '' }, allergies: '', medicalNotes: '', emergencyContacts: '',
      });
    });
  };

  const join = (e: FormEvent) => {
    e.preventDefault();
    run(async () => {
      const fresh = await backend.refreshUser();
      if (fresh) setUser(fresh);
      await backend.redeemInvite(fresh ?? user, displayName, code);
    });
  };

  const checkVerified = () => run(async () => {
    const fresh = await backend.refreshUser();
    if (fresh) setUser(fresh);
    setInfo(fresh?.emailVerified ? 'Email verified. Enter your invite code.' : 'Not verified yet — open the link in the email we sent, then try again.');
  });

  return (
    <main className="auth">
      <div className="auth-box">
        <div className="auth-brand">
          <img src="./favicon.svg" alt="" />
          <div>
            <h1>{mode === 'join' ? 'Join your family' : mode === 'create' ? 'Set up your family' : `Hi, ${displayName}`}</h1>
            <p className="muted" style={{ marginTop: 8 }}>
              {mode === 'choose' ? 'Start a new family, or join the one your partner created.' : mode === 'create' ? 'You can change all of this later.' : 'Enter the code your partner shared with you.'}
            </p>
          </div>
        </div>

        {mode === 'choose' && (
          <div className="list">
            <button className="list-row" onClick={() => setMode('create')} style={{ ['--c' as string]: 'var(--sage)' }}>
              <span className="list-icon"><Icon name="baby" size={18} /></span>
              <span className="grow"><b>Create a family</b><br /><span className="small muted">Add your baby and invite your partner</span></span>
              <span className="chev"><Icon name="chevronRight" size={18} /></span>
            </button>
            <button className="list-row" onClick={() => setMode('join')} style={{ ['--c' as string]: 'var(--blue)' }}>
              <span className="list-icon"><Icon name="users" size={18} /></span>
              <span className="grow"><b>I have an invite code</b><br /><span className="small muted">Join your partner’s family</span></span>
              <span className="chev"><Icon name="chevronRight" size={18} /></span>
            </button>
          </div>
        )}

        {mode === 'create' && (
          <form className="form" onSubmit={create}>
            <Field label="Baby’s name"><input className="input" required value={babyName} onChange={(e) => setBabyName(e.target.value)} placeholder="e.g. Baby Green" /></Field>
            <Field label="Has your baby arrived?"><Segmented value={arrived} options={[{ value: 'yes', label: 'Yes' }, { value: 'no', label: 'Not yet' }]} onChange={setArrived} /></Field>
            <div className="field-row">
              <Field label={arrived === 'yes' ? 'Birth date' : 'Due date'}><input className="input" type="date" required value={date} onChange={(e) => setDate(e.target.value)} /></Field>
              {arrived === 'yes' && <Field label="Birth time"><input className="input" type="time" value={time} onChange={(e) => setTime(e.target.value)} /></Field>}
            </div>
            <Field label="Family name"><input className="input" value={familyName} onChange={(e) => setFamilyName(e.target.value)} placeholder="e.g. The Green Family" /></Field>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Creating…' : 'Create family'}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setMode('choose')}>Back</button>
          </form>
        )}

        {mode === 'join' && (
          <form className="form" onSubmit={join}>
            {!user.emailVerified && (
              <div className="banner" style={{ flexDirection: 'column', alignItems: 'stretch', gap: 10 }}>
                <p>First, verify <b>{user.email}</b> — we sent a link when you signed up. This proves the invite is really yours.</p>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" disabled={busy} onClick={checkVerified}>I’ve verified</button>
                  <button type="button" className="btn btn-ghost" disabled={busy} onClick={() => run(async () => { await backend.sendVerification(); setInfo('Verification email sent.'); })}>Resend email</button>
                </div>
              </div>
            )}
            {info && <p className="small muted">{info}</p>}
            <Field label="Invite code"><input className="input code" autoCapitalize="characters" autoComplete="one-time-code" required value={code} onChange={(e) => setCode(e.target.value)} placeholder="XXXXX-XXXXX" /></Field>
            {error && <p className="error" role="alert">{error}</p>}
            <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Joining…' : 'Join family'}</button>
            <button type="button" className="btn btn-ghost" onClick={() => setMode('choose')}>Back</button>
          </form>
        )}

        <button className="link" style={{ alignSelf: 'center' }} onClick={() => backend.signOut()}>Sign out</button>
      </div>
    </main>
  );
}
