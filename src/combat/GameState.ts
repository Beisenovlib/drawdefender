import type {
  ElementType,
  HeroWeaponType,
  LevelConfig,
  ShieldElement,
  SpecialCubeType,
  SpellEffect
} from '../types';

export const ARENA_WIDTH = 800;
export const ARENA_HEIGHT = 400;
export const GROUND_Y = 240;
export const HERO_X = 95;
export const ENEMY_MAX_X = 720;

export type CubeKind = 'attack' | 'shield' | SpecialCubeType;

export interface FallingCube {
  id: number;
  letter: string;
  x: number;
  y: number;
  size: number;
  kind: CubeKind;
  pulse: number;
}

export interface Projectile {
  id: number;
  owner: 'hero' | 'enemy';
  x: number;
  y: number;
  vx: number;
  damage: number;
  knockback: number;
  isCrit: boolean;
  element: ElementType;
  weaponType: HeroWeaponType;
  isBomb?: boolean;
  letter?: string;
}

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  color: string;
  radius: number;
}

export interface FloatingText {
  x: number;
  y: number;
  vy: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

export interface GameEvents {
  onThrow?: (letter: string, isCrit: boolean) => void;
  onHit?: (isCrit: boolean) => void;
  onShield?: () => void;
  onClash?: () => void;
  onHeroDamage?: () => void;
  onLetterOutcome?: (letter: string, hit: boolean, score: number) => void;
  onWin?: () => void;
  onLose?: () => void;
}

export type BattleStatus = 'playing' | 'won' | 'lost';

export class GameSimulation {
  public level: LevelConfig;
  public status: BattleStatus = 'playing';

  public hero = {
    x: HERO_X,
    y: GROUND_Y,
    hp: 5,
    maxHp: 5,
    shieldTimer: 0,
    shieldElement: null as ShieldElement | null,
    hitFlash: 0,
    throwAnim: 0
  };

  public enemy: {
    x: number;
    y: number;
    hp: number;
    maxHp: number;
    hitFlash: number;
    freezeTimer: number;
    walkPhase: number;
    projectileTimer: number;
  };

  public cubes: FallingCube[] = [];
  public projectiles: Projectile[] = [];
  public particles: Particle[] = [];
  public floatingTexts: FloatingText[] = [];

  public combo = 0;
  public score = 0;
  public earnedCoins = 0;
  public hitsCount = 0;
  public missesCount = 0;
  public accuracySum = 0;
  public practicedLetters = new Set<string>();
  public consecutiveMisses = 0;
  public lastFeedback = 'Нарисуй падающую букву внизу!';

  private nextId = 1;
  private spawnTimer = 0.6;
  private events: GameEvents;
  private letterWeights: Record<string, number>;

  constructor(
    level: LevelConfig,
    events: GameEvents = {},
    letterWeights: Record<string, number> = {}
  ) {
    this.level = level;
    this.events = events;
    this.letterWeights = letterWeights;
    this.enemy = {
      x: ENEMY_MAX_X - 20,
      y: GROUND_Y,
      hp: level.enemy.hp,
      maxHp: level.enemy.hp,
      hitFlash: 0,
      freezeTimer: 0,
      walkPhase: 0,
      projectileTimer: level.enemy.projectileIntervalSec * 0.65
    };
    this.spawnCube('attack');
  }

  public getIncomingEnemyElement(): ElementType | null {
    const incoming = this.projectiles.find((p) => p.owner === 'enemy');
    return incoming ? incoming.element : null;
  }

