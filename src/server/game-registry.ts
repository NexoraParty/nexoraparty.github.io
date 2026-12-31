import type { GameFactory } from './room-manager.js';
import { CircuitRacingGame, ObstacleRushGame } from './games/racingGames.js';
import { BasketClashGame, MiniTennisGame, PixelSoccerGame, VolleyPartyGame } from './games/sportsGames.js';
import { DodgeMastersGame, LastPlatformGame, MiniArenaGame, SpaceClashGame } from './games/actionGames.js';
import {
  FlagMastersGame,
  GuessTheWordGame,
  MultipleChoiceTriviaGame,
  MusicQuizGame,
  TrueOrFalseGame,
} from './games/triviaGames.js';
import { ColorClashGame, DoodleRaceGame, DrawAndGuessGame, PixelPartyGame } from './games/creativeGames.js';
import { BeatBattleGame, DrumPartyGame, RhythmRushGame } from './games/rhythmGames.js';
import {
  BombSquadGame,
  MemoryBattleGame,
  MysteryRoomGame,
  TeamPuzzleGame,
  TowerBuildersGame,
} from './games/strategyGames.js';

export const createGameSession: GameFactory = (gameId, room, callbacks) => {
  switch (gameId) {
    // Racing
    case 'party-racing':
    case 'kart-chaos':
    case 'neon-drift':
      return new CircuitRacingGame(gameId, room, callbacks);
    case 'obstacle-rush':
      return new ObstacleRushGame(room, callbacks);

    // Sports
    case 'pixel-soccer':
      return new PixelSoccerGame(room, callbacks);
    case 'basket-clash':
      return new BasketClashGame(room, callbacks);
    case 'mini-tennis':
      return new MiniTennisGame(room, callbacks);
    case 'volley-party':
      return new VolleyPartyGame(room, callbacks);

    // Action
    case 'mini-arena':
      return new MiniArenaGame(room, callbacks);
    case 'last-platform':
      return new LastPlatformGame(room, callbacks);
    case 'space-clash':
      return new SpaceClashGame(room, callbacks);
    case 'dodge-masters':
      return new DodgeMastersGame(room, callbacks);

    // Trivia
    case 'quiz-battle':
    case 'movie-challenge':
      return new MultipleChoiceTriviaGame(gameId, room, callbacks);
    case 'true-or-false':
      return new TrueOrFalseGame(room, callbacks);
    case 'guess-the-word':
      return new GuessTheWordGame(room, callbacks);
    case 'flag-masters':
      return new FlagMastersGame(room, callbacks);
    case 'music-quiz':
      return new MusicQuizGame(room, callbacks);

    // Creative
    case 'draw-and-guess':
      return new DrawAndGuessGame(room, callbacks);
    case 'pixel-party':
      return new PixelPartyGame(room, callbacks);
    case 'doodle-race':
      return new DoodleRaceGame(room, callbacks);
    case 'color-clash':
      return new ColorClashGame(room, callbacks);

    // Rhythm
    case 'beat-battle':
      return new BeatBattleGame(room, callbacks);
    case 'rhythm-rush':
      return new RhythmRushGame(room, callbacks);
    case 'drum-party':
      return new DrumPartyGame(room, callbacks);

    // Strategy & Co-op
    case 'tower-builders':
      return new TowerBuildersGame(room, callbacks);
    case 'mystery-room':
      return new MysteryRoomGame(room, callbacks);
    case 'memory-battle':
      return new MemoryBattleGame(room, callbacks);
    case 'bomb-squad':
      return new BombSquadGame(room, callbacks);
    case 'team-puzzle':
      return new TeamPuzzleGame(room, callbacks);

    default:
      return new MultipleChoiceTriviaGame('quiz-battle', room, callbacks);
  }
};
