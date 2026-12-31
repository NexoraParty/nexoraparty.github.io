import { GAMES_PART_1 } from './gamesPart1.js';
import { GAMES_PART_2 } from './gamesPart2.js';
import type { GameCategory, GameDefinition } from '../types.js';

export const GAME_CATALOG: GameDefinition[] = [...GAMES_PART_1, ...GAMES_PART_2];

export const GAME_MAP: Record<string, GameDefinition> = Object.fromEntries(
  GAME_CATALOG.map((g) => [g.id, g])
);

export function getGameById(id: string): GameDefinition | undefined {
  return GAME_MAP[id];
}

export function filterGames(params: {
  search?: string;
  category?: GameCategory | 'all';
  players?: number | 'all';
  sort?: 'popularity' | 'alpha' | 'number';
  favoritesOnly?: boolean;
  favoriteIds?: string[];
}): GameDefinition[] {
  const q = (params.search || '').trim().toLowerCase();
  const favSet = new Set(params.favoriteIds || []);

  const filtered = GAME_CATALOG.filter((game) => {
    if (params.category && params.category !== 'all' && game.category !== params.category) {
      return false;
    }
    if (params.players && params.players !== 'all') {
      if (params.players < game.minPlayers || params.players > game.maxPlayers) {
        return false;
      }
    }
    if (params.favoritesOnly && !favSet.has(game.id)) {
      return false;
    }
    if (q) {
      const hay = [
        game.title,
        game.shortDescription.es,
        game.shortDescription.en,
        game.category,
        ...game.modes,
      ]
        .join(' ')
        .toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  if (params.sort === 'alpha') {
    return [...filtered].sort((a, b) => a.title.localeCompare(b.title));
  }
  if (params.sort === 'number') {
    return [...filtered].sort((a, b) => a.number - b.number);
  }
  return [...filtered].sort((a, b) => b.popularity - a.popularity);
}
