import { SoundFX } from '../audio/SoundFX';
import { DEFAULT_LEVELS } from '../data/defaultLevels';
import type { TwoPlayerVariant } from '../modes/TwoPlayerBattle';
import { AVATAR_OPTIONS, ProfileStore } from '../storage/ProfileStore';
import { isFullscreenActive, toggleFullscreen } from '../utils/fullscreen';

export type ScreenName = 'home' | 'levels' | 'magic_book' | 'parent_dashboard' | 'battle' | 'two_player';

export interface AppShellActions {
  onStartLevel: (levelIndex: number) => void;
  onStartTwoPlayer: (variant: TwoPlayerVariant) => void;
  onNavigate: (screen: ScreenName) => void;
}

export function renderStarsText(stars: number): string {
  return '★'.repeat(stars) + '☆'.repeat(Math.max(0, 3 - stars));
}

export function renderHomeScreen(
  container: HTMLElement,
  store: ProfileStore,
  sound: SoundFX,
  actions: AppShellActions,
  onOpenProfiles: () => void,
  onOpenParentGate: () => void
): void {
  const prof = store.getActiveProfile();
  const totalStars = store.getTotalStars(prof);
  const maxStars = DEFAULT_LEVELS.length * 3;
  const nextLevelIdx = Math.min(prof.unlockedLevelIndex, DEFAULT_LEVELS.length - 1);
  const nextLevel = DEFAULT_LEVELS[nextLevelIdx];

  container.innerHTML = `
    <div class="screen-shell">
      <header class="top-bar">
        <button id="btn-profile-switch" class="profile-pill" title="Сменить профиль">
          <span class="avatar-emoji">${prof.avatar}</span>
          <span class="profile-name">${escapeHtml(prof.name)}</span>
          <span class="chevron">▾</span>
        </button>

        <div class="resource-pills">
          <span class="stat-pill">⭐ ${totalStars}/${maxStars}</span>
          <span class="stat-pill">🪙 ${prof.coins}</span>
          <button id="btn-home-silent" class="btn ${prof.silentMode ? 'active' : ''}" title="Режим тишины (без микрофона)">
            ${prof.silentMode ? '🤫 Тихо' : '🎙️ Голос'}
          </button>
          <button id="btn-home-sound" class="btn ${prof.soundEnabled ? 'active' : ''}" title="Звук">
            ${prof.soundEnabled ? '🔊' : '🔇'}
          </button>
          <button id="btn-home-fs" class="btn ${isFullscreenActive() ? 'active' : ''}" title="На весь экран">
            ⛶
          </button>
        </div>
      </header>

      <main class="home-main">
        <div class="hero-banner">
          <div class="hero-emblem">🛡️ ✏️</div>
          <h1>DrawDefender</h1>
          <p class="hero-tagline">Рисуй английские буквы, защищайся и побеждай монстров!</p>
          <button id="btn-quick-play" class="btn btn-primary btn-play-big">
            ▶ Играть: ${escapeHtml(nextLevel.title)}
          </button>
        </div>

        <div class="menu-grid">
          <button id="btn-go-levels" class="menu-card">
            <span class="menu-icon">🗺️</span>
            <span class="menu-title">Уровни</span>
            <span class="menu-desc">${DEFAULT_LEVELS.length} этапов • от 5+ лет</span>
          </button>

          <button id="btn-go-2p" class="menu-card menu-card-2p">
            <span class="menu-icon">👥</span>
            <span class="menu-title">Вдвоём (2P)</span>
            <span class="menu-desc">Планшет, панель или по очереди</span>
          </button>

          <button id="btn-go-book" class="menu-card">
            <span class="menu-icon">📖</span>
            <span class="menu-title">Книга магии</span>
            <span class="menu-desc">Буквы A–Z и монстры</span>
          </button>

          <button id="btn-go-parent" class="menu-card menu-card-adult">
            <span class="menu-icon">🔒</span>
            <span class="menu-title">Взрослым</span>
            <span class="menu-desc">Прогресс и настройки</span>
          </button>
        </div>
      </main>
    </div>
  `;

  container.querySelector('#btn-profile-switch')?.addEventListener('click', onOpenProfiles);
  container.querySelector('#btn-home-silent')?.addEventListener('click', () => {
    store.toggleSilentMode();
    renderHomeScreen(container, store, sound, actions, onOpenProfiles, onOpenParentGate);
  });
  container.querySelector('#btn-home-sound')?.addEventListener('click', () => {
    sound.enabled = store.toggleSound();
    renderHomeScreen(container, store, sound, actions, onOpenProfiles, onOpenParentGate);
  });
  container.querySelector('#btn-home-fs')?.addEventListener('click', async () => {
    await toggleFullscreen();
    renderHomeScreen(container, store, sound, actions, onOpenProfiles, onOpenParentGate);
  });
  container.querySelector('#btn-quick-play')?.addEventListener('click', () => {
    actions.onStartLevel(nextLevelIdx);
  });
  container.querySelector('#btn-go-levels')?.addEventListener('click', () => {
    actions.onNavigate('levels');
  });
  container.querySelector('#btn-go-2p')?.addEventListener('click', () => {
    openTwoPlayerModal(container, actions.onStartTwoPlayer);
  });
  container.querySelector('#btn-go-book')?.addEventListener('click', () => {
    actions.onNavigate('magic_book');
  });
  container.querySelector('#btn-go-parent')?.addEventListener('click', onOpenParentGate);
}

