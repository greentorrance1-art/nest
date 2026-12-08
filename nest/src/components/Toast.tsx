import { useApp } from '../state/AppState';

export function Toast() {
  const { toast, dismissToast } = useApp();
  if (!toast) return null;
  return (
    <div className={`toast${toast.error ? ' error' : ''}`} role="status" aria-live="polite" key={toast.id}>
      <span>{toast.message}</span>
      {toast.undo ? (
        <button onClick={() => { toast.undo!(); dismissToast(); }}>Undo</button>
      ) : (
        <button onClick={dismissToast} aria-label="Dismiss">OK</button>
      )}
    </div>
  );
}