  public castSpell(effect: SpellEffect, power = 1, label = ''): boolean {
    if (this.status !== 'playing') return false;

    if (effect === 'shield_earth') {
      this.activateShield('earth', 5.0, '🪨 ЗЕМЛЯ!');
      return true;
    }
    if (effect === 'shield_water') {
      this.activateShield('water', 5.0, '🌊 ВОДА!');
      return true;
    }
    if (effect === 'shield_wind') {
      this.activateShield('wind', 5.0, '💨 ВЕТЕР!');
      return true;
    }
    if (effect === 'shield_magic') {
      this.activateShield('magic', 4.5, '🛡️ КУПОЛ!');
      return true;
    }
    if (effect === 'spell_freeze') {
      this.enemy.freezeTimer = 4.0 * power;
      this.score += 40;
      this.lastFeedback = `Заклинание «${label || 'Лёд'}»: враг заморожен!`;
      this.addFloatingText(this.enemy.x, this.enemy.y - 78, '❄️ ЗАМОРОЗКА!', '#7dd3fc');
      this.spawnParticles(this.enemy.x, this.enemy.y - 35, '#38bdf8', 20);
      this.events.onShield?.();
      return true;
    }

    const isUlt = effect === 'ult_damage';
    const damage = Math.round((isUlt ? 75 : 42) * power);
    const knockback = Math.round((isUlt ? 115 : 70) * power);
    this.hero.throwAnim = 0.35;
    this.score += damage + 25;

    this.projectiles.push({
      id: this.nextId++,
      owner: 'hero',
      x: this.hero.x + 36,
      y: GROUND_Y - 44,
      vx: isUlt ? 480 : 410,
      damage,
      knockback,
      isCrit: true,
      element: 'fire',
      weaponType: isUlt ? 'magic' : this.level.weaponType,
      isBomb: isUlt
    });

    this.lastFeedback = isUlt
      ? `УЛЬТА «${label || 'Звёздный удар'}»!`
      : `Заклинание «${label || 'Огненный шар'}»!`;
    this.events.onThrow?.('', true);
    return true;
  }

  private activateShield(element: ShieldElement, duration: number, floatingLabel: string): void {
    this.hero.shieldTimer = duration;
    this.hero.shieldElement = element;
    this.score += 30;
    this.lastFeedback = `Защита поднята: ${floatingLabel}`;
    this.addFloatingText(this.hero.x + 20, this.hero.y - 80, floatingLabel, '#38bdf8');
    this.spawnParticles(this.hero.x + 30, this.hero.y - 35, '#38bdf8', 16);
    this.events.onShield?.();
  }

  public getAverageAccuracy(): number {
    return this.hitsCount > 0 ? this.accuracySum / this.hitsCount : 0;
  }

  public computeStars(): number {
    if (this.status !== 'won') return 0;
    const avg = this.getAverageAccuracy();
    if (this.hero.hp >= 4 && avg >= 0.72) return 3;
    if (this.hero.hp >= 2) return 2;
    return 1;
  }

  public getTargetHintLetter(): string | undefined {
    if (this.cubes.length === 0) return undefined;
    let lowest = this.cubes[0];
    for (const c of this.cubes) {
      if (c.y > lowest.y) lowest = c;
    }
    return lowest.letter;
  }

  public shouldShowStencil(): boolean {
    return this.level.handwriting.showStencilHint || this.consecutiveMisses >= 2;
  }

  public update(dt: number, worldTimeScale = 1): void {
    if (this.status !== 'playing') {
      this.updateEffects(dt);
      return;
    }

    const clampedDt = Math.min(dt, 0.05);
    const slowDt = clampedDt * worldTimeScale;

    if (this.hero.shieldTimer > 0) {
      this.hero.shieldTimer = Math.max(0, this.hero.shieldTimer - slowDt);
      if (this.hero.shieldTimer === 0) {
        this.hero.shieldElement = null;
      }
    }
    if (this.hero.hitFlash > 0) this.hero.hitFlash = Math.max(0, this.hero.hitFlash - clampedDt);
    if (this.hero.throwAnim > 0) this.hero.throwAnim = Math.max(0, this.hero.throwAnim - clampedDt);
    if (this.enemy.hitFlash > 0) this.enemy.hitFlash = Math.max(0, this.enemy.hitFlash - clampedDt);
    if (this.enemy.freezeTimer > 0) this.enemy.freezeTimer = Math.max(0, this.enemy.freezeTimer - slowDt);

    // Spawn falling cubes
    this.spawnTimer -= slowDt;
    if (this.spawnTimer <= 0 && this.cubes.length < this.level.letters.maxOnScreen) {
      const hasEnemyShot = this.projectiles.some((p) => p.owner === 'enemy');
      const hasShieldCube = this.cubes.some((c) => c.kind === 'shield');
      if (hasEnemyShot && !hasShieldCube && this.hero.shieldTimer <= 0.2) {
        this.spawnCube('shield');
      } else {
        this.spawnCube(this.pickRandomCubeKind());
      }
      this.spawnTimer = this.level.letters.spawnIntervalSec;
    }

    // Update falling cubes gently without punishing forward leaps on miss
    for (let i = this.cubes.length - 1; i >= 0; i--) {
      const cube = this.cubes[i];
      cube.y += this.level.letters.fallSpeed * slowDt;
      cube.pulse += clampedDt * 4;
      if (cube.y >= GROUND_Y - 18) {
        this.spawnParticles(cube.x, cube.y, '#94a3b8', 6);
        this.cubes.splice(i, 1);
      }
    }

    // Move enemy slowly if not frozen
    if (this.enemy.freezeTimer <= 0) {
      this.enemy.walkPhase += slowDt * 4;
      this.enemy.x -= this.level.enemy.walkSpeed * slowDt;

      if (this.enemy.x <= HERO_X + 56) {
        this.damageHero(1, 'Враг ударил вблизи!');
        this.enemy.x = Math.min(ENEMY_MAX_X, this.enemy.x + 150);
      }

      if (this.level.enemy.projectileEnabled && this.enemy.x > HERO_X + 180) {
        this.enemy.projectileTimer -= slowDt;
        if (this.enemy.projectileTimer <= 0) {
          this.spawnEnemyProjectile();
          this.enemy.projectileTimer = this.level.enemy.projectileIntervalSec;
        }
      }
    }

    this.updateProjectiles(clampedDt, slowDt);
    this.updateEffects(clampedDt);
  }

