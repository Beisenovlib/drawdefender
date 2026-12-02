import { SoundFX } from '../audio/SoundFX';
import { PvPSimulation } from '../combat/PvPSimulation';
import { ArenaRenderer as _unused } from '../engine/ArenaRenderer';
import { InputPad } from '../engine/InputPad';
import { PvPRenderer } from '../engine/PvPRenderer';
import { HandwritingRecognizer } from '../recognition/HandwritingRecognizer';

export type TwoPlayerVariant = 'side_by_side' | 'turn_based';

export interface TwoPlayerSession {
  cleanup: () => void;
}

void _unused;

export function launchTwoPlayerBattle(
  container: HTMLElement,
  variant: TwoPlayerVariant,
  sound: SoundFX,
  recognizer: HandwritingRecognizer,
  onExit: () => void
): TwoPlayerSession {
  let activeTurn: 1 | 2 = 1;
  let turnTimeLeft = 10.0;
  let rafId: number | null = null;
  let p1Stencil = true;
  let p2Stencil = true;

  if (variant === 'side_by_side') {
    container.innerHTML = `
      <div class="fullscreen-battle">
        <canvas id="arena-canvas" class="arena-bg-canvas"></canvas>

        <div class="hud-top-bar">
          <span class="p1-badge">🔵 Игрок 1: <strong id="p1-score">0</strong></span>
          <button id="btn-2p-exit" class="btn">← В меню</button>
          <span class="p2-badge">🟣 Игрок 2: <strong id="p2-score">0</strong></span>
        </div>

        <div id="pvp-feedback" class="hud-feedback">🔵 Игрок 1 vs 🟣 Игрок 2 — рисуйте буквы!</div>

        <!-- Bottom-Left Dock: Player 1 10x10 Square Pad + Attached Controls -->
        <div class="corner-dock dock-left">
          <div class="pad-square pad-p1">
            <canvas id="input-canvas-p1" class="input-canvas"></canvas>
            <span class="pad-corner-label">🔵 Игрок 1</span>
          </div>
          <div class="dock-buttons">
            <button id="btn-clear-p1" class="btn">Сброс</button>
            <button id="btn-stencil-p1" class="btn active">Траф.</button>
          </div>
        </div>

        <!-- Bottom-Right Dock: Attached Controls + Player 2 10x10 Square Pad -->
        <div class="corner-dock dock-right">
          <div class="dock-buttons">
            <button id="btn-clear-p2" class="btn">Сброс</button>
            <button id="btn-stencil-p2" class="btn active">Траф.</button>
          </div>
          <div class="pad-square pad-p2">
            <canvas id="input-canvas-p2" class="input-canvas"></canvas>
            <span class="pad-corner-label">🟣 Игрок 2</span>
          </div>
        </div>

        <div id="battle-overlay" class="overlay hidden">
          <div class="overlay-stars">🏆</div>
          <h2 id="overlay-title">Победа!</h2>
          <p id="overlay-subtitle"></p>
          <div class="overlay-actions">
            <button id="btn-2p-menu" class="btn">В меню</button>
            <button id="btn-2p-retry" class="btn btn-primary">Реванш</button>
          </div>
        </div>
      </div>
    `;
  } else {
    container.innerHTML = `
      <div class="fullscreen-battle">
        <canvas id="arena-canvas" class="arena-bg-canvas"></canvas>

        <div class="hud-top-bar">
          <span class="p1-badge">🔵 И1: <strong id="p1-score">0</strong></span>
          <span id="turn-pill" class="turn-pill p1">Ход Игрока 1 (10с)</span>
          <span class="p2-badge">🟣 И2: <strong id="p2-score">0</strong></span>
        </div>

        <div id="pvp-feedback" class="hud-feedback">Эстафета: атакуй соперника по очереди!</div>

        <div class="corner-dock dock-center">
          <div class="pad-square" id="turn-pad-box">
            <canvas id="input-canvas-turn" class="input-canvas"></canvas>
            <span class="pad-corner-label" id="turn-pad-label">🔵 Игрок 1</span>
          </div>
          <div class="dock-buttons">
            <button id="btn-2p-exit" class="btn">← Меню</button>
            <button id="btn-clear-turn" class="btn">Сброс</button>
            <button id="btn-stencil-turn" class="btn active">Траф.</button>
          </div>
        </div>

        <div id="battle-overlay" class="overlay hidden">
          <div class="overlay-stars">🏆</div>
          <h2 id="overlay-title">Победа!</h2>
          <p id="overlay-subtitle"></p>
          <div class="overlay-actions">
            <button id="btn-2p-menu" class="btn">В меню</button>
            <button id="btn-2p-retry" class="btn btn-primary">Реванш</button>
          </div>
        </div>
      </div>
    `;
  }

  const arenaCanvas = document.getElementById('arena-canvas') as HTMLCanvasElement;
  const p1ScoreEl = document.getElementById('p1-score') as HTMLElement;
  const p2ScoreEl = document.getElementById('p2-score') as HTMLElement;
  const feedbackEl = document.getElementById('pvp-feedback') as HTMLElement;
  const turnPill = document.getElementById('turn-pill');
  const turnPadLabel = document.getElementById('turn-pad-label');
  const overlay = document.getElementById('battle-overlay') as HTMLDivElement;
  const overlayTitle = document.getElementById('overlay-title') as HTMLHeadingElement;
  const overlaySubtitle = document.getElementById('overlay-subtitle') as HTMLParagraphElement;

  const renderer = new PvPRenderer(arenaCanvas);

  const sim = new PvPSimulation(undefined, {
    onThrow: (_player, _letter, isCrit) => sound.playThrow(isCrit),
    onHit: (isCrit) => sound.playHit(isCrit),
    onShield: () => sound.playShield(),
    onClash: () => sound.playClash(),
    onWin: (winner) => {
      sound.playWin();
      overlayTitle.textContent = winner === 1 ? 'Победил 🔵 Игрок 1!' : 'Победил 🟣 Игрок 2!';
      overlaySubtitle.textContent = `Счёт: 🔵 ${sim.p1.score} — 🟣 ${sim.p2.score}`;
      overlay.classList.remove('hidden');
    }
  });

  const handlePlayerStroke = (player: 1 | 2, points: Parameters<HandwritingRecognizer['recognize']>[0]) => {
    const res = recognizer.recognize(points, sim.allowedLetters, 0.54);
    if (res.matched) {
      const ok = sim.submitLetter(player, res.letter, res.score);
      if (ok) {
        sound.speakLetter(res.letter);
        p1ScoreEl.textContent = String(sim.p1.score);
        p2ScoreEl.textContent = String(sim.p2.score);
      }
    } else {
      sim.lastFeedback = `Игрок ${player}: попробуй нарисовать чётче`;
    }
    feedbackEl.textContent = sim.lastFeedback;
  };

  let pad1: InputPad | null = null;
  let pad2: InputPad | null = null;
  let padTurn: InputPad | null = null;

  if (variant === 'side_by_side') {
    const c1 = document.getElementById('input-canvas-p1') as HTMLCanvasElement;
    const c2 = document.getElementById('input-canvas-p2') as HTMLCanvasElement;
    pad1 = new InputPad(c1, { onStrokeCommitted: (pts) => handlePlayerStroke(1, pts) });
    pad2 = new InputPad(c2, { onStrokeCommitted: (pts) => handlePlayerStroke(2, pts) });

    document.getElementById('btn-clear-p1')?.addEventListener('click', () => pad1?.clear());
    document.getElementById('btn-clear-p2')?.addEventListener('click', () => pad2?.clear());

    const bSt1 = document.getElementById('btn-stencil-p1');
    const bSt2 = document.getElementById('btn-stencil-p2');
    bSt1?.addEventListener('click', () => {
      p1Stencil = !p1Stencil;
      bSt1.classList.toggle('active', p1Stencil);
    });
    bSt2?.addEventListener('click', () => {
      p2Stencil = !p2Stencil;
      bSt2.classList.toggle('active', p2Stencil);
    });
  } else {
    const cTurn = document.getElementById('input-canvas-turn') as HTMLCanvasElement;
    padTurn = new InputPad(cTurn, {
      onStrokeCommitted: (pts) => handlePlayerStroke(activeTurn, pts)
    });
    document.getElementById('btn-clear-turn')?.addEventListener('click', () => padTurn?.clear());
    const bStTurn = document.getElementById('btn-stencil-turn');
    bStTurn?.addEventListener('click', () => {
      p1Stencil = !p1Stencil;
      bStTurn.classList.toggle('active', p1Stencil);
    });
  }

  let currentSession: TwoPlayerSession | null = null;
  const cleanup = () => {
    if (rafId !== null) {
      cancelAnimationFrame(rafId);
      rafId = null;
    }
    currentSession?.cleanup();
  };

  document.getElementById('btn-2p-exit')?.addEventListener('click', () => {
    cleanup();
    onExit();
  });
  document.getElementById('btn-2p-menu')?.addEventListener('click', () => {
    cleanup();
    onExit();
  });
  document.getElementById('btn-2p-retry')?.addEventListener('click', () => {
    cleanup();
    currentSession = launchTwoPlayerBattle(container, variant, sound, recognizer, onExit);
  });

  let lastTime = performance.now();
  const loop = (now: number) => {
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    if (variant === 'turn_based' && sim.status === 'playing') {
      turnTimeLeft -= Math.min(dt, 0.05);
      if (turnTimeLeft <= 0) {
        activeTurn = activeTurn === 1 ? 2 : 1;
        turnTimeLeft = 10.0;
        padTurn?.clear();
      }
      if (turnPill) {
        turnPill.textContent = `Ход Игрока ${activeTurn} (${Math.ceil(turnTimeLeft)}с)`;
        turnPill.className = `turn-pill ${activeTurn === 1 ? 'p1' : 'p2'}`;
      }
      if (turnPadLabel) {
        turnPadLabel.textContent = activeTurn === 1 ? '🔵 Игрок 1' : '🟣 Игрок 2';
      }
    }

    const anyBusy = Boolean(pad1?.isBusy() || pad2?.isBusy() || padTurn?.isBusy());
    sim.update(dt, anyBusy ? 0.35 : 1);
    const hint = sim.getTargetHintLetter();

    if (pad1) {
      pad1.setConfig(460, p1Stencil ? hint : undefined);
      pad1.update(dt);
    }
    if (pad2) {
      pad2.setConfig(460, p2Stencil ? hint : undefined);
      pad2.update(dt);
    }
    if (padTurn) {
      padTurn.setConfig(460, p1Stencil ? hint : undefined);
      padTurn.update(dt);
    }

    if (sim.status === 'playing') {
      feedbackEl.textContent = sim.lastFeedback;
    }

    renderer.render(sim);
    rafId = requestAnimationFrame(loop);
  };

  rafId = requestAnimationFrame(loop);

  return { cleanup };
}
