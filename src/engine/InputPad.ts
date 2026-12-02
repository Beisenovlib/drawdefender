import { getStencilForLetter } from '../recognition/StrokeTemplates';
import type { Point } from '../types';

export interface InputPadCallbacks {
  onStrokeCommitted: (points: Point[]) => void;
}

export class InputPad {
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private callbacks: InputPadCallbacks;

  private points: Point[] = [];
  private activePointerId: number | null = null;
  private currentStrokeId = -1;
  private isDrawing = false;

  private multiStrokeDelayMs = 420;
  private waitRemainingMs = 0;
  private stencilLetter: string | undefined;

  constructor(canvas: HTMLCanvasElement, callbacks: InputPadCallbacks) {
    this.canvas = canvas;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('2D context unavailable');
    this.ctx = ctx;
    this.callbacks = callbacks;
    this.bindEvents();
  }

  public setConfig(multiStrokeDelayMs: number, stencilLetter?: string): void {
    this.multiStrokeDelayMs = multiStrokeDelayMs;
    this.stencilLetter = stencilLetter;
  }

  public isBusy(): boolean {
    return this.isDrawing || (this.points.length > 0 && this.waitRemainingMs > 0);
  }

  public clear(): void {
    this.points = [];
    this.currentStrokeId = -1;
    this.activePointerId = null;
    this.isDrawing = false;
    this.waitRemainingMs = 0;
  }

  public update(dt: number): void {
    if (!this.isDrawing && this.points.length > 0 && this.waitRemainingMs > 0) {
      this.waitRemainingMs -= dt * 1000;
      if (this.waitRemainingMs <= 0) {
        const committed = [...this.points];
        this.clear();
        this.callbacks.onStrokeCommitted(committed);
      }
    }
    this.render();
  }

  private bindEvents(): void {
    this.canvas.addEventListener('pointerdown', (e) => {
      if (this.activePointerId !== null) return;
      e.preventDefault();
      this.canvas.setPointerCapture(e.pointerId);
      this.activePointerId = e.pointerId;
      this.isDrawing = true;
      this.waitRemainingMs = 0;
      this.currentStrokeId += 1;
      this.addPoint(e);
    });

    this.canvas.addEventListener('pointermove', (e) => {
      if (!this.isDrawing || e.pointerId !== this.activePointerId) return;
      e.preventDefault();
      this.addPoint(e);
    });

    const finishStroke = (e: PointerEvent) => {
      if (!this.isDrawing || e.pointerId !== this.activePointerId) return;
      e.preventDefault();
      this.isDrawing = false;
      this.activePointerId = null;
      this.waitRemainingMs = this.multiStrokeDelayMs;
    };

    this.canvas.addEventListener('pointerup', finishStroke);
    this.canvas.addEventListener('pointercancel', finishStroke);
  }

  private addPoint(e: PointerEvent): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const x = (e.clientX - rect.left) * dpr;
    const y = (e.clientY - rect.top) * dpr;
    this.points.push({ x, y, strokeId: this.currentStrokeId });
  }

  private resize(): void {
    const rect = this.canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = Math.max(1, Math.floor(rect.width * dpr));
    const h = Math.max(1, Math.floor(rect.height * dpr));
    if (this.canvas.width !== w || this.canvas.height !== h) {
      this.canvas.width = w;
      this.canvas.height = h;
    }
  }

  private render(): void {
    this.resize();
    const ctx = this.ctx;
    const w = this.canvas.width;
    const h = this.canvas.height;

    ctx.clearRect(0, 0, w, h);

    // Notebook guidelines
    ctx.strokeStyle = 'rgba(148, 163, 184, 0.22)';
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 8]);
    for (const ratio of [0.22, 0.5, 0.78]) {
      ctx.beginPath();
      ctx.moveTo(24, h * ratio);
      ctx.lineTo(w - 24, h * ratio);
      ctx.stroke();
    }
    ctx.setLineDash([]);

    // Faint stencil hint
    if (this.stencilLetter) {
      const tpl = getStencilForLetter(this.stencilLetter);
      if (tpl) {
        const boxSize = Math.min(w * 0.55, h * 0.65);
        const ox = (w - boxSize) / 2;
        const oy = (h - boxSize) / 2;

        ctx.save();
        ctx.strokeStyle = 'rgba(56, 189, 248, 0.26)';
        ctx.lineWidth = Math.max(6, boxSize * 0.045);
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.setLineDash([10, 10]);

        for (const stroke of tpl.strokes) {
          ctx.beginPath();
          stroke.forEach(([nx, ny], idx) => {
            const px = ox + nx * boxSize;
            const py = oy + ny * boxSize;
            if (idx === 0) ctx.moveTo(px, py);
            else ctx.lineTo(px, py);
          });
          ctx.stroke();
        }
        ctx.setLineDash([]);

        // Starting dot on first stroke
        const first = tpl.strokes[0]?.[0];
        if (first) {
          ctx.fillStyle = 'rgba(56, 189, 248, 0.55)';
          ctx.beginPath();
          ctx.arc(ox + first[0] * boxSize, oy + first[1] * boxSize, 8, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.restore();
      }
    }

    // Active user strokes
    if (this.points.length > 0) {
      ctx.save();
      ctx.strokeStyle = '#fbbf24';
      ctx.lineWidth = 10;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      let lastStroke = -1;
      for (const pt of this.points) {
        if (pt.strokeId !== lastStroke) {
          if (lastStroke !== -1) ctx.stroke();
          ctx.beginPath();
          ctx.moveTo(pt.x, pt.y);
          lastStroke = pt.strokeId;
        } else {
          ctx.lineTo(pt.x, pt.y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }

    // Multi-stroke wait countdown indicator
    if (!this.isDrawing && this.points.length > 0 && this.waitRemainingMs > 0) {
      const progress = Math.max(0, this.waitRemainingMs / this.multiStrokeDelayMs);
      ctx.save();
      ctx.strokeStyle = '#38bdf8';
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.arc(w - 36, 36, 16, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * progress);
      ctx.stroke();
      ctx.restore();
    }
  }
}