  public submitLetter(letter: string, accuracyScore: number): boolean {
    if (this.status !== 'playing') return false;
    const upper = letter.toUpperCase();

    let targetIndex = -1;
    let bestY = -Infinity;
    for (let i = 0; i < this.cubes.length; i++) {
      if (this.cubes[i].letter === upper && this.cubes[i].y > bestY) {
        bestY = this.cubes[i].y;
        targetIndex = i;
      }
    }

    if (targetIndex === -1) {
      this.combo = 0;
      this.consecutiveMisses += 1;
      this.missesCount += 1;
      this.lastFeedback = `Буква «${upper}» не падает сейчас`;
      return false;
    }

    const cube = this.cubes[targetIndex];
    this.cubes.splice(targetIndex, 1);
    this.consecutiveMisses = 0;
    this.combo += 1;
    this.hitsCount += 1;
    this.accuracySum += accuracyScore;
    this.practicedLetters.add(upper);
    this.events.onLetterOutcome?.(upper, true, accuracyScore);

    if (cube.kind === 'shield') {
      this.activateShield('magic', 4.5, '🛡️ ЩИТ!');
      this.lastFeedback = `Щит поднят буквой «${upper}»!`;
      return true;
    }

    if (cube.kind === 'heart') {
      this.hero.hp = Math.min(this.hero.maxHp, this.hero.hp + 1);
      this.score += 25;
      this.lastFeedback = `Исцеление! +1 ❤️ за «${upper}»`;
      this.addFloatingText(this.hero.x, this.hero.y - 75, '+1 ❤️', '#f43f5e');
      this.spawnParticles(this.hero.x, this.hero.y - 40, '#f43f5e', 14);
      this.events.onShield?.();
      return true;
    }

    if (cube.kind === 'ice') {
      this.enemy.freezeTimer = 3.2;
      this.score += 35;
      this.lastFeedback = `Заморозка! Враг застыл на 3 сек!`;
      this.addFloatingText(this.enemy.x, this.enemy.y - 78, '❄️ ЛЁД!', '#7dd3fc');
      this.spawnParticles(this.enemy.x, this.enemy.y - 35, '#38bdf8', 18);
      this.events.onThrow?.(upper, false);
      return true;
    }

    if (cube.kind === 'gold') {
      this.earnedCoins += 15;
      this.addFloatingText(cube.x, cube.y, '+15 🪙', '#fbbf24');
    }

    const isBomb = cube.kind === 'bomb';
    const isCrit = isBomb || accuracyScore >= 0.82;
    const weaponBonus =
      this.level.weaponType === 'magic' ? 1.25 : this.level.weaponType === 'arrow' ? 1.12 : 1.0;
    const multiplier = (isBomb ? 2.2 : isCrit ? 1.75 : accuracyScore >= 0.68 ? 1.2 : 1.0) * weaponBonus;
    const damage = Math.round(20 * multiplier);
    const knockback = Math.round(44 * (isBomb ? 2.0 : isCrit ? 1.5 : 1.0));

    this.hero.throwAnim = 0.25;
    this.score += damage + this.combo * 5;
    this.projectiles.push({
      id: this.nextId++,
      owner: 'hero',
      x: this.hero.x + 34,
      y: GROUND_Y - 42,
      vx: this.level.weaponType === 'arrow' ? 470 : isCrit ? 430 : 360,
      damage,
      knockback,
      isCrit,
      element: isCrit ? 'fire' : 'stone',
      weaponType: this.level.weaponType,
      isBomb,
      letter: upper
    });

    const pct = Math.round(accuracyScore * 100);
    if (isBomb) {
      this.lastFeedback = `БОМБА «${upper}» — мощный взрыв!`;
    } else if (cube.kind === 'gold') {
      this.lastFeedback = `Золотая буква «${upper}» (+15 монет) и бросок!`;
    } else {
      this.lastFeedback = isCrit
        ? `Отлично! «${upper}» (${pct}%) — КРИТ!`
        : `Буква «${upper}» (${pct}%) — атака!`;
    }
    this.events.onThrow?.(upper, isCrit);

    if (this.cubes.length === 0) {
      this.spawnTimer = Math.min(this.spawnTimer, 0.35);
    }
    return true;
  }