export function renderLevelsScreen(
  container: HTMLElement,
  store: ProfileStore,
  actions: AppShellActions
): void {
  const data = store.getData();
  const prof = store.getActiveProfile();

  const cardsHtml = DEFAULT_LEVELS.map((lvl, idx) => {
    const unlocked = data.unlockAllLevels || idx <= prof.unlockedLevelIndex;
    const prog = prof.levelProgress[lvl.id];
    const stars = prog?.stars ?? 0;

    return `
      <button
        class="level-card ${unlocked ? '' : 'locked'}"
        data-level-index="${idx}"
        ${unlocked ? '' : 'disabled'}
      >
        <div class="level-card-top">
          <span class="level-badge">${idx + 1}</span>
          <span class="age-pill">${lvl.recommendedAge}</span>
        </div>
        <div class="level-card-title">${escapeHtml(lvl.title)}</div>
        <div class="level-card-sub">${escapeHtml(lvl.subtitle)}</div>
        <div class="level-card-enemy" style="--enemy-color: ${lvl.enemy.color}">
          <span class="enemy-dot"></span> ${escapeHtml(lvl.enemy.name)}
        </div>
        <div class="level-card-stars">${unlocked ? renderStarsText(stars) : '🔒 Закрыто'}</div>
      </button>
    `;
  }).join('');

  container.innerHTML = `
    <div class="screen-shell">
      <header class="top-bar">
        <button id="btn-back-home" class="btn">← В меню</button>
        <h2 class="screen-title">Выбор уровня</h2>
        <span class="stat-pill">⭐ ${store.getTotalStars(prof)}</span>
      </header>
      <main class="scroll-content">
        <div class="levels-grid">${cardsHtml}</div>
      </main>
    </div>
  `;

  container.querySelector('#btn-back-home')?.addEventListener('click', () => actions.onNavigate('home'));
  container.querySelectorAll<HTMLButtonElement>('.level-card[data-level-index]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const idx = Number(btn.dataset.levelIndex);
      actions.onStartLevel(idx);
    });
  });
}

export function renderMagicBookScreen(
  container: HTMLElement,
  store: ProfileStore,
  sound: SoundFX,
  actions: AppShellActions
): void {
  const prof = store.getActiveProfile();
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

  const letterTiles = alphabet
    .map((ch) => {
      const stat = prof.letterStats[ch];
      const practiced = Boolean(stat && stat.hits > 0);
      const avg = practiced ? Math.round((stat!.totalScore / stat!.hits) * 100) : 0;
      return `
        <button class="book-letter ${practiced ? 'opened' : ''}" data-letter="${ch}">
          <span class="book-char">${ch}</span>
          <span class="book-meta">${practiced ? `${avg}%` : 'Нажми'}</span>
        </button>
      `;
    })
    .join('');

  const monstersHtml = DEFAULT_LEVELS.map((lvl) => {
    const defeated = prof.defeatedEnemies.includes(lvl.enemy.name);
    return `
      <div class="monster-card ${defeated ? 'defeated' : ''}">
        <span class="monster-dot" style="background: ${defeated ? lvl.enemy.color : '#334155'}"></span>
        <div>
          <div class="monster-name">${defeated ? escapeHtml(lvl.enemy.name) : '???'}</div>
          <div class="monster-sub">${defeated ? 'Побеждён!' : escapeHtml(lvl.title)}</div>
        </div>
      </div>
    `;
  }).join('');

  container.innerHTML = `
    <div class="screen-shell">
      <header class="top-bar">
        <button id="btn-back-home" class="btn">← В меню</button>
        <h2 class="screen-title">Книга магии</h2>
        <span class="stat-pill">🔊 Нажми на букву</span>
      </header>
      <main class="scroll-content">
        <section class="book-section">
          <h3>Английский алфавит (A–Z)</h3>
          <div class="book-grid">${letterTiles}</div>
        </section>
        <section class="book-section">
          <h3>Бестиарий врагов</h3>
          <div class="monsters-grid">${monstersHtml}</div>
        </section>
      </main>
    </div>
  `;

  container.querySelector('#btn-back-home')?.addEventListener('click', () => actions.onNavigate('home'));
  container.querySelectorAll<HTMLButtonElement>('.book-letter[data-letter]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const ch = btn.dataset.letter ?? 'A';
      sound.speakLetter(ch);
      btn.classList.add('pulse');
      setTimeout(() => btn.classList.remove('pulse'), 250);
    });
  });
}

