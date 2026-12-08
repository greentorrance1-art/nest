import { useEffect, useState, type FormEvent } from 'react';
import type { Invite } from '../../types';
import { Avatar, Field } from '../../components/Fields';
import { Icon } from '../../components/Icon';
import { backend } from '../../data';
import { errorMessage } from '../../data/backend';
import { useApp } from '../../state/AppState';
import { prettyCode } from '../../lib/ids';
import { BackLink } from '../more/MorePage';

export function FamilyPage() {
  const { family, members, user, displayName, showToast } = useApp();
  const [invites, setInvites] = useState<Invite[]>([]);
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => (family ? backend.watchInvites(family.id, setInvites) : undefined), [family]);
  if (!family || !user) return null;
  const open = invites.filter((i) => !i.usedBy && i.expiresAt > Date.now());

  const create = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try {
      if (members.some((m) => m.email.toLowerCase() === email.trim().toLowerCase())) throw new Error('That person is already in your family.');
      await backend.createInvite(family.id, user, displayName, email);
      setEmail('');
    } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };

  const share = async (inv: Invite) => {
    const url = location.href.split('#')[0];
    const text = `Join our family on Nest.\n1. Open ${url}\n2. Create an account with ${inv.email}\n3. Verify your email, then enter code: ${prettyCode(inv.code)}\n(Expires in 7 days.)`;
    try {
      if (navigator.share) await navigator.share({ text });
      else { await navigator.clipboard.writeText(text); showToast('Invite copied'); }
    } catch { /* user cancelled */ }
  };

  return (
    <div className="page">
      <BackLink />
      <header className="page-head"><div><h1>Family</h1><p className="muted">{family.name}</p></div></header>

      <section className="section">
        <h2>Members</h2>
        <div className="list">
          {members.map((m) => (
            <div key={m.uid} className="list-row">
              <Avatar name={m.displayName} size={36} />
              <div className="grow"><b>{m.displayName}{m.uid === user.uid ? ' (you)' : ''}</b><br /><span className="small muted">{m.email}</span></div>
              <span className="badge">{m.role === 'owner' ? 'Creator' : 'Parent'}</span>
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <h2>Invite a parent</h2>
        <form className="card card-pad form" onSubmit={create}>
          <Field label="Their email" hint="They must sign up with this exact email and verify it. Codes expire after 7 days and work once.">
            <input className="input" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="partner@email.com" />
          </Field>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn btn-primary btn-lg" disabled={busy}>Create invite code</button>
        </form>
        {open.map((inv) => (
          <div key={inv.code} className="card card-pad" style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="grow" style={{ flex: 1, minWidth: 0 }}>
              <div className="code">{prettyCode(inv.code)}</div>
              <div className="small muted">For {inv.email} · expires {new Date(inv.expiresAt).toLocaleDateString()}</div>
            </div>
            <button className="icon-btn" aria-label="Share invite" onClick={() => share(inv)}><Icon name="share" size={18} /></button>
            <button className="icon-btn" aria-label="Revoke invite" onClick={() => backend.revokeInvite(inv.code).catch((e) => showToast(errorMessage(e), { error: true }))}><Icon name="trash" size={18} /></button>
          </div>
        ))}
      </section>
    </div>
  );
}
