import { useEffect, useRef } from 'react';
import { Volume2 } from 'lucide-react';
import type { GameSnapshot, Language, LocalizedText } from '../../shared/types.js';
import { audioManager } from '../audio-manager/AudioManager.js';

function FlagSvg({ flag }: { flag: { type: string; colors: [string, string, string] } }) {
  const [c1, c2, c3] = flag.colors;
  return (
    <svg width="260" height="170" viewBox="0 0 260 170" style={{ borderRadius: 14, border: '2px solid rgba(255,255,255,0.2)' }}>
      {flag.type === 'h_tri' && (
        <>
          <rect width="260" height="57" y="0" fill={c1} />
          <rect width="260" height="56" y="57" fill={c2} />
          <rect width="260" height="57" y="113" fill={c3} />
        </>
      )}
      {flag.type === 'v_tri' && (
        <>
          <rect width="87" height="170" x="0" fill={c1} />
          <rect width="86" height="170" x="87" fill={c2} />
          <rect width="87" height="170" x="173" fill={c3} />
        </>
      )}
      {flag.type === 'h_bi' && (
        <>
          <rect width="260" height="85" y="0" fill={c1} />
          <rect width="260" height="85" y="85" fill={c2} />
        </>
      )}
      {flag.type === 'circle' && (
        <>
          <rect width="260" height="170" fill={c1} />
          <circle cx="130" cy="85" r="46" fill={c2} />
        </>
      )}
      {flag.type === 'cross' && (
        <>
          <rect width="260" height="170" fill={c1} />
          <rect x="75" y="0" width="32" height="170" fill={c2} />
          <rect x="0" y="69" width="260" height="32" fill={c2} />
        </>
      )}
    </svg>
  );
}

