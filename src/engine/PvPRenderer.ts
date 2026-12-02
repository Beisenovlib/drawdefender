import {
  P1_X,
  P2_X,
  PVP_GROUND_Y,
  PVP_HEIGHT,
  PVP_WIDTH,
  type PvPFighter,
  PvPSimulation
} from '../combat/PvPSimulation';

export class PvPRenderer {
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

  public render(sim: PvPSimulation): void {
    this.resize();
    const ctx = this.ctx;
    const cw = this.canvas.width;
    const ch = this.canvas.height;

    ctx.save();
    ctx.clearRect(0, 0, cw, ch);

    const scale = Math.min(cw / PVP_WIDTH, ch / PVP_HEIGHT);
    const offsetX = (cw - PVP_WIDTH * scale) / 2;
    const offsetY = (ch - PVP_HEIGHT * scale) / 2;

    const bgGrad = ctx.createLinearGradient(0, 0, 0, ch);
    bgGrad.addColorStop(0, '#0f172a');
    bgGrad.addColorStop(0.58, '#1e3a5f');
    bgGrad.addColorStop(1, '#14532d');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, cw, ch);

    const groundScreenY = offsetY + PVP_GROUND_Y * scale;
    ctx.fillStyle = '#166534';
    ctx.fillRect(0, groundScreenY, cw, Math.max(8, 16 * scale));
    ctx.fillStyle = '#14532d';
    ctx.fillRect(0, groundScreenY + Math.max(8, 16 * scale), cw, ch - groundScreenY);

    ctx.translate(offsetX, offsetY);
    ctx.scale(scale, scale);

    // Center duel divider
    ctx.strokeStyle = 'rgba(255,255,255,0.12)';
    ctx.setLineDash([6, 6]);
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(PVP_WIDTH / 2, 70);
    ctx.lineTo(PVP_WIDTH / 2, PVP_GROUND_Y);
    ctx.stroke();
    ctx.setLineDash([]);

    this.drawCubes(ctx, sim);
    this.drawFighter(ctx, sim.p1, P1_X, 1);
    this.drawFighter(ctx, sim.p2, P2_X, 2);
    this.drawProjectiles(ctx, sim);
    this.drawEffects(ctx, sim);

