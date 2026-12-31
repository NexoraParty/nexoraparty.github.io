import type { GameDefinition } from '../../shared/types.js';
import {
  Activity,
  Blocks,
  Brain,
  CheckCircle2,
  CircleDot,
  Cpu,
  Disc3,
  Droplet,
  Film,
  Flag,
  Footprints,
  Globe,
  Grid3x3,
  KeyRound,
  Layers,
  Music,
  Music2,
  Palette,
  PenTool,
  Puzzle,
  Radio,
  Rocket,
  ShieldAlert,
  Sparkles,
  Sun,
  Swords,
  TextCursorInput,
  Timer,
  Trophy,
  Zap,
} from 'lucide-react';

const ICON_MAP: Record<string, typeof Trophy> = {
  flag: Flag,
  zap: Zap,
  footprints: Footprints,
  sparkles: Sparkles,
  trophy: Trophy,
  'circle-dot': CircleDot,
  activity: Activity,
  sun: Sun,
  swords: Swords,
  layers: Layers,
  rocket: Rocket,
  'shield-alert': ShieldAlert,
  brain: Brain,
  'check-circle': CheckCircle2,
  'text-cursor': TextCursorInput,
  globe: Globe,
  film: Film,
  music: Music,
  palette: Palette,
  grid: Grid3x3,
  'pen-tool': PenTool,
  droplet: Droplet,
  'music-2': Music2,
  radio: Radio,
  disc: Disc3,
  blocks: Blocks,
  'key-round': KeyRound,
  cpu: Cpu,
  timer: Timer,
  puzzle: Puzzle,
};

export function GameCoverArt({ game, height = 148 }: { game: GameDefinition; height?: number }) {
  const Icon = ICON_MAP[game.cover.iconKey] ?? Zap;
  const { primary, secondary, accent, pattern } = game.cover;
  const numLabel = String(game.number).padStart(2, '0');

  return (
    <div
      style={{
        position: 'relative',
        height,
        width: '100%',
        borderRadius: 12,
        overflow: 'hidden',
        background: `linear-gradient(135deg, ${secondary} 0%, ${primary} 100%)`,
        border: '1px solid rgba(255,255,255,0.14)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg
        viewBox="0 0 320 180"
        preserveAspectRatio="none"
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0.35 }}
        aria-hidden="true"
      >
        {pattern === 'tracks' && (
          <>
            <path d="M-20 140 Q 90 40, 180 100 T 340 50" fill="none" stroke={accent} strokeWidth="14" strokeDasharray="18 12" />
            <path d="M-20 165 Q 110 70, 200 130 T 350 85" fill="none" stroke="#ffffff" strokeWidth="3" opacity="0.5" />
          </>
        )}
        {pattern === 'arena' && (
          <>
            <circle cx="160" cy="90" r="68" fill="none" stroke={accent} strokeWidth="3" />
            <circle cx="160" cy="90" r="38" fill="none" stroke="#ffffff" strokeWidth="2" strokeDasharray="6 6" />
            <line x1="0" y1="90" x2="320" y2="90" stroke="#ffffff" strokeWidth="1.5" opacity="0.4" />
          </>
        )}
        {pattern === 'waves' && (
          <>
            <path d="M0 110 C 80 60, 140 160, 220 90 T 320 110" fill="none" stroke={accent} strokeWidth="6" />
            <path d="M0 140 C 70 95, 160 180, 240 120 T 320 140" fill="none" stroke="#ffffff" strokeWidth="3" opacity="0.5" />
          </>
        )}
        {pattern === 'pixels' && (
          <g fill={accent}>
            <rect x="24" y="24" width="20" height="20" rx="3" />
            <rect x="52" y="24" width="20" height="20" rx="3" opacity="0.6" />
            <rect x="24" y="52" width="20" height="20" rx="3" opacity="0.4" />
            <rect x="256" y="114" width="22" height="22" rx="3" />
            <rect x="282" y="88" width="22" height="22" rx="3" opacity="0.7" />
          </g>
        )}
        {pattern === 'pulse' && (
          <polyline
            points="0,95 65,95 90,40 120,145 155,60 185,120 215,95 320,95"
            fill="none"
            stroke={accent}
            strokeWidth="6"
            strokeLinejoin="round"
          />
        )}
        {pattern === 'circuit' && (
          <g stroke={accent} strokeWidth="3" fill="none">
            <path d="M20 40 H 110 L 140 70 H 210" />
            <path d="M300 140 H 210 L 180 110 H 90" />
            <circle cx="210" cy="70" r="6" fill={accent} />
            <circle cx="90" cy="110" r="6" fill="#ffffff" />
          </g>
        )}
        {pattern === 'grid' && (
          <g stroke="#ffffff" strokeWidth="1.2" opacity="0.35">
            <line x1="80" y1="0" x2="80" y2="180" />
            <line x1="160" y1="0" x2="160" y2="180" />
            <line x1="240" y1="0" x2="240" y2="180" />
            <line x1="0" y1="60" x2="320" y2="60" />
            <line x1="0" y1="120" x2="320" y2="120" />
          </g>
        )}
      </svg>

      <div
        style={{
          position: 'relative',
          zIndex: 2,
          width: 68,
          height: 68,
          borderRadius: 20,
          background: 'rgba(7, 9, 19, 0.56)',
          border: `2px solid ${accent}`,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          boxShadow: `0 10px 30px rgba(0,0,0,0.45)`,
        }}
      >
        <Icon size={34} color={accent} />
      </div>

      <span
        style={{
          position: 'absolute',
          top: 10,
          left: 10,
          padding: '3px 8px',
          borderRadius: 8,
          background: 'rgba(7, 9, 19, 0.72)',
          border: '1px solid rgba(255,255,255,0.18)',
          fontSize: '0.72rem',
          fontWeight: 700,
          letterSpacing: '0.06em',
        }}
      >
        #{numLabel}
      </span>
    </div>
  );
}