export function renderParentDashboardScreen(
  container: HTMLElement,
  store: ProfileStore,
  actions: AppShellActions
): void {
  const data = store.getData();
  const prof = store.getActiveProfile();

  const entries = Object.entries(prof.letterStats);
  let totalHits = 0;
  let totalMisses = 0;
  let scoreSum = 0;
  const weakLetters: string[] = [];

  for (const [ch, st] of entries) {
    totalHits += st.hits;
    totalMisses += st.misses;
    scoreSum += st.totalScore;
    if (st.misses > 0 && st.misses >= st.hits * 0.5) {
      weakLetters.push(ch);
    }
  }

  const avgAcc = totalHits > 0 ? Math.round((scoreSum / totalHits) * 100) : 0;

  container.innerHTML = `
    <div class="screen-shell">
      <header class="top-bar">
        <button id="btn-back-home" class="btn">← В меню</button>
        <h2 class="screen-title">Кабинет взрослого</h2>
        <span class="stat-pill">Профиль: ${escapeHtml(prof.name)}</span>
      </header>

      <main class="scroll-content dashboard-grid">
        <div class="dash-card">
          <h3>📊 Дневник прогресса</h3>
          <div class="dash-metrics">
            <div><strong>${entries.filter(([, s]) => s.hits > 0).length}/26</strong><span>букв изучено</span></div>
            <div><strong>${avgAcc}%</strong><span>средняя точность</span></div>
            <div><strong>${totalHits}</strong><span>удачных атак</span></div>
            <div><strong>${totalMisses}</strong><span>промахов</span></div>
          </div>
          <p class="dash-note">
            Проблемные буквы (адаптивное повторение):
            <strong>${weakLetters.length > 0 ? weakLetters.join(', ') : 'пока не выявлены'}</strong>
          </p>
        </div>

        <div class="dash-card">
          <h3>⚙️ Настройки и контроль</h3>
          <label class="toggle-row">
            <input type="checkbox" id="chk-unlock-all" ${data.unlockAllLevels ? 'checked' : ''} />
            <span>Открыть все уровни сразу (удобно для проверки)</span>
          </label>
          <div class="limit-row">
            <span>Лимит экранного времени в день:</span>
            <select id="sel-daily-limit" class="level-select">
              <option value="0" ${data.dailyLimitMinutes === 0 ? 'selected' : ''}>Без лимита</option>
              <option value="15" ${data.dailyLimitMinutes === 15 ? 'selected' : ''}>15 минут</option>
              <option value="20" ${data.dailyLimitMinutes === 20 ? 'selected' : ''}>20 минут</option>
              <option value="30" ${data.dailyLimitMinutes === 30 ? 'selected' : ''}>30 минут</option>
            </select>
          </div>
          <div class="dash-actions">
            <button id="btn-reset-progress" class="btn btn-danger">Сбросить прогресс профиля</button>
          </div>
        </div>

        <div class="dash-card">
          <h3>🛠️ Редактор уровней «по заказу»</h3>
          <p class="dash-note">
            Полноценный конструктор с ползунками, своими списками слов и предложениями на 5–8 слов появится на Этапе 4.
          </p>
        </div>
      </main>
    </div>
  `;

  container.querySelector('#btn-back-home')?.addEventListener('click', () => actions.onNavigate('home'));
  const chkUnlock = container.querySelector('#chk-unlock-all') as HTMLInputElement | null;
  chkUnlock?.addEventListener('change', () => {
    store.setUnlockAllLevels(chkUnlock.checked);
  });

  const selLimit = container.querySelector('#sel-daily-limit') as HTMLSelectElement | null;
  selLimit?.addEventListener('change', () => {
    store.setDailyLimitMinutes(Number(selLimit.value));
  });

  container.querySelector('#btn-reset-progress')?.addEventListener('click', () => {
    store.resetActiveProfileProgress();
    renderParentDashboardScreen(container, store, actions);
  });
}

