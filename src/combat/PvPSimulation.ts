import type { CubeKind, FloatingText, Particle } from './GameState';

export const PVP_WIDTH = 800;
export const PVP_HEIGHT = 400;
export const PVP_GROUND_Y = 236;
export const P1_X = 115;
export const P2_X = 685;

export interface PvPFallingCube {
  id: number;
  letter: string;
  x: number;
  y: number;
  size: number;
  kind: CubeKind;
  pulse: number;
}

export interface PvPProjectile {
  id: number;
  owner: 1 | 2;
  x: number;
  y: number;
  vx: number;
  damage: number;
  isCrit: boolean;
  isBomb: boolean;
}

export interface PvPFighter {
  hp: number;
  maxHp: number;
  shieldTimer: number;
  freezeTimer: number;
  hitFlash: number;
  throwAnim: number;
  score: number;
  combo: number;
}

export interface PvPEvents {
  onThrow?: (player: 1 | 2, letter: string, isCrit: boolean) => void;
  onHit?: (isCrit: boolean) => void;
  onShield?: () => void;
  onClash?: () => void;
  onWin?: (winner: 1 | 2) => void;
}

export class PvPSimulation {
  public allowedLetters: string[];
  public status: 'playing' | 'won' = 'playing';
  public winner: 1 | 2 | null = null;

  public p1: PvPFighter = {
    hp: 160,
    maxHp: 160,
    shieldTimer: 0,
    freezeTimer: 0,
    hitFlash: 0,
    throwAnim: 0,
    score: 0,
    combo: 0
  };

  public p2: PvPFighter = {
    hp: 160,
    maxHp: 160,
    shieldTimer: 0,
    freezeTimer: 0,
    hitFlash: 0,
    throwAnim: 0,
    score: 0,
    combo: 0
  };

  public cubes: PvPFallingCube[] = [];
  public projectiles: PvPProjectile[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];
  public lastFeedback = '🔵 Игрок 1 vs 🟣 Игрок 2 — рисуйте буквы!';

  private nextId = 1;
  private spawnTimer = 0.5;
  private events: PvPEvents;

  constructor(
    allowedLetters = ['A', 'B', 'C', 'D', 'E', 'F', 'H', 'L', 'M', 'O', 'S', 'T', 'V', 'X'],
    events: PvPEvents = {}
  ) {
    this.allowedLetters = allowedLetters;
    this.events = events;
    this.spawnCube();
    this.spawnCube();
  }

  public getTargetHintLetter(): string | undefined {
    if (this.cubes.length === 0) return undefined;
    let lowest = this.cubes[0];
    for (const c of this.cubes) {
      if (c.y > lowest.y) lowest = c;
    }
    return lowest.letter;
  }