export function TriviaCreativeStage({ snapshot, lang }: { snapshot: GameSnapshot; lang: Language }) {
  const s = snapshot.state;
  const lastMusicRoundRef = useRef<number>(0);

  useEffect(() => {
    if (snapshot.gameId !== 'music-quiz') return;
    const motif = s.motif as { roundKey?: number; notes?: number[]; bpm?: number } | undefined;
    if (motif?.roundKey && motif.roundKey !== lastMusicRoundRef.current && motif.notes) {
      lastMusicRoundRef.current = motif.roundKey;
      audioManager.playMelody(motif.notes, motif.bpm ?? 120);
    }
  }, [snapshot.gameId, s.motif]);

  if (snapshot.gameId === 'quiz-battle' || snapshot.gameId === 'movie-challenge' || snapshot.gameId === 'music-quiz') {
    const question = s.question as LocalizedText | undefined;
    const options = (s.options as Array<string | LocalizedText>) ?? [];
    const showingReveal = Boolean(s.showingReveal);
    const correctIdx = s.correctIdx as number | null;
    const optColors = ['#22d3ee', '#a855f7', '#f59e0b', '#f43f5e'];
    const motif = s.motif as { genre?: string; bpm?: number; notes?: number[] } | undefined;

    const answeredIds = (s.answeredIds as string[]) ?? [];
    const timePct = Math.max(0, Math.min(100, (snapshot.timeRemainingSec / 12) * 100));

    return (
      <div className="nx-card" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 20 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
          <div style={{ flex: 1, height: 8, borderRadius: 999, background: '#1e293b', overflow: 'hidden' }}>
            <div
              style={{
                width: `${timePct}%`,
                height: '100%',
                background: timePct < 30 ? '#f43f5e' : 'linear-gradient(90deg, #22d3ee, #6366f1)',
                transition: 'width 0.2s linear',
              }}
            />
          </div>
          <span className="nx-pill" style={{ fontSize: '0.75rem' }}>
            {answeredIds.length} {lang === 'es' ? 'respondieron' : 'locked in'}
          </span>
        </div>

        {snapshot.gameId === 'music-quiz' && motif ? (
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <span className="nx-pill">{motif.genre} · {motif.bpm} BPM</span>
              <h2 style={{ fontSize: '1.65rem', marginTop: 10 }}>
                {lang === 'es' ? '¿Qué melodía está sonando?' : 'Which melody is playing?'}
              </h2>
              <div style={{ display: 'flex', gap: 5, alignItems: 'flex-end', height: 28, marginTop: 10 }}>
                {(motif.notes ?? [260, 320, 400, 520, 380, 290]).map((freq, idx) => (
                  <div
                    key={idx}
                    style={{
                      width: 12,
                      height: `${Math.min(100, Math.max(25, Math.round((freq / 650) * 100)))}%`,
                      borderRadius: 4,
                      background: 'linear-gradient(180deg, #22d3ee, #a855f7)',
                    }}
                  />
                ))}
              </div>
            </div>
            <button
              type="button"
              className="nx-btn nx-btn-cyan"
              onClick={() => motif.notes && audioManager.playMelody(motif.notes, motif.bpm ?? 120)}
            >
              <Volume2 size={18} />
              {lang === 'es' ? 'Reproducir melodía' : 'Replay melody'}
            </button>
          </div>
        ) : (
          <div>
            {Boolean(s.tag) && <span className="nx-pill">{(s.tag as LocalizedText)[lang]}</span>}
            <h2 style={{ fontSize: '1.85rem', marginTop: 12, lineHeight: 1.3 }}>{question?.[lang]}</h2>
          </div>
        )}

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 14 }}>
          {options.map((opt, idx) => {
            const label = typeof opt === 'string' ? opt : opt[lang];
            const isCorrect = showingReveal && correctIdx === idx;
            return (
              <div
                key={idx}
                className="nx-card"
                style={{
                  padding: '18px 20px',
                  borderWidth: 2,
                  borderColor: isCorrect ? '#10b981' : `${optColors[idx]}66`,
                  background: isCorrect ? 'rgba(16,185,129,0.2)' : 'rgba(15,23,42,0.75)',
                  display: 'flex',
                  alignItems: 'center',
                  gap: 12,
                  opacity: showingReveal && !isCorrect ? 0.5 : 1,
                }}
              >
                <span
                  style={{
                    width: 34,
                    height: 34,
                    borderRadius: 10,
                    background: optColors[idx],
                    color: '#030712',
                    fontWeight: 800,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                  }}
                >
                  {String.fromCharCode(65 + idx)}
                </span>
                <span style={{ fontSize: '1.1rem', fontWeight: 700 }}>{label}</span>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (snapshot.gameId === 'true-or-false') {
    const statement = s.statement as LocalizedText | undefined;
    const showingReveal = Boolean(s.showingReveal);
    const correct = s.correctAnswer as boolean | null;
    return (
      <div className="nx-card" style={{ padding: 36, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 22 }}>
        <h2 style={{ fontSize: '2rem', lineHeight: 1.35 }}>{statement?.[lang]}</h2>
        {showingReveal && (
          <div
            className="nx-pill"
            style={{
              alignSelf: 'center',
              fontSize: '1.25rem',
              padding: '10px 24px',
              background: correct ? 'rgba(16,185,129,0.25)' : 'rgba(244,63,94,0.25)',
              borderColor: correct ? '#10b981' : '#f43f5e',
            }}
          >
            {correct ? (lang === 'es' ? 'VERDADERO' : 'TRUE') : lang === 'es' ? 'FALSO' : 'FALSE'}
          </div>
        )}
      </div>
    );
  }

  if (snapshot.gameId === 'guess-the-word') {
    const maskedWord = String(s.maskedWord ?? '');
    const clues = (s.clues as LocalizedText[]) ?? [];
    return (
      <div className="nx-card" style={{ padding: 32, display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'center' }}>
        <div style={{ fontSize: '2.6rem', fontWeight: 800, letterSpacing: '0.2em', color: '#22d3ee' }}>
          {maskedWord}
        </div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%', maxWidth: 640 }}>
          {clues.map((c, idx) => (
            <div key={idx} className="nx-card" style={{ padding: '12px 16px', background: 'rgba(99,102,241,0.14)' }}>
              <strong>#{idx + 1}:</strong> {c[lang]}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (snapshot.gameId === 'flag-masters') {
    const flag = s.flag as { type: string; colors: [string, string, string] } | undefined;
    const options = (s.options as string[]) ?? [];
    const showingReveal = Boolean(s.showingReveal);
    const correctIdx = s.correctIdx as number | null;
    return (
      <div className="nx-card" style={{ padding: 28, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 22 }}>
        {flag && <FlagSvg flag={flag} />}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(200px, 1fr))', gap: 12, width: '100%', maxWidth: 640 }}>
          {options.map((opt, idx) => (
            <div
              key={idx}
              className="nx-card"
              style={{
                padding: '14px 18px',
                fontWeight: 700,
                textAlign: 'center',
                borderColor: showingReveal && correctIdx === idx ? '#10b981' : undefined,
                background: showingReveal && correctIdx === idx ? 'rgba(16,185,129,0.22)' : undefined,
              }}
            >
              {String.fromCharCode(65 + idx)}. {opt}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (snapshot.gameId === 'pixel-party') {
    const tmplName = (s.templateName as LocalizedText)?.[lang] ?? '';
    const tmplGrid = (s.templateGrid as string[]) ?? [];
    const palette = (s.palette as string[]) ?? [];
    const playerGrids = (s.playerGrids as Record<string, number[][]>) ?? {};
    return (
      <div className="nx-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'center' }}>
        <h2 style={{ fontSize: '1.5rem' }}>{tmplName}</h2>
        <div style={{ display: 'flex', gap: 28, flexWrap: 'wrap', justifyContent: 'center', alignItems: 'center' }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: '0.82rem', color: '#22d3ee', fontWeight: 700, marginBottom: 8 }}>OBJETIVO</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 22px)', gap: 2 }}>
              {tmplGrid.map((row, y) =>
                row.split('').map((c, x) => (
                  <div key={`${x}-${y}`} style={{ width: 22, height: 22, borderRadius: 3, background: palette[Number(c)] ?? '#0f172a' }} />
                ))
              )}
            </div>
          </div>
          {Object.entries(playerGrids).map(([pid, grid], idx) => (
            <div key={pid} style={{ textAlign: 'center' }}>
              <div style={{ fontSize: '0.82rem', color: 'var(--nx-text-muted)', marginBottom: 8 }}>P{idx + 1}</div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(8, 16px)', gap: 2 }}>
                {grid.map((row, y) =>
                  row.map((val, x) => (
                    <div key={`${x}-${y}`} style={{ width: 16, height: 16, borderRadius: 2, background: palette[val] ?? '#0f172a' }} />
                  ))
                )}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (snapshot.gameId === 'color-clash') {
    const wordLabel = (s.wordLabel as LocalizedText)?.[lang] ?? '';
    const inkHex = String(s.inkHex ?? '#22d3ee');
    const askInk = Boolean(s.askInk);
    return (
      <div className="nx-card" style={{ padding: 40, textAlign: 'center', display: 'flex', flexDirection: 'column', gap: 16 }}>
        <span className="nx-pill" style={{ alignSelf: 'center' }}>
          {askInk
            ? lang === 'es'
              ? 'TOCA EL COLOR DE LA TINTA'
              : 'TAP THE INK COLOR'
            : lang === 'es'
            ? 'TOCA LA PALABRA ESCRITA'
            : 'TAP THE WRITTEN WORD'}
        </span>
        <div style={{ fontSize: '4.2rem', fontWeight: 900, color: inkHex, letterSpacing: '0.08em' }}>
          {wordLabel}
        </div>
      </div>
    );
  }

  return null;
}
