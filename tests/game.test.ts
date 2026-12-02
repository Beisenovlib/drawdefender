import { describe, expect, it } from 'vitest';
import { GameSimulation } from '../src/combat/GameState';
import { PvPSimulation } from '../src/combat/PvPSimulation';
import { ADVANCED_SPELLS, DEFAULT_LEVELS } from '../src/data/defaultLevels';
import { HandwritingRecognizer } from '../src/recognition/HandwritingRecognizer';
import {
  getMatchedWordIndices,
  matchSpokenLetter,
  matchSpokenSpell
} from '../src/recognition/SpeechRecognizer';
import { getStencilForLetter } from '../src/recognition/StrokeTemplates';
import { ProfileStore } from '../src/storage/ProfileStore';
import type { Point } from '../src/types';

function buildScaledPoints(letter: string, scale = 200, offset = 40): Point[] {
  const tpl = getStencilForLetter(letter);
  if (!tpl) throw new Error(`Missing template for ${letter}`);
  const pts: Point[] = [];
  tpl.strokes.forEach((stroke, strokeId) => {
    for (let i = 0; i < stroke.length - 1; i++) {
      const [x1, y1] = stroke[i];
      const [x2, y2] = stroke[i + 1];
      const steps = 6;
      for (let s = 0; s <= steps; s++) {
        const t = s / steps;
        pts.push({
          x: offset + (x1 + (x2 - x1) * t) * scale,
          y: offset + (y1 + (y2 - y1) * t) * scale,
          strokeId
        });
      }
    }
  });
  return pts;
}

describe('HandwritingRecognizer', () => {
  const recognizer = new HandwritingRecognizer();

  it('recognizes single-stroke and multi-stroke letters accurately', () => {
    const letters = ['C', 'O', 'S', 'L', 'V', 'A', 'E', 'T', 'H', 'X'];
    for (const ch of letters) {
      const pts = buildScaledPoints(ch);
      const res = recognizer.recognize(pts, letters, 0.55);
      expect(res.matched).toBe(true);
      expect(res.letter).toBe(ch);
      expect(res.score).toBeGreaterThan(0.7);
    }
  });

  it('ignores tiny accidental taps', () => {
    const res = recognizer.recognize([
      { x: 10, y: 10, strokeId: 0 },
      { x: 12, y: 12, strokeId: 0 },
      { x: 13, y: 13, strokeId: 0 }
    ]);
    expect(res.matched).toBe(false);
  });
});

describe('GameSimulation', () => {
  it('throws projectile, damages enemy, and applies knockback on matching letter', () => {
    const sim = new GameSimulation(DEFAULT_LEVELS[0]);
    const target = sim.cubes[0].letter;
    const startEnemyX = sim.enemy.x;
    const startEnemyHp = sim.enemy.hp;

    const accepted = sim.submitLetter(target, 0.9);
    expect(accepted).toBe(true);
    expect(sim.projectiles.length).toBe(1);
    expect(sim.projectiles[0].isCrit).toBe(true);

    for (let i = 0; i < 60; i++) {
      sim.update(0.03);
    }

    expect(sim.enemy.hp).toBeLessThan(startEnemyHp);
    expect(sim.enemy.x).toBeGreaterThan(startEnemyX - 30);
  });

  it('blocks incoming enemy projectile when shield cube is triggered', () => {
    const sim = new GameSimulation(DEFAULT_LEVELS[0]);
    sim.cubes = [
      { id: 99, letter: 'O', x: 350, y: 120, size: 52, kind: 'shield', pulse: 0 }
    ];
    sim.projectiles.push({
      id: 100,
      owner: 'enemy',
      x: sim.hero.x + 80,
      y: sim.hero.y - 42,
      vx: -60,
      damage: 1,
      knockback: 0,
      isCrit: false,
      element: 'stone',
      weaponType: 'stone'
    });

    const startHp = sim.hero.hp;
    const shielded = sim.submitLetter('O', 0.75);
    expect(shielded).toBe(true);
    expect(sim.hero.shieldTimer).toBeGreaterThan(0);

    for (let i = 0; i < 40; i++) {
      sim.update(0.03);
    }

    expect(sim.hero.hp).toBe(startHp);
    expect(sim.projectiles.some((p) => p.owner === 'enemy')).toBe(false);
  });

  it('handles special cubes (ice freezes enemy, gold grants coins)', () => {
    const sim = new GameSimulation(DEFAULT_LEVELS[1]);
    sim.cubes = [
      { id: 1, letter: 'A', x: 300, y: 120, size: 52, kind: 'ice', pulse: 0 },
      { id: 2, letter: 'E', x: 400, y: 120, size: 52, kind: 'gold', pulse: 0 }
    ];

    expect(sim.submitLetter('A', 0.8)).toBe(true);
    expect(sim.enemy.freezeTimer).toBeGreaterThan(2);

    const frozenX = sim.enemy.x;
    sim.update(0.05);
    expect(sim.enemy.x).toBe(frozenX);

    expect(sim.submitLetter('E', 0.8)).toBe(true);
    expect(sim.earnedCoins).toBeGreaterThanOrEqual(15);
  });

  it('awards 3 stars for high HP and high accuracy victory', () => {
    const sim = new GameSimulation(DEFAULT_LEVELS[0]);
    sim.enemy.hp = 10;
    sim.cubes = [
      { id: 1, letter: 'C', x: 300, y: 120, size: 52, kind: 'attack', pulse: 0 }
    ];
    sim.submitLetter('C', 0.9);
    for (let i = 0; i < 60; i++) {
      sim.update(0.03);
    }
    expect(sim.status).toBe('won');
    expect(sim.computeStars()).toBe(3);
  });

  it('tracks consecutive misses for anti-frustration stencil hint', () => {
    const sim = new GameSimulation(DEFAULT_LEVELS[2]);
    expect(sim.shouldShowStencil()).toBe(false);
    sim.registerUnclearAttempt('A', 0.3);
    sim.registerUnclearAttempt('A', 0.3);
    expect(sim.shouldShowStencil()).toBe(true);
  });
});

