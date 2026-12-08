import { useState, type FormEvent, type ReactNode } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Field } from '../../components/Fields';
import { backend, firebaseConfigured } from '../../data';
import { errorMessage } from '../../data/backend';

function AuthLayout({ title, subtitle, children }: { title: string; subtitle: string; children: ReactNode }) {
  return (
    <main className="auth">
      <div className="auth-box">
        <div className="auth-brand">
          <img src="./favicon.svg" alt="" />
          <div><h1>{title}</h1><p className="muted" style={{ marginTop: 8 }}>{subtitle}</p></div>
        </div>
        {children}
        {!firebaseConfigured && <p className="banner">Demo mode — Firebase isn’t configured, so data stays on this device. Any email and password work.</p>}
      </div>
    </main>
  );
}

function useSubmit(fn: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true); setError('');
    try { await fn(); } catch (err) { setError(errorMessage(err)); } finally { setBusy(false); }
  };
  return { busy, error, submit };
}

export function LoginPage() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, submit } = useSubmit(() => backend.signIn(email, password));
  return (
    <AuthLayout title="Welcome to Nest" subtitle="Sign in to your family’s private space.">
      <form className="form" onSubmit={submit}>
        <Field label="Email"><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input className="input" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} /></Field>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
      </form>
      <div className="auth-links"><Link to="/signup">Create account</Link><Link to="/reset">Forgot password?</Link></div>
    </AuthLayout>
  );
}

export function SignupPage() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const { busy, error, submit } = useSubmit(async () => {
    if (password.length < 8) throw new Error('Use at least 8 characters for your password.');
    await backend.signUp(name.trim(), email, password);
  });
  return (
    <AuthLayout title="Create your account" subtitle="Each parent has their own login. You’ll share one family.">
      <form className="form" onSubmit={submit}>
        <Field label="Your name"><input className="input" autoComplete="given-name" required value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Torrance" /></Field>
        <Field label="Email" hint="If you were invited, use the email the invite was sent to."><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
        <Field label="Password"><input className="input" type="password" autoComplete="new-password" required minLength={8} value={password} onChange={(e) => setPassword(e.target.value)} placeholder="At least 8 characters" /></Field>
        {error && <p className="error" role="alert">{error}</p>}
        <button className="btn btn-primary btn-lg btn-block" disabled={busy}>{busy ? 'Creating…' : 'Create account'}</button>
      </form>
      <div className="auth-links"><Link to="/login">I already have an account</Link></div>
    </AuthLayout>
  );
}

export function ResetPage() {
  const nav = useNavigate();
  const [email, setEmail] = useState('');
  const [sent, setSent] = useState(false);
  const { busy, error, submit } = useSubmit(async () => { await backend.resetPassword(email); setSent(true); });
  return (
    <AuthLayout title="Reset password" subtitle="We’ll email you a link to choose a new one.">
      {sent ? (
        <div className="form">
          <p className="banner">If an account exists for {email}, a reset link is on its way. Check spam if it doesn’t arrive in a few minutes.</p>
          <button className="btn btn-secondary btn-lg btn-block" onClick={() => nav('/login')}>Back to sign in</button>
        </div>
      ) : (
        <form className="form" onSubmit={submit}>
          <Field label="Email"><input className="input" type="email" autoComplete="email" required value={email} onChange={(e) => setEmail(e.target.value)} /></Field>
          {error && <p className="error" role="alert">{error}</p>}
          <button className="btn btn-primary btn-lg btn-block" disabled={busy}>Send reset link</button>
        </form>
      )}
      <div className="auth-links"><Link to="/login">Back to sign in</Link></div>
    </AuthLayout>
  );
}