  public registerUnclearAttempt(detectedLetter: string, score: number): void {
    this.combo = 0;
    this.consecutiveMisses += 1;
    this.missesCount += 1;
    const pct = Math.round(score * 100);
    this.lastFeedback = detectedLetter
      ? `Похоже на «${detectedLetter}» (${pct}%), попробуй чётче!`
      : 'Нарисуй букву покрупнее в центре';
  }

  private pickRandomCubeKind(): CubeKind {
    const specials = this.level.letters.specialCubes;
    if (specials.length === 0 || Math.random() > 0.24) return 'attack';

    const candidates = specials.filter((s) => (s === 'heart' ? this.hero.hp < this.hero.maxHp : true));
    if (candidates.length === 0) return 'attack';
    return candidates[Math.floor(Math.random() * candidates.length)];
  }

  private pickWeightedLetter(): string {
    const pool = this.level.letters.allowedLetters;
    let total = 0;
    const weights = pool.map((ch) => {
      const w = this.letterWeights[ch] ?? 1;
      total += w;
      return w;
    });
    let r = Math.random() * total;
    for (let i = 0; i < pool.length; i++) {
      r -= weights[i];
      if (r <= 0) return pool[i];
    }
    return pool[0];
  }

  private spawnCube(kind: CubeKind): void {
    const letter = this.pickWeightedLetter();
    let x = 190 + Math.random() * 420;
    for (let attempt = 0; attempt < 10; attempt++) {
      const candidate = 190 + Math.random() * 420;
      if (this.cubes.every((c) => Math.abs(c.x - candidate) >= 66 || c.y > 120)) {
        x = candidate;
        break;
      }
    }
    this.cubes.push({
      id: this.nextId++,
      letter,
      x,
      y: 34,
      size: 52,
      kind,
      pulse: Math.random() * Math.PI * 2
    });
  }

  private spawnEnemyProjectile(): void {
    const elems = this.level.enemy.allowedElements;
    const element = elems[Math.floor(Math.random() * elems.length)] ?? 'stone';
    this.projectiles.push({
      id: this.nextId++,
      owner: 'enemy',
      x: this.enemy.x - 36,
      y: GROUND_Y - 42,
      vx: -this.level.enemy.projectileSpeed,
      damage: 1,
      knockback: 0,
      isCrit: false,
      element,
      weaponType: 'stone'
    });

    if (!this.cubes.some((c) => c.kind === 'shield') && this.cubes.length < this.level.letters.maxOnScreen + 1) {
      this.spawnCube('shield');
    }
  }

