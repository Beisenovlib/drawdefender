import { SoundFX } from './audio/SoundFX';
import { GameSimulation } from './combat/GameState';
import { DEFAULT_LEVELS } from './data/defaultLevels';
import { ArenaRenderer } from './engine/ArenaRenderer';
import { InputPad } from './engine/InputPad';
import { launchTwoPlayerBattle, type TwoPlayerSession, type TwoPlayerVariant } from './modes/TwoPlayerBattle';
import { HandwritingRecognizer } from './recognition/HandwritingRecognizer';
import {
  getMatchedWordIndices,
  matchSpokenLetter,
  matchSpokenSpell,
  VoiceSpellListener
} from './recognition/SpeechRecognizer';
import { ProfileStore } from './storage/ProfileStore';
import { enterFullscreen, toggleFullscreen } from './utils/fullscreen';
import {
  openParentalGateModal,
  openProfilesModal,
  renderHomeScreen,
  renderLevelsScreen,
  renderMagicBookScreen,
  renderParentDashboardScreen,
  renderStarsText,
  type ScreenName
} from './ui/Screens';

const app = document.getElementById('app') as HTMLDivElement;
if (!app) throw new Error('#app element not found');

const store = new ProfileStore();
const sound = new SoundFX();
sound.enabled = store.getActiveProfile().soundEnabled;

const recognizer = new HandwritingRecognizer();
const voiceListener = new VoiceSpellListener();

let currentScreen: ScreenName = 'home';
let battleRafId: number | null = null;
let battleKeyHandler: ((e: KeyboardEvent) => void) | null = null;
let twoPlayerSession: TwoPlayerSession | null = null;

function stopActiveBattles(): void {
  voiceListener.stop();
  if (battleRafId !== null) {
    cancelAnimationFrame(battleRafId);
    battleRafId = null;
  }
  if (battleKeyHandler) {
    window.removeEventListener('keydown', battleKeyHandler);
    battleKeyHandler = null;
  }
  if (twoPlayerSession) {
    twoPlayerSession.cleanup();
    twoPlayerSession = null;
  }
}

function startTwoPlayer(variant: TwoPlayerVariant): void {
  stopActiveBattles();
  void enterFullscreen();
  currentScreen = 'two_player';
  sound.enabled = store.getActiveProfile().soundEnabled;
  twoPlayerSession = launchTwoPlayerBattle(
    app,
    variant,
    sound,
    recognizer,
    () => navigate('home'),
    () => startTwoPlayer(variant)
  );
}

function navigate(screen: ScreenName): void {
  stopActiveBattles();
  currentScreen = screen;
  sound.enabled = store.getActiveProfile().soundEnabled;

  const actions = {
    onStartLevel: startBattle,
    onStartTwoPlayer: startTwoPlayer,
    onNavigate: navigate
  };

  if (screen === 'home') {
    renderHomeScreen(
      app,
      store,
      sound,
      actions,
      () => openProfilesModal(app, store, () => navigate('home')),
      () => openParentalGateModal(app, () => navigate('parent_dashboard'))
    );
  } else if (screen === 'levels') {
    renderLevelsScreen(app, store, actions);
  } else if (screen === 'magic_book') {
    renderMagicBookScreen(app, store, sound, actions);
  } else if (screen === 'parent_dashboard') {
    renderParentDashboardScreen(app, store, actions);
  }
}

