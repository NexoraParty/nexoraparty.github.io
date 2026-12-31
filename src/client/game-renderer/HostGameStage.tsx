import { ArrowLeft, Clock, Pause, Play, RotateCcw } from 'lucide-react';
import { getGameById } from '../../shared/game-catalog/index.js';
import { t } from '../../shared/localization.js';
import type { GameSnapshot, Language, RoomPublicState } from '../../shared/types.js';
import { RacingSportsCanvas } from './RacingSportsCanvas.js';
import { ActionCreativeCanvas } from './ActionCreativeCanvas.js';
import { TriviaCreativeStage } from './TriviaCreativeStage.js';
import { RhythmStrategyStage } from './RhythmStrategyStage.js';
import { ThreeGameStage } from './ThreeGameStage.js';

const THREE_D_IDS = new Set([
  'party-racing',
  'kart-chaos',
  'neon-drift',
  'mini-tennis',
  'space-clash',
  'tower-builders',
]);

const RACING_SPORTS_2D_IDS = new Set([
  'obstacle-rush',
  'pixel-soccer',
  'basket-clash',
  'volley-party',
]);

const ACTION_CREATIVE_2D_IDS = new Set([
  'mini-arena',
  'last-platform',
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
  onTogglePause,
}: {
  room: RoomPublicState;
  snapshot: GameSnapshot;
  lang: Language;
  onReturnLobby: () => void;
  onRestart: () => void;
  onTogglePause: () => void;
}) {
  const game = getGameById(snapshot.gameId);

  return (
    <div style={{ position: 'relative', display: 'flex', flexDirection: 'column', gap: 16 }}>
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
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontWeight: 800, fontSize: '1.1rem' }}>{game?.title ?? snapshot.gameId}</span>
              <span className="nx-pill" style={{ fontSize: '0.68rem' }}>
                {game?.renderDimension ?? '2D'}
              </span>
            </div>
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
          <button
            type="button"
            className={`nx-btn ${snapshot.paused ? 'nx-btn-cyan' : ''}`}
            onClick={onTogglePause}
            style={{ padding: '8px 12px' }}
            title={t(lang, 'pauseGame')}
          >
            {snapshot.paused ? <Play size={16} /> : <Pause size={16} />}
          </button>
          <button type="button" className="nx-btn" onClick={onRestart} style={{ padding: '8px 12px' }} title="Restart">
            <RotateCcw size={16} />
          </button>
        </div>
      </div>

      {THREE_D_IDS.has(snapshot.gameId) && <ThreeGameStage snapshot={snapshot} lang={lang} />}
      {RACING_SPORTS_2D_IDS.has(snapshot.gameId) && <RacingSportsCanvas snapshot={snapshot} />}
      {ACTION_CREATIVE_2D_IDS.has(snapshot.gameId) && <ActionCreativeCanvas snapshot={snapshot} lang={lang} />}
      {TRIVIA_CREATIVE_IDS.has(snapshot.gameId) && <TriviaCreativeStage snapshot={snapshot} lang={lang} />}
      {!THREE_D_IDS.has(snapshot.gameId) &&
        !RACING_SPORTS_2D_IDS.has(snapshot.gameId) &&
        !ACTION_CREATIVE_2D_IDS.has(snapshot.gameId) &&
        !TRIVIA_CREATIVE_IDS.has(snapshot.gameId) && <RhythmStrategyStage snapshot={snapshot} lang={lang} />}

      {snapshot.paused && (
        <div
          style={{
            position: 'absolute',
            inset: 0,
            top: 66,
            borderRadius: 18,
            background: 'rgba(5, 8, 20, 0.82)',
            backdropFilter: 'blur(8px)',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            zIndex: 15,
          }}
        >
          <h2 style={{ fontSize: '2.1rem', color: '#22d3ee' }}>{t(lang, 'pausedBanner')}</h2>
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <button type="button" className="nx-btn nx-btn-primary" onClick={onTogglePause}>
              <Play size={18} />
              {t(lang, 'resumeGame')}
            </button>
            <button type="button" className="nx-btn" onClick={onRestart}>
              <RotateCcw size={18} />
              {t(lang, 'rematch')}
            </button>
            <button type="button" className="nx-btn" onClick={onReturnLobby}>
              {t(lang, 'returnLobby')}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
