import {
  ARENA_HEIGHT,
  ARENA_WIDTH,
  GROUND_Y,
  GameSimulation
} from '../combat/GameState';

export class ArenaRenderer {
  private ctx: CanvasRenderingContext2D;
  private canvas: HTMLCanvasElement;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
  }

  public resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const cssW = rect.width > 0 ? rect.width : this.canvas.clientWidth || window.innerWidth;
    const cssH = rect.height > 0 ? rect.height : this.canvas.clientHeight || window.innerHeight;
    const w = Math.max(1, Math.floor(cssW * dpr));
    const h = Math.max(1, Math.floor(cssH * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  public render(sim: GameSimulation): void {
    this.resize();
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    ctx.save();
    ctx.clearRect(0, 0, cw, ch);

    const scale = Math.min(cw / ARENA_WIDTH, ch / ARENA_HEIGHT);
    const offsetX = (cw - ARENA_WIDTH * scale) / 2;
    const offsetY = (ch - ARENA_HEIGHT * scale) / 2;

    // Cover-like ground/sky extension across full canvas so there are no awkward boxed edges
    const bgGrad = ctx.createLinearGradient(0, 0, 0, ch);
    bgGrad.addColorStop(0, '#0f172a');
    bgGrad.addColorStop(0.75, '#1e3a5f');
    bgGrad.addColorStop(1, '#14532d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, cw, ch);

    // Paint continuous grass/earth across full canvas width aligned to GROUND_Y
    const groundScreenY = offsetY + GROUND_Y * scale;
    ctx.fillStyle = '#166534';
    ctx.fillRect(0, groundScreenY, cw, Math.max(8, 16 * scale));
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, groundScreenY + Math.max(8, 16 * scale), cw, ch - groundScreenY);

    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    this.drawBackdrop(ctx);
    this.drawFallingCubes(ctx, sim);
    this.drawHero(ctx, sim);
    this.drawEnemy(ctx, sim);
    this.drawProjectiles(ctx, sim);
    this.drawParticles(ctx, sim);
    this.drawFloatingTexts(ctx, sim);
    this.drawHUD(ctx, sim);

    ctx.restore();
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D): void {
    ctx.fillStyle = 'rgba(255,255,255,0.22)';
    for (const [sx, sy, r] of [
      [80, 45, 2],
      [210, 70, 1.5],
      [410, 38, 2.2],
      [620, 62, 1.8],
      [740, 42, 2]
    ]) {
      ctx.beginPath();
      ctx.arc(sx, sy, r, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.fillStyle = '#1e293b';
    ctx.beginPath();
    ctx.moveTo(0, GROUND_Y);
    ctx.quadraticCurveTo(180, GROUND_Y - 82, 390, GROUND_Y);
    ctx.quadraticCurveTo(580, GROUND_Y - 72, ARENA_WIDTH, GROUND_Y);
    ctx.lineTo(ARENA_WIDTH, GROUND_Y);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#166534';
    ctx.fillRect(0, GROUND_Y, ARENA_WIDTH, 16);
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, GROUND_Y + 16, ARENA_WIDTH, ARENA_HEIGHT - GROUND_Y);

    ctx.strokeStyle = 'rgba(56, 189, 248, 0.35)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(140, GROUND_Y - 75);
    ctx.lineTo(140, GROUND_Y);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawHero(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    const { x, y, hitFlash, throwAnim, shieldTimer } = sim.hero;
    const weapon = sim.level.weaponType;
    ctx.save();
    ctx.translate(x, y);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = hitFlash > 0 ? '#ef4444' : weapon === 'magic' ? '#7c3aed' : weapon === 'arrow' ? '#059669' : '#3b82f6';
    this.roundRect(ctx, -20, -54, 40, 50, 10);
    ctx.fill();

    ctx.fillStyle = weapon === 'magic' ? '#5b21b6' : weapon === 'arrow' ? '#065f46' : '#1d4ed8';
    ctx.fillRect(-24, -44, 10, 32);

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -68, 17, 0, Math.PI * 2);
    ctx.fill();

    // Hat / headband per weapon tier
    if (weapon === 'magic') {
      ctx.fillStyle = '#6d28d9';
      ctx.beginPath();
      ctx.moveTo(-18, -76);
      ctx.lineTo(0, -104);
      ctx.lineTo(18, -76);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillStyle = weapon === 'arrow' ? '#10b981' : '#2563eb';
      ctx.fillRect(-16, -80, 32, 8);
    }

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(7, -69, 2.8, 0, Math.PI * 2);
    ctx.fill();

    const armAngle = throwAnim > 0 ? -0.85 : 0.18;
    ctx.save();
    ctx.translate(10, -40);
    ctx.rotate(armAngle);
    ctx.fillStyle = '#93c5fd';
    this.roundRect(ctx, 0, -5, 24, 10, 5);
    ctx.fill();

    if (weapon === 'magic') {
      ctx.fillStyle = '#a855f7';
      ctx.fillRect(18, -16, 5, 32);
      ctx.fillStyle = '#e879f9';
      ctx.beginPath();
      ctx.arc(20, -19, 6, 0, Math.PI * 2);
      ctx.fill();
    } else if (weapon === 'arrow') {
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(16, 0, 14, -Math.PI * 0.45, Math.PI * 0.45);
      ctx.stroke();
    }
    ctx.restore();

    if (shieldTimer > 0) {
      const sh = sim.hero.shieldElement;
      const stroke =
        sh === 'earth' ? '#d97706' : sh === 'water' ? '#3b82f6' : sh === 'wind' ? '#2dd4bf' : '#38bdf8';
      const fill =
        sh === 'earth'
          ? 'rgba(217, 119, 6, 0.25)'
          : sh === 'wind'
            ? 'rgba(45, 212, 191, 0.22)'
            : 'rgba(56, 189, 248, 0.25)';
      ctx.strokeStyle = stroke;
      ctx.fillStyle = fill;
      ctx.lineWidth = 4.5;
      ctx.beginPath();
      ctx.arc(10, -42, 48, -Math.PI * 0.55, Math.PI * 0.55);
      ctx.stroke();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawEnemy(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    const { x, y, hitFlash, freezeTimer, walkPhase, hp, maxHp } = sim.enemy;
    const isFrozen = freezeTimer > 0;
    const bob = isFrozen ? 0 : Math.sin(walkPhase) * 3;
    ctx.save();
    ctx.translate(x, y + bob);

    ctx.fillStyle = 'rgba(0,0,0,0.32)';
    ctx.beginPath();
    ctx.ellipse(0, 4 - bob, 30, 8, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = hitFlash > 0 ? '#ffffff' : isFrozen ? '#7dd3fc' : sim.level.enemy.color;
    this.roundRect(ctx, -28, -62, 56, 60, 16);
    ctx.fill();

    if (isFrozen) {
      ctx.strokeStyle = '#e0f2fe';
      ctx.lineWidth = 3;
      ctx.stroke();
    }

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(-11, -38, 4.5, 0, Math.PI * 2);
    ctx.arc(6, -38, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-19, -46);
    ctx.lineTo(-4, -41);
    ctx.moveTo(14, -46);
    ctx.lineTo(0, -41);
    ctx.stroke();

    const barW = 68;
    const ratio = Math.max(0, hp / maxHp);
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    this.roundRect(ctx, -barW / 2, -82, barW, 10, 5);
    ctx.fill();
    ctx.fillStyle = isFrozen ? '#38bdf8' : ratio > 0.4 ? '#ef4444' : '#f97316';
    this.roundRect(ctx, -barW / 2 + 1, -81, Math.max(0, (barW - 2) * ratio), 8, 4);
    ctx.fill();

    ctx.restore();
  }

  private drawFallingCubes(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    const palette: Record<string, { bg: string; border: string; glow: string; badge: string; text: string }> = {
      attack: { bg: '#f8fafc', border: '#f59e0b', glow: 'rgba(251, 191, 36, 0.2)', badge: '', text: '#0f172a' },
      shield: { bg: '#0284c7', border: '#7dd3fc', glow: 'rgba(56, 189, 248, 0.3)', badge: '🛡️ ЩИТ', text: '#ffffff' },
      ice: { bg: '#0ea5e9', border: '#e0f2fe', glow: 'rgba(125, 211, 252, 0.32)', badge: '❄️ ЛЁД', text: '#ffffff' },
      bomb: { bg: '#dc2626', border: '#fca5a5', glow: 'rgba(239, 68, 68, 0.3)', badge: '💣 БУМ', text: '#ffffff' },
      gold: { bg: '#f59e0b', border: '#fef08a', glow: 'rgba(250, 204, 21, 0.35)', badge: '🪙 +15', text: '#0f172a' },
      heart: { bg: '#e11d48', border: '#fda4af', glow: 'rgba(244, 63, 94, 0.3)', badge: '❤️ +1', text: '#ffffff' }
    };

    for (const cube of sim.cubes) {
      const style = palette[cube.kind] ?? palette.attack;
      const half = cube.size / 2 + Math.sin(cube.pulse) * 1.5;

      ctx.save();
      ctx.translate(cube.x, cube.y);

      ctx.fillStyle = style.glow;
      this.roundRect(ctx, -half - 4, -half - 4, (half + 4) * 2, (half + 4) * 2, 14);
      ctx.fill();

      ctx.fillStyle = style.bg;
      ctx.strokeStyle = style.border;
      ctx.lineWidth = 3;
      this.roundRect(ctx, -half, -half, half * 2, half * 2, 11);
      ctx.fill();
      ctx.stroke();

      if (style.badge) {
        ctx.font = 'bold 10px system-ui, sans-serif';
        ctx.fillStyle = style.text;
        ctx.textAlign = 'center';
        ctx.fillText(style.badge, 0, -half + 12);
      }

      ctx.font = '800 26px system-ui, -apple-system, sans-serif';
      ctx.fillStyle = style.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(cube.letter, 0, style.badge ? 6 : 2);

      ctx.restore();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const p of sim.projectiles) {
      ctx.save();
      ctx.translate(p.x, p.y);
      if (p.owner === 'hero') {
        if (p.weaponType === 'arrow' && !p.isBomb) {
          ctx.fillStyle = p.isCrit ? '#fbbf24' : '#e2e8f0';
          ctx.fillRect(-16, -2.5, 28, 5);
          ctx.fillStyle = p.isCrit ? '#f97316' : '#38bdf8';
          ctx.beginPath();
          ctx.moveTo(18, 0);
          ctx.lineTo(7, -7);
          ctx.lineTo(7, 7);
          ctx.closePath();
          ctx.fill();
        } else if (p.weaponType === 'magic' && !p.isBomb) {
          ctx.fillStyle = p.isCrit ? 'rgba(232,121,249,0.35)' : 'rgba(168,85,247,0.35)';
          ctx.beginPath();
          ctx.arc(0, 0, 20, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = p.isCrit ? '#f0abfc' : '#c084fc';
          ctx.beginPath();
          ctx.arc(0, 0, 11, 0, Math.PI * 2);
          ctx.fill();
        } else {
          ctx.fillStyle = p.isBomb ? '#ef4444' : p.isCrit ? '#f97316' : '#cbd5e1';
          ctx.strokeStyle = p.isBomb ? '#fef08a' : p.isCrit ? '#fde047' : '#64748b';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.arc(0, 0, p.isBomb ? 17 : p.isCrit ? 15 : 11, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        }
      } else {
        const auraMap: Record<string, string> = {
          fire: 'rgba(239,68,68,0.28)',
          poison: 'rgba(34,197,94,0.3)',
          magic: 'rgba(168,85,247,0.3)',
          stone: 'rgba(148,163,184,0.28)'
        };
        const coreMap: Record<string, string> = {
          fire: '#ef4444',
          poison: '#22c55e',
          magic: '#a855f7',
          stone: '#64748b'
        };
        const edgeMap: Record<string, string> = {
          fire: '#fde047',
          poison: '#bbf7d0',
          magic: '#f0abfc',
          stone: '#e2e8f0'
        };
        ctx.fillStyle = auraMap[p.element] ?? auraMap.stone;
        ctx.beginPath();
        ctx.arc(0, 0, 22, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = coreMap[p.element] ?? coreMap.stone;
        ctx.strokeStyle = edgeMap[p.element] ?? edgeMap.stone;
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.arc(0, 0, 14, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawParticles(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const pt of sim.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  private drawFloatingTexts(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    for (const ft of sim.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = '800 20px system-ui, sans-serif';
      ctx.fillStyle = ft.color;
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  private drawHUD(ctx: CanvasRenderingContext2D, sim: GameSimulation): void {
    ctx.font = 'bold 20px system-ui, sans-serif';
    ctx.textAlign = 'left';
    let hearts = '';
    for (let i = 0; i < sim.hero.maxHp; i++) {
      hearts += i < sim.hero.hp ? '❤️ ' : '🤍 ';
    }
    ctx.fillStyle = '#ffffff';
    ctx.fillText(hearts.trim(), 18, 30);

    if (sim.earnedCoins > 0) {
      ctx.font = '700 15px system-ui, sans-serif';
      ctx.fillStyle = '#fbbf24';
      ctx.fillText(`🪙 +${sim.earnedCoins}`, 18, 54);
    }

    ctx.textAlign = 'right';
    ctx.font = '700 15px system-ui, sans-serif';
    ctx.fillStyle = '#e2e8f0';
    ctx.fillText(`${sim.level.enemy.name}  •  HP ${sim.enemy.hp}/${sim.enemy.maxHp}`, ARENA_WIDTH - 18, 28);

    if (sim.combo >= 2) {
      ctx.fillStyle = '#fbbf24';
      ctx.font = '800 16px system-ui, sans-serif';
      ctx.fillText(`Комбо x${sim.combo}`, ARENA_WIDTH - 18, 52);
    }
  }

  private roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    w: number,
    h: number,
    r: number
  ): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