    ctx.restore();
  }

  private drawFighter(
    ctx: CanvasRenderingContext2D,
    f: PvPFighter,
    x: number,
    player: 1 | 2
  ): void {
    const dir = player === 1 ? 1 : -1;
    const isFrozen = f.freezeTimer > 0;
    const baseColor = player === 1 ? '#3b82f6' : '#a855f7';
    const capeColor = player === 1 ? '#1d4ed8' : '#7e22ce';

    ctx.save();
    ctx.translate(x, PVP_GROUND_Y);

    ctx.fillStyle = 'rgba(0,0,0,0.3)';
    ctx.beginPath();
    ctx.ellipse(0, 4, 26, 7, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = f.hitFlash > 0 ? '#ffffff' : isFrozen ? '#7dd3fc' : baseColor;
    this.roundRect(ctx, -20, -54, 40, 50, 10);
    ctx.fill();

    ctx.fillStyle = capeColor;
    ctx.fillRect(dir === 1 ? -24 : 14, -44, 10, 32);

    ctx.fillStyle = '#fde68a';
    ctx.beginPath();
    ctx.arc(0, -68, 17, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = capeColor;
    if (player === 2) {
      ctx.beginPath();
      ctx.moveTo(-18, -76);
      ctx.lineTo(0, -104);
      ctx.lineTo(18, -76);
      ctx.closePath();
      ctx.fill();
    } else {
      ctx.fillRect(-16, -80, 32, 8);
    }

    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(dir * 7, -69, 2.8, 0, Math.PI * 2);
    ctx.fill();

    // HP bar above hero
    const barW = 80;
    const ratio = Math.max(0, f.hp / f.maxHp);
    ctx.fillStyle = 'rgba(15,23,42,0.85)';
    this.roundRect(ctx, -barW / 2, -118, barW, 11, 5);
    ctx.fill();
    ctx.fillStyle = player === 1 ? '#60a5fa' : '#e879f9';
    this.roundRect(ctx, -barW / 2 + 1, -117, Math.max(0, (barW - 2) * ratio), 9, 4);
    ctx.fill();

    ctx.font = '700 12px system-ui, sans-serif';
    ctx.fillStyle = '#f8fafc';
    ctx.textAlign = 'center';
    ctx.fillText(`${f.hp}/${f.maxHp}`, 0, -124);

    if (f.shieldTimer > 0) {
      ctx.strokeStyle = '#38bdf8';
      ctx.fillStyle = 'rgba(56,189,248,0.22)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      const startA = player === 1 ? -Math.PI * 0.55 : Math.PI * 0.45;
      const endA = player === 1 ? Math.PI * 0.55 : Math.PI * 1.55;
      ctx.arc(dir * 10, -42, 46, startA, endA);
      ctx.stroke();
      ctx.fill();
    }

    ctx.restore();
  }

  private drawCubes(ctx: CanvasRenderingContext2D, sim: PvPSimulation): void {
    const styles: Record<string, { bg: string; border: string; badge: string; text: string }> = {
      attack: { bg: '#f8fafc', border: '#f59e0b', badge: '', text: '#0f172a' },
      shield: { bg: '#0284c7', border: '#7dd3fc', badge: '🛡️', text: '#ffffff' },
      ice: { bg: '#0ea5e9', border: '#e0f2fe', badge: '❄️', text: '#ffffff' },
      bomb: { bg: '#dc2626', border: '#fca5a5', badge: '💣', text: '#ffffff' },
      heart: { bg: '#e11d48', border: '#fda4af', badge: '❤️', text: '#ffffff' }
    };

    for (const c of sim.cubes) {
      const st = styles[c.kind] ?? styles.attack;
      const half = c.size / 2 + Math.sin(c.pulse) * 1.4;
      ctx.save();
      ctx.translate(c.x, c.y);

      ctx.fillStyle = st.bg;
      ctx.strokeStyle = st.border;
      ctx.lineWidth = 3;
      this.roundRect(ctx, -half, -half, half * 2, half * 2, 11);
      ctx.fill();
      ctx.stroke();

      if (st.badge) {
        ctx.font = '12px system-ui, sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(st.badge, 0, -half + 13);
      }

      ctx.font = '800 26px system-ui, sans-serif';
      ctx.fillStyle = st.text;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(c.letter, 0, st.badge ? 6 : 2);
      ctx.restore();
    }
  }

  private drawProjectiles(ctx: CanvasRenderingContext2D, sim: PvPSimulation): void {
    for (const pr of sim.projectiles) {
      ctx.save();
      ctx.translate(pr.x, pr.y);
      ctx.fillStyle = pr.isBomb ? '#ef4444' : pr.isCrit ? '#f97316' : pr.owner === 1 ? '#60a5fa' : '#e879f9';
      ctx.strokeStyle = pr.isCrit ? '#fde047' : '#ffffff';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(0, 0, pr.isBomb ? 16 : pr.isCrit ? 14 : 11, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  private drawEffects(ctx: CanvasRenderingContext2D, sim: PvPSimulation): void {
    for (const pt of sim.particles) {
      ctx.globalAlpha = Math.max(0, pt.life / pt.maxLife);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.radius, 0, Math.PI * 2);
      ctx.fill();
    }
    for (const ft of sim.floatingTexts) {
      ctx.globalAlpha = Math.max(0, ft.life / ft.maxLife);
      ctx.font = '800 18px system-ui, sans-serif';
      ctx.fillStyle = ft.color;
      ctx.textAlign = 'center';
      ctx.fillText(ft.text, ft.x, ft.y);
    }
    ctx.globalAlpha = 1;
  }

  private roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number): void {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
}
