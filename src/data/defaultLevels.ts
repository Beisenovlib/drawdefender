import type { LevelConfig, SpellDefinition } from '../types';

export const BASIC_SPELLS: SpellDefinition[] = [
  {
    id: 'earth',
    phrase: 'Stone wall',
    labelRu: 'Стена земли (против камня)',
    icon: '🪨',
    effect: 'shield_earth',
    counters: ['stone'],
    power: 1
  },
  {
    id: 'water',
    phrase: 'Water wall',
    labelRu: 'Водный щит (против огня)',
    icon: '🌊',
    effect: 'shield_water',
    counters: ['fire'],
    power: 1
  },
  {
    id: 'wind',
    phrase: 'Wind shield',
    labelRu: 'Вихрь воздуха (отражает!)',
    icon: '💨',
    effect: 'shield_wind',
    counters: ['poison', 'stone'],
    power: 1
  }
];

export const ADVANCED_SPELLS: SpellDefinition[] = [
  ...BASIC_SPELLS,
  {
    id: 'magic_shield',
    phrase: 'Magic shield protect me',
    labelRu: 'Магический купол',
    icon: '🛡️',
    effect: 'shield_magic',
    counters: ['magic', 'fire', 'stone', 'poison'],
    power: 1
  },
  {
    id: 'ult_hero',
    phrase: 'The brave hero throws a bright star',
    labelRu: 'Ульта: Звёздный удар',
    icon: '🌟',
    effect: 'ult_damage',
    power: 1.5
  }
];

export const DEFAULT_LEVELS: LevelConfig[] = [
  {
    id: 'level_01_one_stroke',
    title: 'Поляна Слизня',
    subtitle: 'Простые буквы (C, O, S, L, V)',
    recommendedAge: '5+',
    weaponType: 'stone',
    enemy: {
      name: 'Лесной Слизень',
      color: '#4ade80',
      hp: 180,
      walkSpeed: 6,
      knockbackResistance: 0.05,
      projectileEnabled: true,
      projectileSpeed: 36,
      projectileIntervalSec: 11.0,
      allowedElements: ['stone']
    },
    letters: {
      allowedLetters: ['C', 'O', 'S', 'L', 'V'],
      fallSpeed: 15,
      spawnIntervalSec: 4.0,
      maxOnScreen: 3,
      specialCubes: ['gold', 'heart']
    },
    handwriting: {
      recognitionThreshold: 0.54,
      multiStrokeDelayMs: 480,
      showStencilHint: true
    },
    voice: {
      enabled: true,
      speechMatchThreshold: 0.55,
      focusSlowdownFactor: 0.2,
      spells: [BASIC_SPELLS[0], BASIC_SPELLS[1]]
    }
  },
  {
    id: 'level_02_vowels_and_t',
    title: 'Холм Гоблина',
    subtitle: 'Гласные и штрихи (A, E, I, O, U, T)',
    recommendedAge: '6+',
    weaponType: 'stone',
    enemy: {
      name: 'Гоблин-пращник',
      color: '#fb923c',
      hp: 240,
      walkSpeed: 7.5,
      knockbackResistance: 0.12,
      projectileEnabled: true,
      projectileSpeed: 44,
      projectileIntervalSec: 9.5,
      allowedElements: ['stone', 'fire']
    },
    letters: {
      allowedLetters: ['A', 'E', 'I', 'O', 'U', 'T'],
      fallSpeed: 18,
      spawnIntervalSec: 3.6,
      maxOnScreen: 3,
      specialCubes: ['ice', 'gold', 'heart']
    },
    handwriting: {
      recognitionThreshold: 0.56,
      multiStrokeDelayMs: 520,
      showStencilHint: true
    },
    voice: {
      enabled: true,
      speechMatchThreshold: 0.58,
      focusSlowdownFactor: 0.2,
      spells: [BASIC_SPELLS[0], BASIC_SPELLS[1], BASIC_SPELLS[2]]
    }
  },
  {
    id: 'level_03_archer_forest',
    title: 'Тропа Следопыта',
    subtitle: 'Согласные (B, D, G, J, P, Q, Y)',
    recommendedAge: '6–7+',
    weaponType: 'arrow',
    enemy: {
      name: 'Тролль-разведчик',
      color: '#a3e635',
      hp: 300,
      walkSpeed: 8.5,
      knockbackResistance: 0.2,
      projectileEnabled: true,
      projectileSpeed: 48,
      projectileIntervalSec: 8.5,
      allowedElements: ['stone', 'poison', 'fire']
    },
    letters: {
      allowedLetters: ['B', 'D', 'G', 'J', 'P', 'Q', 'Y'],
      fallSpeed: 20,
      spawnIntervalSec: 3.4,
      maxOnScreen: 4,
      specialCubes: ['ice', 'bomb', 'gold', 'heart']
    },
    handwriting: {
      recognitionThreshold: 0.56,
      multiStrokeDelayMs: 520,
      showStencilHint: false
    },
    voice: {
      enabled: true,
      speechMatchThreshold: 0.6,
      focusSlowdownFactor: 0.2,
      spells: BASIC_SPELLS
    }
  },
  {
    id: 'level_04_golem',
    title: 'Мост Голема',
    subtitle: 'Сложные формы (F, H, K, M, N, R, W, X, Z)',
    recommendedAge: '7+',
    weaponType: 'arrow',
    enemy: {
      name: 'Каменный Голем',
      color: '#94a3b8',
      hp: 360,
      walkSpeed: 7,
      knockbackResistance: 0.3,
      projectileEnabled: true,
      projectileSpeed: 52,
      projectileIntervalSec: 7.8,
      allowedElements: ['stone', 'fire', 'poison']
    },
    letters: {
      allowedLetters: ['F', 'H', 'K', 'M', 'N', 'R', 'W', 'X', 'Z'],
      fallSpeed: 22,
      spawnIntervalSec: 3.2,
      maxOnScreen: 4,
      specialCubes: ['ice', 'bomb', 'gold', 'heart']
    },
    handwriting: {
      recognitionThreshold: 0.58,
      multiStrokeDelayMs: 500,
      showStencilHint: false
    },
    voice: {
      enabled: true,
      speechMatchThreshold: 0.6,
      focusSlowdownFactor: 0.18,
      spells: ADVANCED_SPELLS
    }
  },
  {
    id: 'level_05_mage_citadel',
    title: 'Цитадель Мага',
    subtitle: 'Весь алфавит (A–Z) + Фразы-ульты',
    recommendedAge: '8+',
    weaponType: 'magic',
    enemy: {
      name: 'Тёмный Чародей',
      color: '#a855f7',
      hp: 440,
      walkSpeed: 8,
      knockbackResistance: 0.25,
      projectileEnabled: true,
      projectileSpeed: 56,
      projectileIntervalSec: 7.0,
      allowedElements: ['fire', 'magic', 'poison', 'stone']
    },
    letters: {
      allowedLetters: 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split(''),
      fallSpeed: 24,
      spawnIntervalSec: 3.0,
      maxOnScreen: 4,
      specialCubes: ['ice', 'bomb', 'gold', 'heart']
    },
    handwriting: {
      recognitionThreshold: 0.58,
      multiStrokeDelayMs: 500,
      showStencilHint: false
    },
    voice: {
      enabled: true,
      speechMatchThreshold: 0.62,
      focusSlowdownFactor: 0.15,
      spells: ADVANCED_SPELLS
    }
  }
];
