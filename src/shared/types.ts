export type Language = 'es' | 'en';

export type GameCategory =
  | 'racing'
  | 'sports'
  | 'action'
  | 'trivia'
  | 'creative'
  | 'rhythm'
  | 'strategy';

export type GameMode =
  | 'ffa'
  | '1v1'
  | 'teams'
  | 'coop'
  | 'rounds'
  | 'timed'
  | 'score'
  | 'elimination'
  | 'reflex'
  | 'knowledge';

export type ControllerLayoutType =
  | 'racing'
  | 'racket_motion'
  | 'joystick_buttons'
  | 'sports_pad'
  | 'trivia_options'
  | 'true_false'
  | 'word_guess'
  | 'drawing_board'
  | 'color_palette'
  | 'rhythm_lanes'
  | 'drum_kit'
  | 'precision_tap'
  | 'memory_grid'
  | 'bomb_defusal'
  | 'puzzle_coop'
  | 'mystery_console';

export type CharacterAnimState = 'idle' | 'walk' | 'run' | 'jump' | 'attack' | 'hit' | 'win' | 'lose';

export interface SensorCapability {
  accelerometer?: boolean;
  gyroscope?: boolean;
  orientation?: boolean;
  vibration?: boolean;
  microphone?: boolean;
  audio?: boolean;
  touchOnlyFallback: boolean;
}

export interface LocalizedText {
  es: string;
  en: string;
}

export interface GameCoverTheme {
  primary: string;
  secondary: string;
  accent: string;
  pattern: 'grid' | 'tracks' | 'arena' | 'waves' | 'pixels' | 'pulse' | 'circuit';
  iconKey: string;
}

export interface GameDefinition {
  id: string;
  number: number;
  title: string;
  category: GameCategory;
  renderDimension: '2D' | '3D';
  shortDescription: LocalizedText;
  fullDescription: LocalizedText;
  howToPlay: LocalizedText;
  rules: LocalizedText;
  controlsSummary: LocalizedText;
  minPlayers: number;
  maxPlayers: number;
  estimatedDurationMin: number;
  modes: GameMode[];
  controllerLayout: ControllerLayoutType;
  sensors: SensorCapability;
  featured: boolean;
  popularity: number;
  cover: GameCoverTheme;
}

export interface PlayerColorOption {
  id: string;
  name: LocalizedText;
  hex: string;
  glow: string;
  contrastText: string;
}

export const PLAYER_COLORS: PlayerColorOption[] = [
  {
    id: 'cyan',
    name: { es: 'Cian Neón', en: 'Neon Cyan' },
    hex: '#22d3ee',
    glow: 'rgba(34, 211, 238, 0.45)',
    contrastText: '#04121a',
  },
  {
    id: 'violet',
    name: { es: 'Violeta Pulso', en: 'Pulse Violet' },
    hex: '#a855f7',
    glow: 'rgba(168, 85, 247, 0.45)',
    contrastText: '#ffffff',
  },
  {
    id: 'amber',
    name: { es: 'Ámbar Solar', en: 'Solar Amber' },
    hex: '#f59e0b',
    glow: 'rgba(245, 158, 11, 0.45)',
    contrastText: '#1a1002',
  },
  {
    id: 'rose',
    name: { es: 'Rosa Láser', en: 'Laser Rose' },
    hex: '#f43f5e',
    glow: 'rgba(244, 63, 94, 0.45)',
    contrastText: '#ffffff',
  },
  {
    id: 'emerald',
    name: { es: 'Esmeralda', en: 'Emerald' },
    hex: '#10b981',
    glow: 'rgba(16, 185, 129, 0.45)',
    contrastText: '#031910',
  },
  {
    id: 'blue',
    name: { es: 'Azul Eléctrico', en: 'Electric Blue' },
    hex: '#3b82f6',
    glow: 'rgba(59, 130, 246, 0.45)',
    contrastText: '#ffffff',
  },
];

export type DeviceStatus = 'connected' | 'reconnecting' | 'disconnected';

export interface PlayerPublicState {
  id: string;
  slot: number; // 0..3
  name: string;
  colorId: string;
  colorHex: string;
  deviceStatus: DeviceStatus;
  ready: boolean;
  score: number;
  roundWins: number;
  latencyMs: number;
  deviceLabel?: string;
  hasSensors?: boolean;
}

export type RoomPhase = 'lobby' | 'countdown' | 'playing' | 'results';

export interface ScoreBreakdown {
  playerId: string;
  playerName: string;
  colorHex: string;
  totalScore: number;
  pointsEarned: number;
  accuracyPct: number;
  avgResponseMs: number;
  objectivesCompleted: number;
  roundWins: number;
  penalties: number;
  rank: number;
  isWinner: boolean;
}

export interface MatchResults {
  gameId: string;
  winnerIds: string[];
  isCoopVictory?: boolean;
  summaryText: LocalizedText;
  rankings: ScoreBreakdown[];
  durationSec: number;
}

export interface RoomPublicState {
  roomId: string;
  code: string;
  gameId: string;
  phase: RoomPhase;
  paused: boolean;
  countdownSec: number;
  maxPlayers: number;
  players: PlayerPublicState[];
  createdAt: number;
  roundNumber: number;
  matchResults: MatchResults | null;
}

export interface ControllerPromptState {
  layout: ControllerLayoutType;
  role?: 'active' | 'drawer' | 'guesser' | 'spectator' | 'team_a' | 'team_b' | 'defuser' | 'expert';
  promptText?: LocalizedText;
  options?: Array<{ id: string; label: string; color?: string }>;
  clueText?: string;
  secretWord?: string;
  locked?: boolean;
  roundKey?: string;
  customData?: Record<string, unknown>;
}

export interface GameSnapshot {
  gameId: string;
  tick: number;
  phase: 'intro' | 'active' | 'round_end' | 'finished';
  paused: boolean;
  timeRemainingSec: number;
  round: number;
  maxRounds: number;
  banner?: LocalizedText;
  state: Record<string, unknown>;
  playerPrompts?: Record<string, ControllerPromptState>;
}

export interface HapticEvent {
  pattern: 'tap' | 'score' | 'hit' | 'error' | 'victory';
}
