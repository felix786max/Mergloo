import { useEffect } from 'react';
import { initMergloo } from './game/merglooEngine';

const FLOATING_HEXES = [
  { cls: 'fh fh-1', val: 2 },
  { cls: 'fh fh-2', val: 8 },
  { cls: 'fh fh-3', val: 16 },
  { cls: 'fh fh-4', val: 32 },
  { cls: 'fh fh-5', val: 64 },
  { cls: 'fh fh-6', val: 4 },
  { cls: 'fh fh-7', val: 128 },
  { cls: 'fh fh-8', val: 4 },
];

const SPARKLES = ['sp-1', 'sp-2', 'sp-3', 'sp-4', 'sp-5', 'sp-6', 'sp-7', 'sp-8'];

export default function App() {
  useEffect(() => {
    return initMergloo();
  }, []);

  return (
    <>
      <div className="screen" id="splash">
        <div className="rays" />
        <div className="halo" />
        {FLOATING_HEXES.map((hex) => (
          <div className={hex.cls} key={hex.cls}>
            <div>
              <i className="fc">
                <b className="ey" />
                <b className="ey" />
                <b className="mo" />
              </i>
              <span className="nm">{hex.val}</span>
            </div>
          </div>
        ))}
        {SPARKLES.map((cls) => (
          <span className={`sp ${cls}`} key={cls}>
            ✦
          </span>
        ))}
        <div className="hero">
          <img src="/assets/mergloo-hero.jpg" alt="Mergloo — Merge Your Little World" />
          <i className="lid hl lid-h1" />
          <i className="lid hl lid-h2" />
          <b className="shine" />
        </div>
        <button className="btn play" id="bPlay" type="button">
          ▶ PLAY
        </button>
        <small>Tap Mergloo to say hi 💜 · then press play</small>
      </div>

      <div className="screen pg" id="game">
        <div className="top">
          <button className="btn ib" id="bPause" aria-label="Pause" type="button">
            ❚❚
          </button>
          <div className="ttl">
            <h1 id="lvl">Level 1</h1>
            <small id="lvlName" />
          </div>
          <button className="btn ib" id="bSnd" aria-label="Sound" type="button">
            🔊
          </button>
          <div className="goal">
            ⭐ <span id="goal">1800</span>
          </div>
        </div>

        <div className="panel">
          <div className="stats">
            <div>
              <span>Score</span>
              <b id="score">0</b>
            </div>
            <div>
              <span>Moves</span>
              <b id="moves">22</b>
            </div>
            <div>
              <span>Combo</span>
              <b id="combo">—</b>
            </div>
          </div>
          <div className="bar">
            <i id="fill" />
            <em id="barTxt" />
          </div>
          <div className="pw">
            <button className="btn" id="bShuf" type="button">
              🔀 Shuffle ∞
            </button>
            <button className="btn" id="bMulti" type="button">
              ✨ Multi
            </button>
          </div>
        </div>

        <div className="wrap">
          <div id="board">
            <svg id="ln" viewBox="0 0 6.5 6.3507" preserveAspectRatio="none">
              <polyline
                id="pl"
                fill="none"
                stroke="#fff"
                strokeWidth="8"
                strokeLinecap="round"
                strokeLinejoin="round"
                opacity=".8"
                vectorEffect="non-scaling-stroke"
              />
            </svg>
          </div>
        </div>

        <div className="say">
          <img id="mas" src="/assets/mergloo-mascot.jpg" alt="Mergloo mascot" />
          <div className="bub" id="tip" />
        </div>

        <div className="act">
          <button className="btn" id="bHint" type="button">
            💡
            <br />
            Hint
          </button>
          <button className="btn main" id="bChain" type="button">
            🔗 Tap Link
          </button>
          <button className="btn" id="bUndo" type="button">
            ↩
            <br />
            <span id="uc">Undo 3</span>
          </button>
        </div>
        <div className="best" id="best" />
      </div>

      <div className="screen pg page" id="home" />
      <div className="screen pg page" id="levels" />
      <div className="screen pg page" id="daily" />
      <div className="screen pg page" id="stats" />
      <div className="screen pg page" id="ach" />
      <div className="screen pg page" id="settings" />

      <div className="ov" id="ovPause">
        <div className="box">
          <h2>Paused</h2>
          <button className="btn" id="rs" type="button">
            ▶ Resume
          </button>
          <button className="btn alt" id="rst" type="button">
            ↻ Restart
          </button>
          <button className="btn alt" id="qt" type="button">
            🏠 Quit to menu
          </button>
        </div>
      </div>

      <div className="ov" id="ovEnd">
        <div className="box sc" id="endBox" />
      </div>

      <div className="ov" id="ovDlg">
        <div className="box sc" id="dlgBox" />
      </div>

      <div id="toast" />
    </>
  );
}
