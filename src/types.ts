export type ElementType = 'stone' | 'fire' | 'poison' | 'magic';
export type ShieldElement = 'earth' | 'water' | 'wind' | 'magic';
export type HeroWeaponType = 'stone' | 'arrow' | 'magic';
export type SpecialCubeType = 'ice' | 'bomb' | 'gold' | 'heart';

export type SpellEffect =
  | 'shield_earth'
  | 'shield_water'
  | 'shield_wind'
  | 'shield_magic'
  | 'spell_fireball'
  | 'spell_freeze'
  | 'ult_damage';

export interface SpellDefinition {
  id: string;
  phrase: string;
  labelRu: string;
  icon: string;
  effect: SpellEffect;
  counters?: ElementType[];
  power: number;
}

export interface LevelConfig {
  id: string;
  title: string;
  subtitle: string;
  recommendedAge: string;
  weaponType: HeroWeaponType;
  enemy: {
    name: string;
    color: string;
    hp: number;
    walkSpeed: number;
    knockbackResistance: number; // 0..0.9
    projectileEnabled: boolean;
    projectileSpeed: number;
    projectileIntervalSec: number;
    allowedElements: ElementType[];
  };
  letters: {
    allowedLetters: string[];
    fallSpeed: number;
    spawnIntervalSec: number;
    maxOnScreen: number;
    specialCubes: SpecialCubeType[];
  };
  handwriting: {
    recognitionThreshold: number; // 0..1
    multiStrokeDelayMs: number;
    showStencilHint: boolean;
  };
  voice: {
    enabled: boolean;
    speechMatchThreshold: number;
    focusSlowdownFactor: number;
    spells: SpellDefinition[];
  };
}

export interface Point {
  x: number;
  y: number;
  strokeId: number;
}

export interface RecognitionResult {
  letter: string;
  score: number; // 0..1
  matched: boolean;
}

export interface LetterStat {
  hits: number;
  misses: number;
  totalScore: number;
}

export interface LevelProgress {
  stars: number; // 0..3
  bestScore: number;
  wins: number;
}

export interface PlayerProfile {
  id: string;
  name: string;
  avatar: string;
  coins: number;
  unlockedLevelIndex: number;
  levelProgress: Record<string, LevelProgress>;
  letterStats: Record<string, LetterStat>;
  defeatedEnemies: string[];
  silentMode: boolean;
  soundEnabled: boolean;
}

export interface AppStorageData {
  activeProfileId: string;
  unlockAllLevels: boolean;
  dailyLimitMinutes: number; // 0 = no limit
  profiles: PlayerProfile[];
}