  public update(dt: number, worldTimeScale = 1): void {
    const clampedDt = Math.min(dt, 0.05);
    const slowDt = clampedDt * worldTimeScale;

    this.updateEffects(clampedDt);
    if (this.status !== 'playing') return;

    for (const f of [this.p1, this.p2]) {
      if (f.shieldTimer > 0) f.shieldTimer = Math.max(0, f.shieldTimer - slowDt);
      if (f.freezeTimer > 0) f.freezeTimer = Math.max(0, f.freezeTimer - slowDt);
      if (f.hitFlash > 0) f.hitFlash = Math.max(0, f.hitFlash - clampedDt);
      if (f.throwAnim > 0) f.throwAnim = Math.max(0, f.throwAnim - clampedDt);
    }

    this.spawnTimer -= slowDt;
    if (this.spawnTimer <= 0 && this.cubes.length < 4) {
      this.spawnCube();
      this.spawnTimer = 2.6;
    }

    for (let i = this.cubes.length - 1; i >= 0; i--) {
      const cube = this.cubes[i];
      cube.y += 16 * slowDt;
      cube.pulse += clampedDt * 4;
      if (cube.y >= PVP_GROUND_Y - 18) {
        this.spawnParticles(cube.x, cube.y, '#94a3b8', 5);
        this.cubes.splice(i, 1);
      }
    }

    // Update projectiles and check mid-air clashes + opponent hits
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.x += pr.vx * clampedDt;

      // Mid-air clash with opposing projectile
      let removed = false;
      for (let j = this.projectiles.length - 1; j >= 0; j--) {
        const other = this.projectiles[j];
        if (other.owner !== pr.owner && Math.abs(pr.x - other.x) < 26) {
          this.spawnParticles((pr.x + other.x) / 2, pr.y, '#fde047', 14);
          this.addFloatingText((pr.x + other.x) / 2, pr.y - 26, 'СТОЛКНОВЕНИЕ!', '#fde047');
          this.events.onClash?.();

          if (pr.isCrit && !other.isCrit) {
            this.projectiles.splice(j, 1);
            if (j < i) i--;
          } else if (other.isCrit && !pr.isCrit) {
            this.projectiles.splice(i, 1);
            removed = true;
          } else {
            this.projectiles.splice(Math.max(i, j), 1);
            this.projectiles.splice(Math.min(i, j), 1);
            if (j < i) i--;
            removed = true;
          }
          break;
        }
      }
      if (removed) continue;

      if (pr.owner === 1 && pr.x >= P2_X - 24) {
        this.projectiles.splice(i, 1);
        this.resolveHit(1, 2, pr);
      } else if (pr.owner === 2 && pr.x <= P1_X + 24) {
        this.projectiles.splice(i, 1);
        this.resolveHit(2, 1, pr);
      }
    }
  }

  public submitLetter(player: 1 | 2, letter: string, accuracyScore: number): boolean {
    if (this.status !== 'playing') return false;
    const actor = player === 1 ? this.p1 : this.p2;
    const opponent = player === 1 ? this.p2 : this.p1;
    const actorX = player === 1 ? P1_X : P2_X;
    const oppX = player === 1 ? P2_X : P1_X;

    if (actor.freezeTimer > 0) {
      this.lastFeedback = `Игрок ${player} заморожен ещё ${actor.freezeTimer.toFixed(1)}с!`;
      return false;
    }

    const upper = letter.toUpperCase();
    let targetIdx = -1;
    let bestY = -Infinity;
    for (let i = 0; i < this.cubes.length; i++) {
      if (this.cubes[i].letter === upper && this.cubes[i].y > bestY) {
        bestY = this.cubes[i].y;
        targetIdx = i;
      }
    }

    if (targetIdx === -1) {
      actor.combo = 0;
      this.lastFeedback = `Игрок ${player}: буква «${upper}» не на экране`;
      return false;
    }

    const cube = this.cubes[targetIdx];
    this.cubes.splice(targetIdx, 1);
    actor.combo += 1;

    if (cube.kind === 'shield') {
      actor.shieldTimer = 4.5;
      actor.score += 25;
      this.addFloatingText(actorX, PVP_GROUND_Y - 78, '🛡️ ЩИТ!', '#38bdf8');
      this.spawnParticles(actorX, PVP_GROUND_Y - 36, '#38bdf8', 14);
      this.events.onShield?.();
      this.lastFeedback = `Игрок ${player} поднял щит буквой «${upper}»!`;
      return true;
    }

    if (cube.kind === 'heart') {
      actor.hp = Math.min(actor.maxHp, actor.hp + 25);
      actor.score += 20;
      this.addFloatingText(actorX, PVP_GROUND_Y - 78, '+25 ❤️', '#f43f5e');
      this.spawnParticles(actorX, PVP_GROUND_Y - 36, '#f43f5e', 14);
      this.events.onShield?.();
      this.lastFeedback = `Игрок ${player} восстановил здоровье!`;
      return true;
    }

    if (cube.kind === 'ice') {
      opponent.freezeTimer = 2.6;
      actor.score += 30;
      this.addFloatingText(oppX, PVP_GROUND_Y - 78, '❄️ ЛЁД!', '#7dd3fc');
      this.spawnParticles(oppX, PVP_GROUND_Y - 36, '#38bdf8', 16);
      this.events.onThrow?.(player, upper, false);
      this.lastFeedback = `Игрок ${player} заморозил соперника!`;
      return true;
    }

    const isBomb = cube.kind === 'bomb';
    const isCrit = isBomb || accuracyScore >= 0.82;
    const damage = isBomb ? 38 : isCrit ? 30 : 20;

    actor.throwAnim = 0.28;
    actor.score += damage + actor.combo * 4;

    this.projectiles.push({
      id: this.nextId++,
      owner: player,
      x: actorX + (player === 1 ? 30 : -30),
      y: PVP_GROUND_Y - 40,
      vx: (player === 1 ? 1 : -1) * (isCrit ? 400 : 330),
      damage,
      isCrit,
      isBomb
    });

    this.events.onThrow?.(player, upper, isCrit);
    this.lastFeedback = `Игрок ${player} атакует буквой «${upper}»${isCrit ? ' (КРИТ!)' : ''}!`;

    if (this.cubes.length === 0) {
      this.spawnTimer = Math.min(this.spawnTimer, 0.35);
    }
    return true;
  }

  private resolveHit(attacker: 1 | 2, defender: 1 | 2, pr: PvPProjectile): void {
    const defFighter = defender === 1 ? this.p1 : this.p2;
    const defX = defender === 1 ? P1_X : P2_X;

    if (defFighter.shieldTimer > 0) {
      this.addFloatingText(defX, PVP_GROUND_Y - 76, 'БЛОК!', '#38bdf8');
      this.spawnParticles(defX, PVP_GROUND_Y - 38, '#38bdf8', 14);
      this.events.onClash?.();
      return;
    }

    defFighter.hp = Math.max(0, defFighter.hp - pr.damage);
    defFighter.hitFlash = 0.25;
    this.addFloatingText(
      defX,
      PVP_GROUND_Y - 78,
      pr.isCrit ? `КРИТ -${pr.damage}!` : `-${pr.damage}`,
      pr.isCrit ? '#fb923c' : '#ffffff'
    );
    this.spawnParticles(defX, PVP_GROUND_Y - 38, pr.isCrit ? '#f97316' : '#e2e8f0', 14);
    this.events.onHit?.(pr.isCrit);

    if (defFighter.hp <= 0) {
      this.status = 'won';
      this.winner = attacker;
      this.lastFeedback = `Победа! Игрок ${attacker} выиграл дуэль!`;
      this.spawnParticles(defX, PVP_GROUND_Y - 40, '#fbbf24', 28);
      this.events.onWin?.(attacker);
    }
  }

  private spawnCube(): void {
    const letter = this.allowedLetters[Math.floor(Math.random() * this.allowedLetters.length)];
    const r = Math.random();
    const kind: CubeKind =
      r < 0.12 ? 'shield' : r < 0.2 ? 'ice' : r < 0.26 ? 'bomb' : r < 0.31 ? 'heart' : 'attack';

    let x = 245 + Math.random() * 310;
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = 245 + Math.random() * 310;
      if (this.cubes.every((c) => Math.abs(c.x - candidate) >= 64 || c.y > 120)) {
        x = candidate;
        break;
      }
    }

    this.cubes.push({
      id: this.nextId++,
      letter,
      x,
      y: 36,
      size: 50,
      kind,
      pulse: Math.random() * Math.PI * 2
    });
  }

  private spawnParticles(x: number, y: number, color: string, count: number): void {
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2;
      const speed = 50 + Math.random() * 140;
      const life = 0.35 + Math.random() * 0.3;
      this.particles.push({
        x,
        y,
        vx: Math.cos(angle) * speed,
        vy: Math.sin(angle) * speed - 40,
        life,
        maxLife: life,
        color,
        radius: 2.5 + Math.random() * 3.5
      });
    }
  }

  private addFloatingText(x: number, y: number, text: string, color: string): void {
    this.floatingTexts.push({
      x,
      y,
      vy: -42,
      text,
      color,
      life: 0.9,
      maxLife: 0.9
    });
  }

  private updateEffects(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vy += 240 * dt;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
      const ft = this.floatingTexts[i];
      ft.y += ft.vy * dt;
      ft.life -= dt;
      if (ft.life <= 0) this.floatingTexts.splice(i, 1);
    }
  }
}
