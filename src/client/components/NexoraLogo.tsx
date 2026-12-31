export function NexoraLogo({ compact = false }: { compact?: boolean }) {
  return (
    <div style={{ display: 'inline-flex', alignItems: 'center', gap: 12 }}>
      <svg width={compact ? 34 : 42} height={compact ? 34 : 42} viewBox="0 0 48 48" aria-hidden="true">
        <defs>
          <linearGradient id="nxLogoGrad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#22d3ee" />
            <stop offset="55%" stopColor="#6366f1" />
            <stop offset="100%" stopColor="#a855f7" />
          </linearGradient>
        </defs>
        <rect x="2" y="2" width="44" height="44" rx="13" fill="#0d132b" stroke="url(#nxLogoGrad)" strokeWidth="2.4" />
        <path d="M14 33V15l20 18V15" fill="none" stroke="url(#nxLogoGrad)" strokeWidth="4.2" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="14" cy="15" r="2.8" fill="#22d3ee" />
        <circle cx="34" cy="33" r="2.8" fill="#a855f7" />
      </svg>
      <div style={{ display: 'flex', flexDirection: 'column', lineHeight: 1.05 }}>
        <span
          className="font-display"
          style={{
            fontSize: compact ? '1.1rem' : '1.35rem',
            fontWeight: 700,
            letterSpacing: '0.04em',
            background: 'linear-gradient(90deg, #f8fafc, #22d3ee)',
            WebkitBackgroundClip: 'text',
            WebkitTextFillColor: 'transparent',
          }}
        >
          NEXORA PARTY
        </span>
        {!compact && (
          <span style={{ fontSize: '0.66rem', letterSpacing: '0.16em', color: '#94a3b8', fontWeight: 600 }}>
            PLAY TOGETHER. ANYWHERE.
          </span>
        )}
      </div>
    </div>
  );
}
