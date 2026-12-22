import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import ClickSpark from './reactbits/ClickSpark.jsx';
import HoldButton from './reactbits/HoldButton.jsx';
import './reactbits/HoldButton.css';
import Background from './components/Background.jsx';
import PhaseBar from './components/PhaseBar.jsx';
import PlayerList from './components/PlayerList.jsx';
import Toasts from './components/Toasts.jsx';
import Home from './screens/Home.jsx';
import Lobby from './screens/Lobby.jsx';
import Play from './screens/Play.jsx';
import Vote from './screens/Vote.jsx';
import Tiebreak from './screens/Tiebreak.jsx';
import Guess from './screens/Guess.jsx';
import Reveal from './screens/Reveal.jsx';
import { useGame } from './useGame.js';
import { reduceMotion } from './lib.js';

// Background motion and tap sparks: on unless you've turned them off or your system asks for less motion.
function useEffectsSetting() {
  const [on, setOn] = useState(() => localStorage.effects !== 'off' && !reduceMotion());
  const toggle = () => setOn((v) => { localStorage.effects = v ? 'off' : 'on'; return !v; });
  return [on, toggle];
}

const SCREENS = { lobby: Lobby, play: Play, vote: Vote, tiebreak: Tiebreak, guess: Guess, reveal: Reveal };

export default function App() {
  const game = useGame();
  const { S, view, pid, send, toast } = game;
  const [effects, toggleEffects] = useEffectsSetting();
  const stageTop = useRef(null);
  const lastPhase = useRef(null);
  const ph = S?.phase;

  useEffect(() => { document.title = S ? `Imposter · ${S.code}` : 'Imposter'; }, [S?.code]);

  // New phase: if you were scrolled down (say, at the vote buttons), bring the new screen into view.
  useEffect(() => {
    if (!ph) { lastPhase.current = null; return; }
    if (lastPhase.current && lastPhase.current !== ph && stageTop.current) {
      const top = stageTop.current.getBoundingClientRect().top + window.scrollY - 12;
      if (window.scrollY > top + 4) window.scrollTo({ top, behavior: reduceMotion() ? 'auto' : 'smooth' });
    }
    lastPhase.current = ph;
  }, [ph]);

  const copyInvite = async () => {
    const link = `${location.origin}${location.pathname}?room=${S.code}`;
    try { await navigator.clipboard.writeText(link); toast('Invite link copied', 'info'); }
    catch {
      // the clipboard API needs https; fall back to the old way on plain http (LAN play)
      const ta = Object.assign(document.createElement('textarea'), { value: link });
      ta.style.cssText = 'position:fixed;opacity:0';
      document.body.append(ta);
      ta.select();
      const ok = document.execCommand && document.execCommand('copy');
      ta.remove();
      toast(ok ? 'Invite link copied' : link, 'info');
    }
  };

  const Screen = S && SCREENS[ph];

  return (
    <ClickSpark sparkColor="#f3b23a" sparkSize={9} sparkRadius={20} sparkCount={7} duration={420} disabled={!effects}>
      <Background animate={effects} />
      <a className="skip" href="#stage">Skip to the game</a>
      <header className="top">
        <div className="brand" aria-label="Imposter">
          <span className="brand__mark" aria-hidden="true" />
          <span>Imposter</span>
        </div>
        <div className="top__right">
          {S && (
            <button type="button" className="codepill" onClick={copyInvite} title="Copy invite link" aria-label={`Room ${S.code}. Copy invite link`}>
              <span>{S.code}</span>
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" aria-hidden="true"><rect x="9" y="9" width="11" height="11" rx="2" /><path d="M5 15V5a2 2 0 0 1 2-2h10" /></svg>
            </button>
          )}
          <button type="button" className="btn btn--ghost btn--sm" aria-pressed={effects} onClick={toggleEffects}
            title="Turn background motion and tap sparks on or off">
            Effects {effects ? 'on' : 'off'}
          </button>
          {S && (
            <HoldButton size="sm" holdTime={900} backgroundColor="#1f1e1c" fillColor="#ff3b4e" textColor="#cfc8bc"
              doneLabel="Leaving" glow={false} wave={false} resetAfter={600} onHold={game.leave}>
              Hold to leave
            </HoldButton>
          )}
        </div>
      </header>

      {!game.online && (S || game.rejoining) && <div className="conn" role="status">Connection lost. Reconnecting…</div>}

      <main id="stage">
        {!S ? (!game.rejoining && <Home enter={game.enter} urlRoom={game.urlRoom} toast={toast} />) : view.me && (
          <div className="game" data-phase={ph}>
            <PhaseBar phase={ph} />
            <div className="layout">
              <div className="stage" ref={stageTop}>
                {/* A new screen fades in. There's no exit animation on purpose: waiting for the old
                    screen to leave could leave it stuck on screen when updates arrive quickly. */}
                <motion.div key={ph} className="screen"
                  initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: reduceMotion() ? 0 : 0.26, ease: [0.2, 0.7, 0.2, 1] }}>
                  {Screen && <Screen S={S} view={view} pid={pid} send={send} toast={toast} copyInvite={copyInvite} />}
                </motion.div>
              </div>
              <PlayerList S={S} pid={pid} />
            </div>
          </div>
        )}
      </main>
      <Toasts toasts={game.toasts} />
    </ClickSpark>
  );
}
