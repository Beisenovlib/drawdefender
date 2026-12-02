import type { Point, RecognitionResult } from '../types';
import { LETTER_TEMPLATES, type LetterTemplate } from './StrokeTemplates';

const SAMPLE_COUNT = 32;

interface CloudPoint {
  x: number;
  y: number;
}

interface PreparedTemplate {
  letter: string;
  points: CloudPoint[];
  aspectRatio: number; // width / height
}

function dist(a: CloudPoint, b: CloudPoint): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

function pathLength(points: Point[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i++) {
    if (points[i].strokeId === points[i - 1].strokeId) {
      len += Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    }
  }
  return len;
}

/**
 * Resample multi-stroke point sequence to N evenly spaced cloud points.
 */
function resample(points: Point[], n: number): CloudPoint[] {
  if (points.length === 0) return [];
  const totalLen = pathLength(points);
  if (totalLen < 1e-4) {
    return Array.from({ length: n }, () => ({ x: points[0].x, y: points[0].y }));
  }

  const interval = totalLen / (n - 1);
  let D = 0;
  const newPoints: CloudPoint[] = [{ x: points[0].x, y: points[0].y }];

  // Clone so we can insert interpolated points cleanly per stroke
  const src = points.map((p) => ({ ...p }));
  for (let i = 1; i < src.length; i++) {
    if (src[i].strokeId !== src[i - 1].strokeId) {
      D = 0;
      continue;
    }
    const d = Math.hypot(src[i].x - src[i - 1].x, src[i].y - src[i - 1].y);
    if (D + d >= interval && d > 1e-6) {
      const t = (interval - D) / d;
      const qx = src[i - 1].x + t * (src[i].x - src[i - 1].x);
      const qy = src[i - 1].y + t * (src[i].y - src[i - 1].y);
      newPoints.push({ x: qx, y: qy });
      src.splice(i, 0, { x: qx, y: qy, strokeId: src[i].strokeId });
      D = 0;
    } else {
      D += d;
    }
  }

  while (newPoints.length < n) {
    const last = src[src.length - 1];
    newPoints.push({ x: last.x, y: last.y });
  }
  return newPoints.slice(0, n);
}

function normalizeCloud(points: CloudPoint[]): { points: CloudPoint[]; aspectRatio: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;

  for (const p of points) {
    if (p.x < minX) minX = p.x;
    if (p.x > maxX) maxX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.y > maxY) maxY = p.y;
  }

  const w = Math.max(maxX - minX, 1e-3);
  const h = Math.max(maxY - minY, 1e-3);
  // Preserve aspect ratio moderately so narrow 'I' doesn't stretch to 'O',
  // while tolerating slightly wide or tall handwriting.
  const scale = Math.max(w, h);
  const cx = (minX + maxX) / 2;
  const cy = (minY + maxY) / 2;

  const normalized = points.map((p) => ({
    x: (p.x - cx) / scale,
    y: (p.y - cy) / scale
  }));

  return { points: normalized, aspectRatio: w / h };
}

function cloudDistance(pts1: CloudPoint[], pts2: CloudPoint[], startIndex: number): number {
  const n = pts1.length;
  const matched = new Uint8Array(n);
  let sum = 0;
  let i = startIndex;

  do {
    let minD = Infinity;
    let bestJ = -1;
    for (let j = 0; j < n; j++) {
      if (!matched[j]) {
        const d = dist(pts1[i], pts2[j]);
        if (d < minD) {
          minD = d;
          bestJ = j;
        }
      }
    }
    if (bestJ !== -1) {
      matched[bestJ] = 1;
      const weight = 1 - ((i - startIndex + n) % n) / n;
      sum += weight * minD;
    }
    i = (i + 1) % n;
  } while (i !== startIndex);

  return sum;
}

function greedyCloudMatch(pts1: CloudPoint[], pts2: CloudPoint[]): number {
  const n = pts1.length;
  const step = Math.max(1, Math.floor(Math.pow(n, 0.5)));
  let minD = Infinity;
  for (let i = 0; i < n; i += step) {
    const d1 = cloudDistance(pts1, pts2, i);
    const d2 = cloudDistance(pts2, pts1, i);
    minD = Math.min(minD, d1, d2);
  }
  return minD;
}

function templateToPoints(template: LetterTemplate): Point[] {
  const pts: Point[] = [];
  template.strokes.forEach((stroke, strokeId) => {
    for (const [x, y] of stroke) {
      pts.push({ x, y, strokeId });
    }
  });
  return pts;
}

export class HandwritingRecognizer {
  private readonly templates: PreparedTemplate[];

  constructor() {
    this.templates = LETTER_TEMPLATES.map((tpl) => {
      const resampled = resample(templateToPoints(tpl), SAMPLE_COUNT);
      const { points, aspectRatio } = normalizeCloud(resampled);
      return { letter: tpl.letter, points, aspectRatio };
    });
  }

  recognize(
    rawPoints: Point[],
    allowedLetters?: string[],
    threshold = 0.55
  ): RecognitionResult {
    if (rawPoints.length < 3) {
      return { letter: '', score: 0, matched: false };
    }

    // Ignore tiny accidental taps
    if (pathLength(rawPoints) < 20) {
      return { letter: '', score: 0, matched: false };
    }

    const resampled = resample(rawPoints, SAMPLE_COUNT);
    const { points, aspectRatio } = normalizeCloud(resampled);

    const allowedSet = allowedLetters?.length
      ? new Set(allowedLetters.map((l) => l.toUpperCase()))
      : null;

    const candidates = allowedSet
      ? this.templates.filter((t) => allowedSet.has(t.letter))
      : this.templates;

    let bestLetter = '';
    let bestDist = Infinity;

    for (const tpl of candidates) {
      let d = greedyCloudMatch(points, tpl.points);
      // Small penalty if aspect ratio is wildly different (helps I vs O)
      const ratioDiff = Math.abs(Math.log(Math.max(aspectRatio, 0.15) / Math.max(tpl.aspectRatio, 0.15)));
      d += ratioDiff * 0.35;

      if (d < bestDist) {
        bestDist = d;
        bestLetter = tpl.letter;
      }
    }

    // Convert cloud distance (~0.8 very close .. ~6+ far) to 0..1 score
    const score = Math.max(0, Math.min(1, 1 - (bestDist - 0.8) / 5.2));
    return {
      letter: bestLetter,
      score,
      matched: score >= threshold && bestLetter !== ''
    };
  }
}
