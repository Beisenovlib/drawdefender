import type { AppStorageData, PlayerProfile } from '../types';

const STORAGE_KEY = 'draw_defender_save_v1';

export const AVATAR_OPTIONS = ['🧙‍♂️', '🦊', '🦁', '🐼', '🚀', '🐉'];

function createDefaultProfile(name = 'Герой', avatar = '🧙‍♂️'): PlayerProfile {
  return {
    id: `prof_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
    name,
    avatar,
    coins: 0,
    unlockedLevelIndex: 0,
    levelProgress: {},
    letterStats: {},
    defeatedEnemies: [],
    silentMode: false,
    soundEnabled: true
  };
}

function createInitialData(): AppStorageData {
  const first = createDefaultProfile('Игрок 1', '🧙‍♂️');
  return {
    activeProfileId: first.id,
    unlockAllLevels: false,
    dailyLimitMinutes: 0,
    profiles: [first]
  };
}

export class ProfileStore {
  private data: AppStorageData;

  constructor() {
    this.data = this.load();
  }

  private load(): AppStorageData {
    if (typeof localStorage === 'undefined') {
      return createInitialData();
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return createInitialData();
      const parsed = JSON.parse(raw) as AppStorageData;
      if (!parsed.profiles || parsed.profiles.length === 0) {
        return createInitialData();
      }
      return parsed;
    } catch {
      return createInitialData();
    }
  }

  private save(): void {
    if (typeof localStorage === 'undefined') return;
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
    } catch {
      // Ignore storage quota errors
    }
  }

  public getData(): AppStorageData {
    return this.data;
  }

  public getActiveProfile(): PlayerProfile {
    const found = this.data.profiles.find((p) => p.id === this.data.activeProfileId);
    return found ?? this.data.profiles[0];
  }

  public setActiveProfile(profileId: string): void {
    if (this.data.profiles.some((p) => p.id === profileId)) {
      this.data.activeProfileId = profileId;
      this.save();
    }
  }

  public addProfile(name: string, avatar: string): PlayerProfile {
    const cleanName = name.trim().slice(0, 18) || `Герой ${this.data.profiles.length + 1}`;
    const prof = createDefaultProfile(cleanName, avatar);
    this.data.profiles.push(prof);
    this.data.activeProfileId = prof.id;
    this.save();
    return prof;
  }

  public setUnlockAllLevels(value: boolean): void {
    this.data.unlockAllLevels = value;
    this.save();
  }

  public setDailyLimitMinutes(minutes: number): void {
    this.data.dailyLimitMinutes = Math.max(0, minutes);
    this.save();
  }

  public toggleSilentMode(): boolean {
    const prof = this.getActiveProfile();
    prof.silentMode = !prof.silentMode;
    this.save();
    return prof.silentMode;
  }

  public toggleSound(): boolean {
    const prof = this.getActiveProfile();
    prof.soundEnabled = !prof.soundEnabled;
    this.save();
    return prof.soundEnabled;
  }

  public recordLetterResult(letter: string, hit: boolean, score = 0): void {
    const upper = letter.toUpperCase();
    const prof = this.getActiveProfile();
    const stat = prof.letterStats[upper] ?? { hits: 0, misses: 0, totalScore: 0 };
    if (hit) {
      stat.hits += 1;
      stat.totalScore += score;
    } else {
      stat.misses += 1;
    }
    prof.letterStats[upper] = stat;
    this.save();
  }

  /**
   * Returns weights > 1 for letters with higher miss rates (Spaced Repetition).
   */
  public getLetterWeights(allowedLetters: string[]): Record<string, number> {
    const prof = this.getActiveProfile();
    const weights: Record<string, number> = {};
    for (const ch of allowedLetters) {
      const stat = prof.letterStats[ch.toUpperCase()];
      if (!stat) {
        weights[ch] = 1.2; // Slight boost for unseen letters
      } else {
        const missBoost = Math.min(2.5, 1 + stat.misses * 0.45 - stat.hits * 0.05);
        weights[ch] = Math.max(0.7, missBoost);
      }
    }
    return weights;
  }

  public recordBattleWin(
    levelId: string,
    levelIndex: number,
    enemyName: string,
    stars: number,
    score: number,
    earnedCoins: number
  ): void {
    const prof = this.getActiveProfile();
    const prev = prof.levelProgress[levelId] ?? { stars: 0, bestScore: 0, wins: 0 };
    prof.levelProgress[levelId] = {
      stars: Math.max(prev.stars, stars),
      bestScore: Math.max(prev.bestScore, score),
      wins: prev.wins + 1
    };
    prof.coins += earnedCoins;
    if (levelIndex + 1 > prof.unlockedLevelIndex) {
      prof.unlockedLevelIndex = levelIndex + 1;
    }
    if (!prof.defeatedEnemies.includes(enemyName)) {
      prof.defeatedEnemies.push(enemyName);
    }
    this.save();
  }

  public resetActiveProfileProgress(): void {
    const prof = this.getActiveProfile();
    prof.coins = 0;
    prof.unlockedLevelIndex = 0;
    prof.levelProgress = {};
    prof.letterStats = {};
    prof.defeatedEnemies = [];
    this.save();
  }

  public getTotalStars(prof = this.getActiveProfile()): number {
    return Object.values(prof.levelProgress).reduce((acc, lp) => acc + lp.stars, 0);
  }
}
