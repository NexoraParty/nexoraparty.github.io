import { ArrowLeft, Clock, RotateCcw } from 'lucide-react';
import { getGameById } from '../../shared/game-catalog/index.js';
import type { GameSnapshot, Language, RoomPublicState } from '../../shared/types.js';
import { RacingSportsCanvas } from './RacingSportsCanvas.js';
import { ActionCreativeCanvas } from './ActionCreativeCanvas.js';
import { TriviaCreativeStage } from './TriviaCreativeStage.js';
import { RhythmStrategyStage } from './RhythmStrategyStage.js';

const RACING_SPORTS_IDS = new Set([
  'party-racing',
  'kart-chaos',
  'obstacle-rush',
  'neon-drift',
  'pixel-soccer',
  'basket-clash',
  'mini-tennis',
  'volley-party',
]);

const ACTION_CANVAS_IDS = new Set([
  'mini-arena',
  'last-platform',
  'space-clash',
  'dodge-masters',
  'draw-and-guess',
  'doodle-race',
]);

const TRIVIA_CREATIVE_IDS = new Set([
  'quiz-battle',
  'true-or-false',
  'guess-the-word',
  'flag-masters',
  'movie-challenge',
  'music-quiz',
  'pixel-party',
  'color-clash',
]);

export function HostGameStage({
  room,
  snapshot,
  lang,
  onReturnLobby,
  onRestart,
}: {
  room: RoomPublicState;
  snapshot: GameSnapshot;
  lang: Language;
  onReturnLobby: () => void;
  onRestart: () => void;
}) {
  const game = getGameById(snapshot.gameId);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      <div
        className="nx-card"
        style={{
          padding: '12px 18px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 14,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <button type="button" className="nx-btn" onClick={onReturnLobby} style={{ padding: '8px 12px' }}>
            <ArrowLeft size={16} />
            {lang === 'es' ? 'Sala' : 'Lobby'}
          </button>
          <div>
            <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{game?.title ?? snapshot.gameId}</div>
            <div style={{ fontSize: '0.78rem', color: 'var(--nx-text-muted)' }}>
              {lang === 'es' ? 'Ronda' : 'Round'} {snapshot.round}/{snapshot.maxRounds}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {room.players.map((p) => (
            <div
              key={p.id}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                padding: '6px 12px',
                borderRadius: 999,
                background: `${p.colorHex}22`,
                border: `1px solid ${p.colorHex}`,
                fontSize: '0.86rem',
                fontWeight: 700,
              }}
            >
              <span style={{ width: 9, height: 9, borderRadius: '50%', background: p.colorHex }} />
              <span>{p.name}</span>
              <span style={{ color: '#22d3ee' }}>{p.score}</span>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="nx-pill" style={{ fontSize: '0.92rem' }}>
            <Clock size={15} />
            {snapshot.timeRemainingSec}s
          </span>
          <button type="button" className="nx-btn" onClick={onRestart} style={{ padding: '8px 12px' }} title="Restart">
            <RotateCcw size={16} />
          </button>
        </div>
      </div>

      {RACING_SPORTS_IDS.has(snapshot.gameId) && <RacingSportsCanvas snapshot={snapshot} />}
      {ACTION_CANVAS_IDS.has(snapshot.gameId) && <ActionCreativeCanvas snapshot={snapshot} lang={lang} />}
      {TRIVIA_CREATIVE_IDS.has(snapshot.gameId) && <TriviaCreativeStage snapshot={snapshot} lang={lang} />}
      {!RACING_SPORTS_IDS.has(snapshot.gameId) &&
        !ACTION_CANVAS_IDS.has(snapshot.gameId) &&
        !TRIVIA_CREATIVE_IDS.has(snapshot.gameId) && <RhythmStrategyStage snapshot={snapshot} lang={lang} />}
    </div>
  );
}