  private updateProjectiles(heroDt: number, enemyDt: number): void {
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const p = this.projectiles[i];
      const stepDt = p.owner === 'hero' ? heroDt : enemyDt;
      p.x += p.vx * stepDt;

      if (p.owner === 'hero') {
        let clashing = false;
        for (let j = this.projectiles.length - 1; j >= 0; j--) {
          const ep = this.projectiles[j];
          if (ep.owner === 'enemy' && Math.abs(p.x - ep.x) < 26) {
            this.spawnParticles((p.x + ep.x) / 2, p.y, '#fbbf24', 14);
            this.addFloatingText((p.x + ep.x) / 2, p.y - 25, 'СБИТ!', '#fde047');
            this.projectiles.splice(j, 1);
            if (j < i) i--;
            this.events.onClash?.();
            if (!p.isCrit) {
              this.projectiles.splice(i, 1);
              clashing = true;
            }
            break;
          }
        }
        if (clashing) continue;

        if (p.x >= this.enemy.x - 28) {
          this.projectiles.splice(i, 1);
          this.applyHitToEnemy(p);
        } else if (p.x > ARENA_WIDTH + 40) {
          this.projectiles.splice(i, 1);
        }
      } else {
        if (this.hero.shieldTimer > 0 && p.x <= this.hero.x + 56) {
          this.projectiles.splice(i, 1);
          const sh = this.hero.shieldElement;
          const isWindReflect =
            sh === 'wind' ||
            (sh === 'earth' && p.element === 'stone') ||
            (sh === 'water' && p.element === 'fire');

          if (sh === 'wind') {
            // Wind barrier reflects incoming projectile back into the enemy!
            this.projectiles.push({
              id: this.nextId++,
              owner: 'hero',
              x: this.hero.x + 58,
              y: p.y,
              vx: 410,
              damage: 38,
              knockback: 65,
              isCrit: true,
              element: p.element,
              weaponType: 'magic'
            });
            this.spawnParticles(this.hero.x + 52, p.y, '#2dd4bf', 18);
            this.addFloatingText(this.hero.x + 55, p.y - 32, 'ОТРАЖЕНО! 💨', '#2dd4bf');
          } else if (isWindReflect) {
            this.score += 25;
            this.spawnParticles(this.hero.x + 48, p.y, '#38bdf8', 18);
            this.addFloatingText(this.hero.x + 45, p.y - 30, 'ИДЕАЛЬНЫЙ БЛОК!', '#4ade80');
          } else {
            this.spawnParticles(this.hero.x + 48, p.y, '#38bdf8', 14);
            this.addFloatingText(this.hero.x + 40, p.y - 30, 'БЛОК!', '#38bdf8');
          }
          this.events.onClash?.();
        } else if (p.x <= this.hero.x + 22) {
          this.projectiles.splice(i, 1);
          this.damageHero(p.damage, 'Попал снаряд врага!');
        }
      }
    }
  }

  private applyHitToEnemy(p: Projectile): void {
    this.enemy.hp = Math.max(0, this.enemy.hp - p.damage);
    this.enemy.hitFlash = 0.22;

    const effectiveKnockback = p.knockback * (1 - this.level.enemy.knockbackResistance);
    this.enemy.x = Math.min(ENEMY_MAX_X, this.enemy.x + effectiveKnockback);

    const color = p.isBomb ? '#ef4444' : p.isCrit ? '#f97316' : '#e2e8f0';
    this.spawnParticles(this.enemy.x - 10, this.enemy.y - 40, color, p.isCrit ? 18 : 10);
    const dmgLabel = p.isBomb ? `БУМ -${p.damage}!` : p.isCrit ? `КРИТ -${p.damage}!` : `-${p.damage}`;
    this.addFloatingText(this.enemy.x, this.enemy.y - 78, dmgLabel, p.isCrit ? '#fb923c' : '#ffffff');
    this.events.onHit?.(p.isCrit);

    if (this.enemy.hp <= 0) {
      this.status = 'won';
      this.earnedCoins += 20 + this.hero.hp * 4;
      this.lastFeedback = `Победа! ${this.level.enemy.name} повержен!`;
      this.spawnParticles(this.enemy.x, this.enemy.y - 35, '#fbbf24', 28);
      this.events.onWin?.();
    }
  }

  private damageHero(amount: number, reason: string): void {
    this.hero.hp = Math.max(0, this.hero.hp - amount);
    this.hero.hitFlash = 0.3;
    this.combo = 0;
    this.lastFeedback = reason;
    this.addFloatingText(this.hero.x, this.hero.y - 80, `-${amount} ❤️`, '#f87171');
    this.spawnParticles(this.hero.x + 10, this.hero.y - 35, '#ef4444', 14);
    this.events.onHeroDamage?.();

    if (this.hero.hp <= 0) {
      this.status = 'lost';
      this.lastFeedback = 'Враг прорвал оборону! Попробуй ещё раз.';
      this.events.onLose?.();
    }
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
