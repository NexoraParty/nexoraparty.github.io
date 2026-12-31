import type { GameSnapshot, Language, LocalizedText } from '../../shared/types.js';

export function RhythmStrategyStage({ snapshot, lang }: { snapshot: GameSnapshot; lang: Language }) {
  const s = snapshot.state;

  if (snapshot.gameId === 'beat-battle') {
    const elapsedMs = Number(s.elapsedMs ?? 0);
    const notes = (s.notes as Array<{ id: number; lane: number; targetMs: number }>) ?? [];
    const judgments = (s.judgments as Record<string, { label: string }>) ?? {};
    const combos = (s.combos as Record<string, number>) ?? {};
    const laneColors = ['#22d3ee', '#a855f7', '#f59e0b', '#f43f5e'];
    const bestCombo = Math.max(0, ...Object.values(combos));
    return (
      <div className="nx-card" style={{ padding: 24, height: 440, position: 'relative', overflow: 'hidden' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <span className="nx-pill" style={{ borderColor: bestCombo >= 5 ? '#fbbf24' : '#22d3ee', color: bestCombo >= 5 ? '#fde047' : '#22d3ee' }}>
            {bestCombo >= 5 ? `🔥 FEVER x2 · COMBO ${bestCombo}` : `COMBO ${bestCombo}`}
          </span>
          <div style={{ display: 'flex', gap: 8 }}>
            {Object.entries(judgments).map(([pid, j]) => (
              <span key={pid} className="nx-pill" style={{ color: j.label === 'MISS' ? '#fda4af' : '#34d399' }}>
                {j.label}
              </span>
            ))}
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12, height: 'calc(100% - 36px)' }}>
          {laneColors.map((hex, lane) => (
            <div
              key={lane}
              style={{
                position: 'relative',
                background: 'rgba(15,23,42,0.75)',
                borderRadius: 14,
                border: `1px solid ${hex}44`,
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  bottom: 42,
                  left: 8,
                  right: 8,
                  height: 8,
                  borderRadius: 4,
                  background: hex,
                  opacity: 0.75,
                }}
              />
              {notes
                .filter((n) => n.lane === lane)
                .map((n) => {
                  const delta = n.targetMs - elapsedMs;
                  const pctFromBottom = 12 + (delta / 2200) * 84;
                  return (
                    <div
                      key={n.id}
                      style={{
                        position: 'absolute',
                        bottom: `${pctFromBottom}%`,
                        left: '16%',
                        right: '16%',
                        height: 22,
                        borderRadius: 8,
                        background: hex,
                        boxShadow: `0 0 14px ${hex}`,
                      }}
                    />
                  );
                })}
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (snapshot.gameId === 'rhythm-rush' || snapshot.gameId === 'memory-battle') {
    const activePad = (snapshot.gameId === 'rhythm-rush' ? s.activeDemoPad : s.litPad) as number | null;
    const pads = ['#22d3ee', '#a855f7', '#f59e0b', '#10b981'];
    const isDemo = Boolean(snapshot.gameId === 'rhythm-rush' ? s.demoPhase : s.showPhase);
    return (
      <div className="nx-card" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 18, alignItems: 'center' }}>
        <span className="nx-pill">
          {isDemo
            ? lang === 'es'
              ? 'OBSERVA LA SECUENCIA'
              : 'WATCH THE SEQUENCE'
            : lang === 'es'
            ? '¡TU TURNO EN EL TELÉFONO!'
            : 'YOUR TURN ON PHONE!'}
        </span>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, width: '100%', maxWidth: 420 }}>
          {pads.map((hex, idx) => {
            const lit = activePad === idx;
            return (
              <div
                key={idx}
                style={{
                  height: 120,
                  borderRadius: 20,
                  background: lit ? hex : `${hex}22`,
                  border: `3px solid ${hex}`,
                  boxShadow: lit ? `0 0 32px ${hex}` : 'none',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '1.6rem',
                  fontWeight: 800,
                }}
              >
                {idx + 1}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (snapshot.gameId === 'drum-party') {
    const groove = Number(s.groove ?? 50);
    const elapsedMs = Number(s.elapsedMs ?? 0);
    const cues = (s.cues as Array<{ id: number; pad: string; targetMs: number; hit: boolean }>) ?? [];
    const recentHits = (s.recentHits as Array<{ pad: string }>) ?? [];
    const hitSet = new Set(recentHits.map((h) => h.pad));
    const padColor: Record<string, string> = { kick: '#f43f5e', snare: '#22d3ee', hihat: '#f59e0b', crash: '#a855f7' };
    return (
      <div className="nx-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 6 }}>
            <strong>GROOVE CO-OP</strong>
            <strong>{groove}%</strong>
          </div>
          <div style={{ height: 14, borderRadius: 999, background: '#1e293b', overflow: 'hidden' }}>
            <div style={{ width: `${groove}%`, height: '100%', background: 'linear-gradient(90deg, #22d3ee, #10b981)' }} />
          </div>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 12 }}>
          {(['kick', 'snare', 'hihat', 'crash'] as const).map((pad) => {
            const lit = hitSet.has(pad);
            const hex = padColor[pad];
            return (
              <div
                key={pad}
                className="nx-card"
                style={{
                  padding: 18,
                  textAlign: 'center',
                  borderColor: hex,
                  background: lit ? hex : `${hex}1a`,
                  color: lit ? '#030712' : '#ffffff',
                  fontWeight: 800,
                  transform: lit ? 'scale(1.06)' : 'scale(1)',
                  transition: 'transform 0.08s ease',
                }}
              >
                {pad.toUpperCase()}
              </div>
            );
          })}
        </div>
        <div style={{ height: 120, position: 'relative', background: '#090e20', borderRadius: 14, overflow: 'hidden', border: '1px solid rgba(255,255,255,0.12)' }}>
          <div style={{ position: 'absolute', left: 90, top: 0, bottom: 0, width: 4, background: '#ffffff' }} />
          {cues.map((c) => {
            const dx = ((c.targetMs - elapsedMs) / 2200) * 820;
            return (
              <div
                key={c.id}
                style={{
                  position: 'absolute',
                  left: 90 + dx,
                  top: 34,
                  padding: '8px 14px',
                  borderRadius: 10,
                  background: c.hit ? '#10b981' : padColor[c.pad] ?? '#22d3ee',
                  color: '#030712',
                  fontWeight: 800,
                  fontSize: '0.82rem',
                }}
              >
                {c.pad.toUpperCase()}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  if (snapshot.gameId === 'tower-builders') {
    const towers = (s.towers as Array<{ id: string; name: string; color: string; blocks: Array<{ x: number; width: number }>; movingX: number; movingWidth: number; active: boolean }>) ?? [];
    return (
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${Math.max(1, towers.length)}, 1fr)`, gap: 14 }}>
        {towers.map((t) => {
          const visibleBlocks = t.blocks.slice(-10);
          return (
            <div key={t.id} className="nx-card" style={{ padding: 14, height: 390, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.85rem', fontWeight: 700 }}>
                <span style={{ color: t.color }}>{t.name}</span>
                <span>{t.blocks.length - 1} pisos</span>
              </div>
              <div style={{ flex: 1, position: 'relative', overflow: 'hidden', borderBottom: '2px solid rgba(255,255,255,0.2)' }}>
                {visibleBlocks.map((b, i) => (
                  <div
                    key={i}
                    style={{
                      position: 'absolute',
                      bottom: i * 24,
                      left: `${(b.x - b.width / 2) * 100}%`,
                      width: `${b.width * 100}%`,
                      height: 21,
                      borderRadius: 4,
                      background: t.color,
                      border: '1px solid rgba(255,255,255,0.35)',
                    }}
                  />
                ))}
                {t.active && (
                  <div
                    style={{
                      position: 'absolute',
                      bottom: visibleBlocks.length * 24 + 8,
                      left: `${(t.movingX - t.movingWidth / 2) * 100}%`,
                      width: `${t.movingWidth * 100}%`,
                      height: 20,
                      borderRadius: 4,
                      background: '#22d3ee',
                    }}
                  />
                )}
              </div>
            </div>
          );
        })}
      </div>
    );
  }

  if (snapshot.gameId === 'mystery-room') {
    const locks = (s.locks as Array<{ id: number; title: LocalizedText; solved: boolean }>) ?? [];
    const currentLock = s.currentLock as { title: LocalizedText } | null;
    return (
      <div className="nx-card" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <h2 style={{ fontSize: '1.6rem' }}>{currentLock ? currentLock.title[lang] : 'VAULT OPEN'}</h2>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}>
          {locks.map((l) => (
            <div
              key={l.id}
              className="nx-card"
              style={{
                padding: 18,
                borderColor: l.solved ? '#10b981' : '#6366f1',
                background: l.solved ? 'rgba(16,185,129,0.18)' : undefined,
              }}
            >
              <div style={{ fontWeight: 700 }}>{l.title[lang]}</div>
              <div style={{ marginTop: 8, fontSize: '0.85rem', color: l.solved ? '#34d399' : '#94a3b8' }}>
                {l.solved ? 'DESBLOQUEADO' : 'CERRADO — Revisa las pistas en los teléfonos'}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (snapshot.gameId === 'bomb-squad') {
    const modules = (s.modules as Array<{ id: string; title: LocalizedText; defused: boolean }>) ?? [];
    const strikes = Number(s.strikes ?? 0);
    const maxStrikes = Number(s.maxStrikes ?? 3);
    return (
      <div className="nx-card" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <h2 style={{ fontSize: '1.5rem' }}>{lang === 'es' ? 'Panel del Artefacto' : 'Device Modules'}</h2>
          <span className="nx-pill" style={{ background: 'rgba(244,63,94,0.2)', borderColor: '#f43f5e' }}>
            Strikes: {strikes} / {maxStrikes}
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 14 }}>
          {modules.map((m) => (
            <div
              key={m.id}
              className="nx-card"
              style={{
                padding: 20,
                borderColor: m.defused ? '#10b981' : '#f43f5e',
                background: m.defused ? 'rgba(16,185,129,0.18)' : 'rgba(244,63,94,0.1)',
              }}
            >
              <div style={{ fontWeight: 800, fontSize: '1.05rem' }}>{m.title[lang]}</div>
              <div style={{ marginTop: 8, fontSize: '0.86rem', color: m.defused ? '#34d399' : '#fda4af' }}>
                {m.defused ? 'DEFUSED' : 'ARMED'}
              </div>
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (snapshot.gameId === 'team-puzzle') {
    const tiles = (s.tiles as Array<{ row: number; col: number; shape: string; rot: number }>) ?? [];
    return (
      <div className="nx-card" style={{ padding: 26, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
        <div style={{ fontSize: '0.9rem', color: '#22d3ee', fontWeight: 700 }}>
          {lang === 'es' ? 'Conecta Entrada (Arriba-Izq) → Núcleo (Abajo-Der)' : 'Connect Input (Top-Left) → Core (Bottom-Right)'}
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 78px)', gap: 8 }}>
          {tiles.map((t) => (
            <div
              key={`${t.row}-${t.col}`}
              className="nx-card"
              style={{ width: 78, height: 78, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
            >
              <svg width="58" height="58" viewBox="0 0 40 40" style={{ transform: `rotate(${t.rot * 90}deg)` }}>
                {t.shape === 'straight' ? (
                  <line x1="0" y1="20" x2="40" y2="20" stroke="#22d3ee" strokeWidth="7" strokeLinecap="round" />
                ) : (
                  <path d="M 20 0 L 20 20 L 40 20" fill="none" stroke="#a855f7" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" />
                )}
              </svg>
            </div>
          ))}
        </div>
      </div>
    );
  }

  return null;
}