function startBattle(levelIndex: number): void {
  stopActiveBattles();
  void enterFullscreen();
  currentScreen = 'battle';
  const level = DEFAULT_LEVELS[levelIndex] ?? DEFAULT_LEVELS[0];
  const prof = store.getActiveProfile();
  sound.enabled = prof.soundEnabled;

  const spells = level.voice.spells;
  const spellButtonsHtml = spells
    .map((sp) => {
      const wordsHtml = sp.phrase
        .split(' ')
        .map((w, wi) => `<span class="karaoke-word" data-widx="${wi}">${w}</span>`)
        .join(' ');
      const isShield = sp.effect.startsWith('shield_');
      // Only defensive shields can be clicked in Silent Mode (with cooldown); never cheat attack buttons!
      const canTapSilent = prof.silentMode && isShield;
      return `
        <div class="spell-chip" data-spell-id="${sp.id}">
          <div class="spell-label-area ${canTapSilent ? 'clickable-shield' : ''}" data-spell-id="${sp.id}" title="${sp.labelRu}">
            <span class="spell-icon">${sp.icon}</span>
            <span class="spell-phrase">${wordsHtml}</span>
          </div>
          <button class="spell-hear-btn" data-phrase="${sp.phrase}" title="Прослушать">🔊</button>
        </div>
      `;
    })
    .join('');

  app.innerHTML = `
    <div class="fullscreen-battle">
      <canvas id="arena-canvas" class="arena-bg-canvas"></canvas>

      <div class="hud-top-stack">
        <div class="hud-top-bar">
          <button id="btn-battle-menu" class="btn">← Меню</button>
          <span class="battle-title">${level.title}</span>
          <button id="btn-battle-fs" class="btn" title="На весь экран">⛶</button>
          <span class="stat-pill">${prof.silentMode ? '🤫 Режим тишины' : '🎙️ Голос + Рисунок'}</span>
        </div>
        <div id="feedback-bar" class="hud-feedback">${level.subtitle}</div>
      </div>

      <!-- Bottom-left spell prompts & voice karaoke -->
      <div class="spells-dock">
        <div class="spells-dock-title">${
          prof.silentMode
            ? 'Щиты (нажми при угрозе, откат 6с):'
            : 'Скажи в микрофон букву или защитную фразу:'
        }</div>
        <div id="spell-chips" class="spell-chips-vertical">${spellButtonsHtml}</div>
      </div>

      <!-- Bottom-right 10x10 Square Touchpad + All player buttons right beside it -->
      <div class="corner-dock dock-right">
        <div class="dock-buttons">
          <button id="btn-mic" class="btn btn-mic ${prof.silentMode ? 'hidden' : ''}">
            🎙️ Голос
          </button>
          <button id="btn-clear" class="btn">Сброс</button>
          <button id="btn-stencil" class="btn">Траф.</button>
          <button id="btn-sound" class="btn">Звук</button>
        </div>
        <div class="pad-square pad-1p">
          <canvas id="input-canvas" class="input-canvas"></canvas>
          <span class="pad-corner-label">✏️ Рисуй</span>
        </div>
      </div>

      <div id="battle-overlay" class="overlay hidden">
        <div id="overlay-stars" class="overlay-stars"></div>
        <h2 id="overlay-title">Победа!</h2>
        <p id="overlay-subtitle"></p>
        <div class="overlay-actions">
          <button id="btn-overlay-menu" class="btn">В меню</button>
          <button id="btn-retry" class="btn">Ещё раз</button>
          <button id="btn-next" class="btn btn-primary">Следующий уровень</button>
        </div>
      </div>
    </div>
  `;

  const arenaCanvas = document.getElementById('arena-canvas') as HTMLCanvasElement;
  const inputCanvas = document.getElementById('input-canvas') as HTMLCanvasElement;
  const feedbackBar = document.getElementById('feedback-bar') as HTMLDivElement;
  const btnBattleMenu = document.getElementById('btn-battle-menu') as HTMLButtonElement;
  const btnStencil = document.getElementById('btn-stencil') as HTMLButtonElement;
  const btnSound = document.getElementById('btn-sound') as HTMLButtonElement;
  const btnClear = document.getElementById('btn-clear') as HTMLButtonElement;
  const btnMic = document.getElementById('btn-mic') as HTMLButtonElement;
  const overlay = document.getElementById('battle-overlay') as HTMLDivElement;
  const overlayStars = document.getElementById('overlay-stars') as HTMLDivElement;
  const overlayTitle = document.getElementById('overlay-title') as HTMLHeadingElement;
  const overlaySubtitle = document.getElementById('overlay-subtitle') as HTMLParagraphElement;
  const btnOverlayMenu = document.getElementById('btn-overlay-menu') as HTMLButtonElement;
  const btnRetry = document.getElementById('btn-retry') as HTMLButtonElement;
  const btnNext = document.getElementById('btn-next') as HTMLButtonElement;

  const renderer = new ArenaRenderer(arenaCanvas);
  let manualStencilEnabled = level.handwriting.showStencilHint;
  let silentShieldCooldown = 0;

  const weights = store.getLetterWeights(level.letters.allowedLetters);

  const sim = new GameSimulation(
    level,
    {
      onThrow: (_letter, isCrit) => sound.playThrow(isCrit),
      onHit: (isCrit) => sound.playHit(isCrit),
      onShield: () => sound.playShield(),
      onClash: () => sound.playClash(),
      onHeroDamage: () => sound.playDamage(),
      onLetterOutcome: (letter, hit, score) => store.recordLetterResult(letter, hit, score),
      onWin: () => {
        voiceListener.stop();
        sound.playWin();
        const stars = sim.computeStars();
        store.recordBattleWin(level.id, levelIndex, level.enemy.name, stars, sim.score, sim.earnedCoins);
        const avgPct = Math.round(sim.getAverageAccuracy() * 100);
        const practiced = Array.from(sim.practicedLetters).sort().join(', ');
        overlayStars.textContent = renderStarsText(stars);
        overlayTitle.textContent = 'Победа!';
        overlaySubtitle.textContent = `Точность: ${avgPct}% • Монеты: +${sim.earnedCoins} 🪙${
          practiced ? ` • Буквы: ${practiced}` : ''
        }`;
        btnNext.style.display = levelIndex < DEFAULT_LEVELS.length - 1 ? 'inline-block' : 'none';
        overlay.classList.remove('hidden');
      },
      onLose: () => {
        voiceListener.stop();
        overlayStars.textContent = '☆☆☆';
        overlayTitle.textContent = 'Поражение';
        overlaySubtitle.textContent = 'Враг прорвался к герою. Попробуем ещё раз!';
        btnNext.style.display = 'none';
        overlay.classList.remove('hidden');
      }
    },
    weights
  );

  const pad = new InputPad(inputCanvas, {
    onStrokeCommitted: (points) => {
      const result = recognizer.recognize(
        points,
        sim.level.letters.allowedLetters,
        sim.level.handwriting.recognitionThreshold
      );

      if (result.matched) {
        const hit = sim.submitLetter(result.letter, result.score);
        if (hit) sound.speakLetter(result.letter);
      } else {
        sim.registerUnclearAttempt(result.letter, result.score);
      }
      feedbackBar.textContent = sim.lastFeedback;
    }
  });

  const clearKaraoke = () => {
    app.querySelectorAll('.karaoke-word.hit').forEach((el) => el.classList.remove('hit'));
  };

  const triggerSpellById = (spellId: string) => {
    if (sim.status !== 'playing') return;
    const sp = spells.find((s) => s.id === spellId);
    if (!sp) return;
    sim.castSpell(sp.effect, sp.power, sp.phrase);
    clearKaraoke();
    feedbackBar.textContent = sim.lastFeedback;
  };

  // Only defensive shields are clickable in Silent Mode (with fair 6s cooldown)
  app.querySelectorAll<HTMLElement>('.clickable-shield').forEach((el) => {
    el.addEventListener('click', () => {
      if (silentShieldCooldown > 0) {
        feedbackBar.textContent = `Щит перезаряжается (${Math.ceil(silentShieldCooldown)}с)`;
        return;
      }
      triggerSpellById(el.dataset.spellId ?? '');
      silentShieldCooldown = 6.0;
    });
  });

  app.querySelectorAll<HTMLButtonElement>('.spell-hear-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      sound.speakPhrase(btn.dataset.phrase ?? '');
    });
  });

  const updateMicButton = () => {
    btnMic.classList.toggle('listening', voiceListener.isListening);
    btnMic.textContent = voiceListener.isListening ? '🎙️ Слушаю' : '🎙️ Голос';
  };

  btnMic.addEventListener('click', () => {
    if (voiceListener.isListening) {
      voiceListener.stop();
      clearKaraoke();
      updateMicButton();
      return;
    }

    const started = voiceListener.start(
      (transcript, _isFinal, alternatives) => {
        sim.lastFeedback = `Слышу: «${transcript}»`;
        feedbackBar.textContent = sim.lastFeedback;

        // 1. Check multi-word/phrase spells across alternatives
        for (const candidateText of [transcript, ...alternatives]) {
          app.querySelectorAll<HTMLElement>('.spell-chip').forEach((chip) => {
            const sp = spells.find((s) => s.id === chip.dataset.spellId);
            if (!sp) return;
            const matchedIdx = new Set(getMatchedWordIndices(candidateText, sp.phrase));
            chip.querySelectorAll<HTMLElement>('.karaoke-word').forEach((wEl) => {
              const idx = Number(wEl.dataset.widx);
              if (matchedIdx.has(idx)) wEl.classList.add('hit');
            });
          });

          const spellMatch = matchSpokenSpell(candidateText, spells, level.voice.speechMatchThreshold);
          if (spellMatch) {
            voiceListener.stop();
            updateMicButton();
            triggerSpellById(spellMatch.spell.id);
            return;
          }
        }

        // 2. Check spoken falling letters (handles homophones like "see" -> C, "oh" -> O)
        const activeLetters = sim.cubes.map((c) => c.letter);
        for (const candidateText of [...alternatives, transcript]) {
          const spokenChar = matchSpokenLetter(candidateText, activeLetters);
          if (spokenChar) {
            const ok = sim.submitLetter(spokenChar, 0.8);
            if (ok) {
              sound.speakLetter(spokenChar);
              voiceListener.stop();
              updateMicButton();
              feedbackBar.textContent = sim.lastFeedback;
              return;
            }
          }
        }
      },
      (errMsg) => {
        sim.lastFeedback = errMsg;
        feedbackBar.textContent = errMsg;
        updateMicButton();
      },
      () => {
        clearKaraoke();
        updateMicButton();
      }
    );
    if (started) updateMicButton();
  });

  const updateButtons = () => {
    btnStencil.textContent = manualStencilEnabled ? 'Траф: ВКЛ' : 'Траф: ВЫКЛ';
    btnStencil.classList.toggle('active', manualStencilEnabled);
    btnSound.textContent = sound.enabled ? '🔊 Звук' : '🔇 Тихо';
    btnSound.classList.toggle('active', sound.enabled);
  };

  updateButtons();

  btnBattleMenu.addEventListener('click', () => navigate('levels'));
  document.getElementById('btn-battle-fs')?.addEventListener('click', () => {
    void toggleFullscreen();
  });
  btnOverlayMenu.addEventListener('click', () => navigate('levels'));
  btnRetry.addEventListener('click', () => startBattle(levelIndex));
  btnNext.addEventListener('click', () => {
    if (levelIndex < DEFAULT_LEVELS.length - 1) startBattle(levelIndex + 1);
  });

  btnStencil.addEventListener('click', () => {
    manualStencilEnabled = !manualStencilEnabled;
    updateButtons();
  });

  btnSound.addEventListener('click', () => {
    sound.enabled = store.toggleSound();
    updateButtons();
  });

  btnClear.addEventListener('click', () => pad.clear());

  battleKeyHandler = (e: KeyboardEvent) => {
    if (currentScreen !== 'battle') return;
    if (/^[a-zA-Z]$/.test(e.key)) {
      const ch = e.key.toUpperCase();
      const ok = sim.submitLetter(ch, 0.78);
      if (ok) sound.speakLetter(ch);
      feedbackBar.textContent = sim.lastFeedback;
    }
  };
  window.addEventListener('keydown', battleKeyHandler);

  let lastTime = performance.now();
  const loop = (now: number) => {
    if (currentScreen !== 'battle') return;
    const dt = (now - lastTime) / 1000;
    lastTime = now;

    if (silentShieldCooldown > 0) silentShieldCooldown = Math.max(0, silentShieldCooldown - dt);

    const worldTimeScale = voiceListener.isListening
      ? level.voice.focusSlowdownFactor
      : pad.isBusy()
        ? 0.25
        : 1;
    sim.update(dt, worldTimeScale);

    const incomingElem = sim.getIncomingEnemyElement();
    app.querySelectorAll<HTMLElement>('.spell-chip').forEach((chip) => {
      const sp = spells.find((s) => s.id === chip.dataset.spellId);
      const isCounter = Boolean(incomingElem && sp?.counters?.includes(incomingElem));
      chip.classList.toggle('counter-alert', isCounter);
    });

    const showStencil = manualStencilEnabled || sim.consecutiveMisses >= 2;
    const hintLetter = showStencil ? sim.getTargetHintLetter() : undefined;
    pad.setConfig(sim.level.handwriting.multiStrokeDelayMs, hintLetter);

    renderer.render(sim);
    pad.update(dt);

    if (sim.status === 'playing') {
      feedbackBar.textContent = sim.lastFeedback;
    }

    battleRafId = requestAnimationFrame(loop);
  };

  battleRafId = requestAnimationFrame(loop);
}

window.addEventListener('contextmenu', (e) => {
  if (currentScreen === 'battle' || currentScreen === 'two_player') {
    e.preventDefault();
  }
});

navigate('home');
