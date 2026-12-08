import type { ActiveTimer } from '../../types';
import { Icon } from '../../components/Icon';
import { useNow } from '../../state/AppState';
import { fmtClock, fmtTimer } from '../../lib/time';
import { CATEGORIES } from '../tracking/categories';
import { timerElapsed, timerSides, useTracking } from '../tracking/useTracking';

export function ActiveTimerCard({ timer }: { timer: ActiveTimer }) {
  const now = useNow(1000);
  const t = useTracking();
  const meta = CATEGORIES[timer.type];
  const paused = !!timer.pausedAt;
  const elapsed = timerElapsed(timer, now);
  const sides = timerSides(timer, now);
  const hasSides = timer.type === 'feeding';
  const label = hasSides && timer.side ? `${meta.activeLabel} · ${timer.side === 'left' ? 'Left' : 'Right'}` : meta.activeLabel;

  return (
    <section className="now-card" style={{ ['--c' as string]: meta.color }} aria-label={`${label} timer`}>
      <div className="now-top">
        <div>
          <div className="now-label"><Icon name={meta.icon} size={20} />{paused ? `${meta.activeLabel} · paused` : label}</div>
          <div className="now-meta">Started {fmtClock(timer.startedAt)} by {timer.startedByName || 'a parent'}</div>
        </div>
        <button className="icon-btn plain" aria-label="Discard timer" onClick={() => t.discardTimer(timer)}><Icon name="x" size={18} /></button>
      </div>
      <div className={`timer-text${paused ? ' paused' : ''}`} role="timer" aria-live="off">{fmtTimer(elapsed)}</div>
      {hasSides && (
        <div className="sides">
          {(['left', 'right'] as const).map((side) => (
            <button key={side} className="side-btn" aria-pressed={timer.side === side && !paused} onClick={() => t.switchSide(timer, side)}>
              <small>{side === 'left' ? 'Left' : 'Right'}</small>
              <span>{fmtTimer(sides[side])}</span>
            </button>
          ))}
        </div>
      )}
      <div className="now-actions">
        {paused ? (
          <button className="btn btn-secondary btn-lg" onClick={() => t.resumeTimer(timer)}><Icon name="play" size={18} filled />Resume</button>
        ) : (
          <button className="btn btn-secondary btn-lg" onClick={() => t.pauseTimer(timer)}><Icon name="pause" size={18} />Pause</button>
        )}
        <button className="btn btn-primary btn-lg" onClick={() => t.stopTimer(timer)}><Icon name="stop" size={16} filled />Stop</button>
      </div>
    </section>
  );
}