export function openProfilesModal(
  root: HTMLElement,
  store: ProfileStore,
  onChanged: () => void
): void {
  const data = store.getData();
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';

  const listHtml = data.profiles
    .map(
      (p) => `
      <button class="profile-row ${p.id === data.activeProfileId ? 'active' : ''}" data-pid="${p.id}">
        <span>${p.avatar} ${escapeHtml(p.name)}</span>
        <span>⭐ ${store.getTotalStars(p)}</span>
      </button>
    `
    )
    .join('');

  const avatarsHtml = AVATAR_OPTIONS.map(
    (av, i) => `<button type="button" class="avatar-pick ${i === 0 ? 'selected' : ''}" data-av="${av}">${av}</button>`
  ).join('');

  modal.innerHTML = `
    <div class="modal-box">
      <h3>Профили игроков</h3>
      <div class="profiles-list">${listHtml}</div>
      <div class="new-profile-form">
        <div class="avatar-picker">${avatarsHtml}</div>
        <div class="input-row">
          <input id="inp-profile-name" type="text" maxlength="18" placeholder="Имя нового игрока..." />
          <button id="btn-create-profile" class="btn btn-primary">Создать</button>
        </div>
      </div>
      <button id="btn-close-modal" class="btn">Закрыть</button>
    </div>
  `;

  root.appendChild(modal);

  let selectedAvatar = AVATAR_OPTIONS[0];
  modal.querySelectorAll<HTMLButtonElement>('.avatar-pick').forEach((b) => {
    b.addEventListener('click', () => {
      modal.querySelectorAll('.avatar-pick').forEach((x) => x.classList.remove('selected'));
      b.classList.add('selected');
      selectedAvatar = b.dataset.av ?? AVATAR_OPTIONS[0];
    });
  });

  modal.querySelectorAll<HTMLButtonElement>('.profile-row[data-pid]').forEach((b) => {
    b.addEventListener('click', () => {
      store.setActiveProfile(b.dataset.pid ?? '');
      modal.remove();
      onChanged();
    });
  });

  modal.querySelector('#btn-create-profile')?.addEventListener('click', () => {
    const inp = modal.querySelector('#inp-profile-name') as HTMLInputElement;
    store.addProfile(inp.value, selectedAvatar);
    modal.remove();
    onChanged();
  });

  modal.querySelector('#btn-close-modal')?.addEventListener('click', () => modal.remove());
}

export function openParentalGateModal(root: HTMLElement, onSuccess: () => void): void {
  const a = 4 + Math.floor(Math.random() * 6);
  const b = 3 + Math.floor(Math.random() * 7);
  const expected = a * b;

  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-box">
      <h3>🔒 Вход для взрослых</h3>
      <p>Чтобы открыть дневник прогресса и настройки, решите пример:</p>
      <div class="math-prompt">${a} × ${b} = ?</div>
      <div class="input-row">
        <input id="inp-gate-ans" type="number" inputmode="numeric" placeholder="Ответ" />
        <button id="btn-gate-ok" class="btn btn-primary">Войти</button>
      </div>
      <div id="gate-err" class="gate-err"></div>
      <button id="btn-gate-cancel" class="btn">Отмена</button>
    </div>
  `;

  root.appendChild(modal);
  const inp = modal.querySelector('#inp-gate-ans') as HTMLInputElement;
  const err = modal.querySelector('#gate-err') as HTMLDivElement;
  inp.focus();

  const submit = () => {
    if (Number(inp.value) === expected) {
      modal.remove();
      onSuccess();
    } else {
      err.textContent = 'Неверный ответ, попробуйте ещё раз.';
      inp.value = '';
      inp.focus();
    }
  };

  modal.querySelector('#btn-gate-ok')?.addEventListener('click', submit);
  inp.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') submit();
  });
  modal.querySelector('#btn-gate-cancel')?.addEventListener('click', () => modal.remove());
}

export function openTwoPlayerModal(
  root: HTMLElement,
  onSelect: (variant: TwoPlayerVariant) => void
): void {
  const modal = document.createElement('div');
  modal.className = 'modal-backdrop';
  modal.innerHTML = `
    <div class="modal-box">
      <h3>👥 Игра вдвоём (2P)</h3>
      <p>Выберите удобный формат для вашего экрана:</p>
      <button id="btn-2p-side" class="menu-card" style="width:100%">
        <span class="menu-icon">🖥️</span>
        <span class="menu-title">Бок о бок (Планшет / Панель)</span>
        <span class="menu-desc">Два независимых поля ввода слева и справа одновременно</span>
      </button>
      <button id="btn-2p-turn" class="menu-card" style="width:100%">
        <span class="menu-icon">📱</span>
        <span class="menu-title">Эстафета по очереди (Телефон)</span>
        <span class="menu-desc">Одно большое поле — смена игрока каждые 10 секунд</span>
      </button>
      <button id="btn-2p-cancel" class="btn">Отмена</button>
    </div>
  `;

  root.appendChild(modal);
  modal.querySelector('#btn-2p-side')?.addEventListener('click', () => {
    modal.remove();
    onSelect('side_by_side');
  });
  modal.querySelector('#btn-2p-turn')?.addEventListener('click', () => {
    modal.remove();
    onSelect('turn_based');
  });
  modal.querySelector('#btn-2p-cancel')?.addEventListener('click', () => modal.remove());
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}