describe('ProfileStore', () => {
  it('tracks letter misses for spaced repetition and unlocks levels on win', () => {
    const store = new ProfileStore();
    store.recordLetterResult('B', false, 0);
    store.recordLetterResult('B', false, 0);
    store.recordLetterResult('C', true, 0.95);

    const weights = store.getLetterWeights(['B', 'C']);
    expect(weights.B).toBeGreaterThan(weights.C);

    store.recordBattleWin('level_01_one_stroke', 0, 'Лесной Слизень', 3, 250, 40);
    const prof = store.getActiveProfile();
    expect(prof.unlockedLevelIndex).toBe(1);
    expect(prof.coins).toBe(40);
    expect(prof.levelProgress.level_01_one_stroke.stars).toBe(3);
    expect(prof.defeatedEnemies).toContain('Лесной Слизень');
  });
});

describe('Elemental Shields and Speech Recognition', () => {
  it('reflects enemy projectile back at enemy when wind shield is active', () => {
    const sim = new GameSimulation(DEFAULT_LEVELS[2]);
    sim.projectiles.push({
      id: 201,
      owner: 'enemy',
      x: sim.hero.x + 70,
      y: sim.hero.y - 42,
      vx: -50,
      damage: 1,
      knockback: 0,
      isCrit: false,
      element: 'poison',
      weaponType: 'stone'
    });

    const startEnemyHp = sim.enemy.hp;
    expect(sim.castSpell('shield_wind', 1, 'Wind shield')).toBe(true);
    expect(sim.hero.shieldElement).toBe('wind');

    for (let i = 0; i < 80; i++) {
      sim.update(0.03);
    }

    expect(sim.enemy.hp).toBeLessThan(startEnemyHp);
    expect(sim.hero.hp).toBe(sim.hero.maxHp);
  });

  it('matches spoken spells and 5-8 word sentences with fuzzy tolerance', () => {
    const res1 = matchSpokenSpell('ston wall', ADVANCED_SPELLS, 0.55);
    expect(res1).not.toBeNull();
    expect(res1?.spell.effect).toBe('shield_earth');

    const resUlt = matchSpokenSpell(
      'the brave hero trows a brite star',
      ADVANCED_SPELLS,
      0.6
    );
    expect(resUlt).not.toBeNull();
    expect(resUlt?.spell.effect).toBe('ult_damage');

    const indices = getMatchedWordIndices('brave hero star', 'The brave hero throws a bright star');
    expect(indices).toContain(1);
    expect(indices).toContain(2);
    expect(indices).toContain(6);
  });

  it('matches spoken single English letters including homophones like see->C and oh->O', () => {
    expect(matchSpokenLetter('see', ['A', 'C', 'O'])).toBe('C');
    expect(matchSpokenLetter('oh', ['A', 'C', 'O'])).toBe('O');
    expect(matchSpokenLetter('O', ['A', 'C', 'O'])).toBe('O');
    expect(matchSpokenLetter('you', ['U', 'V'])).toBe('U');
    expect(matchSpokenLetter('why', ['X', 'Y'])).toBe('Y');
  });
});

describe('PvPSimulation (Hero vs Hero)', () => {
  it('lets player 1 attack player 2 directly and declares winner at 0 HP', () => {
    const pvp = new PvPSimulation(['A', 'C', 'O']);
    pvp.cubes = [{ id: 1, letter: 'C', x: 350, y: 100, size: 50, kind: 'attack', pulse: 0 }];
    pvp.p2.hp = 25;

    expect(pvp.submitLetter(1, 'C', 0.9)).toBe(true);
    for (let i = 0; i < 80; i++) {
      pvp.update(0.03);
    }

    expect(pvp.status).toBe('won');
    expect(pvp.winner).toBe(1);
    expect(pvp.p2.hp).toBe(0);
  });
});
