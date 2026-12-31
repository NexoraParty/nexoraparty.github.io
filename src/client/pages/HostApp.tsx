import { useCallback, useEffect, useMemo, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  Copy,
  Crown,
  Gamepad2,
  HeartHandshake,
  Info,
  MonitorPlay,
  Play,
  QrCode,
  RotateCcw,
  Search,
  Settings,
  Sparkles,
  Star,
  Trash2,
  Users,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { filterGames, GAME_CATALOG, getGameById } from '../../shared/game-catalog/index.js';
import { CATEGORY_LABELS, MODE_LABELS, t } from '../../shared/localization.js';
import type { ServerToClientMessage } from '../../shared/protocol.js';
import type {
  GameCategory,
  GameDefinition,
  GameSnapshot,
  MatchResults,
  RoomPublicState,
} from '../../shared/types.js';
import { audioManager } from '../audio-manager/AudioManager.js';
import { GameCoverArt } from '../components/GameCoverArt.js';
import { MercadoPagoModal } from '../components/MercadoPagoModal.js';
import { NativeDialog } from '../components/NativeDialog.js';
import { NexoraLogo } from '../components/NexoraLogo.js';
import { SettingsModal, type AppSettings } from '../components/SettingsModal.js';
import { HostGameStage } from '../game-renderer/HostGameStage.js';
import { useHostTransport } from '../multiplayer-network/useHostTransport.js';

type HostView = 'home' | 'catalog' | 'room';

export function HostApp({
  settings,
  onSettingsChange,
  embedded = false,
  onRoomCodeReady,
}: {
  settings: AppSettings;
  onSettingsChange: (next: AppSettings) => void;
  embedded?: boolean;
  onRoomCodeReady?: (code: string) => void;
}) {
  const { lang } = settings;
  const [view, setView] = useState<HostView>('home');
  const [room, setRoom] = useState<RoomPublicState | null>(null);
  const [snapshot, setSnapshot] = useState<GameSnapshot | null>(null);
  const [results, setResults] = useState<MatchResults | null>(null);

  // Catalog filters
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<GameCategory | 'all'>('all');
  const [playerFilter, setPlayerFilter] = useState<number | 'all'>('all');
  const [sortBy, setSortBy] = useState<'popularity' | 'alpha' | 'number'>('popularity');
  const [favoritesOnly, setFavoritesOnly] = useState(false);

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('nexora_favorites') || '[]');
    } catch {
      return [];
    }
  });
  const [recentIds, setRecentIds] = useState<string[]>(() => {
    try {
      return JSON.parse(localStorage.getItem('nexora_recent') || '[]');
    } catch {
      return [];
    }
  });

  // Modals & Join QR
  const [detailGame, setDetailGame] = useState<GameDefinition | null>(null);
  const [donateOpen, setDonateOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedLink, setCopiedLink] = useState(false);
  const [errorBanner, setErrorBanner] = useState<string | null>(null);

  const handleServerMsg = useCallback(
    (msg: ServerToClientMessage) => {
      switch (msg.type) {
        case 'host_room_created':
          setRoom(msg.room);
          setSnapshot(null);
          setResults(null);
          setView('room');
          onRoomCodeReady?.(msg.room.code);
          audioManager.playSfx('connect');
          break;
        case 'room_state':
          setRoom((prev) => {
            if (prev && msg.room.players.length > prev.players.length) {
              audioManager.playSfx('connect');
            }
            return msg.room;
          });
          if (msg.room.phase === 'lobby') {
            setSnapshot(null);
            setResults(null);
          }
          break;
        case 'game_started':
          setSnapshot(msg.snapshot);
          setResults(null);
          audioManager.stopMenuMusic();
          break;
        case 'game_state':
          setSnapshot(msg.snapshot);
          break;
        case 'sfx':
          audioManager.playSfx(msg.sound);
          break;
        case 'game_finished':
          setResults(msg.results);
          setRoom(msg.room);
          setSnapshot(null);
          break;
        case 'room_closed':
          setRoom(null);
          setSnapshot(null);
          setResults(null);
          setView('home');
          break;
        case 'error':
          setErrorBanner(msg.message);
          window.setTimeout(() => setErrorBanner(null), 4000);
          break;
      }
    },
    [onRoomCodeReady]
  );

  const { status, peerReadyCode, wssReadyCode, send } = useHostTransport(handleServerMsg);

  const basePageUrl = `${window.location.origin}${window.location.pathname}`;
  const joinUrl = room ? `${basePageUrl}#/join/${room.code}` : '';

  useEffect(() => {
    if (!joinUrl) return;
    QRCode.toDataURL(joinUrl, {
      width: 240,
      margin: 1,
      color: { dark: '#070913', light: '#ffffff' },
    })
      .then(setQrDataUrl)
      .catch(() => {});
  }, [joinUrl]);

  const createRoomForGame = (gameId: string) => {
    audioManager.unlock();
    audioManager.playSfx('click');
    const updatedRecent = [gameId, ...recentIds.filter((id) => id !== gameId)].slice(0, 6);
    setRecentIds(updatedRecent);
    localStorage.setItem('nexora_recent', JSON.stringify(updatedRecent));
    setDetailGame(null);
    send({ type: 'host_create_room', gameId });
  };

  const toggleFavorite = (gameId: string) => {
    const next = favorites.includes(gameId)
      ? favorites.filter((id) => id !== gameId)
      : [...favorites, gameId];
    setFavorites(next);
    localStorage.setItem('nexora_favorites', JSON.stringify(next));
  };

  const filteredCatalog = useMemo(
    () =>
      filterGames({
        search,
        category,
        players: playerFilter,
        sort: sortBy,
        favoritesOnly,
        favoriteIds: favorites,
      }),
    [search, category, playerFilter, sortBy, favoritesOnly, favorites]
  );

  const featuredGames = useMemo(() => GAME_CATALOG.filter((g) => g.featured).slice(0, 4), []);
  const popularGames = useMemo(
    () => [...GAME_CATALOG].sort((a, b) => b.popularity - a.popularity).slice(0, 4),
    []
  );
  const recentGames = useMemo(
    () => recentIds.map((id) => getGameById(id)).filter((g): g is GameDefinition => Boolean(g)),
    [recentIds]
  );

  const currentRoomGame = room ? getGameById(room.gameId) : undefined;

  const renderGameCard = (game: GameDefinition) => {
    const isFav = favorites.includes(game.id);
    return (
      <article
        key={game.id}
        className="nx-card"
        style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}
      >
        <div style={{ position: 'relative' }}>
          <GameCoverArt game={game} />
          <button
            type="button"
            aria-label="Favorite"
            onClick={() => toggleFavorite(game.id)}
            style={{
              position: 'absolute',
              top: 10,
              right: 10,
              width: 32,
              height: 32,
              borderRadius: 10,
              background: 'rgba(7,9,19,0.72)',
              border: '1px solid rgba(255,255,255,0.18)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <Star size={16} fill={isFav ? '#fbbf24' : 'none'} color={isFav ? '#fbbf24' : '#cbd5e1'} />
          </button>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <h3 style={{ fontSize: '1.05rem' }}>{game.title}</h3>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <span className="nx-pill" style={{ fontSize: '0.68rem', background: game.renderDimension === '3D' ? 'rgba(34,211,238,0.18)' : undefined, color: game.renderDimension === '3D' ? '#22d3ee' : undefined }}>
              {game.renderDimension}
            </span>
            <span className="nx-pill" style={{ fontSize: '0.7rem' }}>
              {CATEGORY_LABELS[game.category][lang]}
            </span>
          </div>
        </div>

        <p style={{ fontSize: '0.84rem', color: 'var(--nx-text-muted)', margin: 0, lineHeight: 1.45, flex: 1 }}>
          {game.shortDescription[lang]}
        </p>

        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: '0.75rem', color: '#cbd5e1' }}>
          <span>
            <Users size={13} style={{ verticalAlign: 'middle', marginRight: 4 }} />
            {game.minPlayers}-{game.maxPlayers} {t(lang, 'playersLabel')}
          </span>
          <span>· {game.estimatedDurationMin} {t(lang, 'minDuration')}</span>
          <span>
            · {game.sensors.accelerometer || game.sensors.gyroscope ? t(lang, 'sensorsSupported') : t(lang, 'touchSupported')}
          </span>
        </div>

        <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
          <button type="button" className="nx-btn" style={{ flex: 1, padding: '8px 10px' }} onClick={() => setDetailGame(game)}>
            <Info size={15} />
            {t(lang, 'infoBtn')}
          </button>
          <button
            type="button"
            className="nx-btn nx-btn-primary"
            style={{ flex: 1, padding: '8px 10px' }}
            onClick={() => createRoomForGame(game.id)}
          >
            <Play size={15} />
            {t(lang, 'playBtn')}
          </button>
        </div>
      </article>
    );
  };

  return (
    <div
      className="nx-shell"
      onClick={() => {
        audioManager.unlock();
        if (view !== 'room' || room?.phase === 'lobby') audioManager.startMenuMusic();
      }}
    >
      <header className="nx-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <button
            type="button"
            onClick={() => setView('home')}
            style={{ background: 'transparent', padding: 0, textAlign: 'left' }}
          >
            <NexoraLogo compact={embedded} />
          </button>

          {!embedded && (
            <nav style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className={`nx-btn ${view === 'home' ? 'nx-btn-primary' : ''}`}
                style={{ padding: '7px 14px' }}
                onClick={() => setView('home')}
              >
                {t(lang, 'backToHome')}
              </button>
              <button
                type="button"
                className={`nx-btn ${view === 'catalog' ? 'nx-btn-primary' : ''}`}
                style={{ padding: '7px 14px' }}
                onClick={() => setView('catalog')}
              >
                {t(lang, 'backToCatalog')} (30)
              </button>
              {room && (
                <button
                  type="button"
                  className={`nx-btn ${view === 'room' ? 'nx-btn-cyan' : ''}`}
                  style={{ padding: '7px 14px' }}
                  onClick={() => setView('room')}
                >
                  {t(lang, 'roomCodeLabel')}: {room.code}
                </button>
              )}
            </nav>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span
            className="nx-pill"
            style={{
              background: status === 'connected' ? 'rgba(16,185,129,0.16)' : 'rgba(244,63,94,0.18)',
              borderColor: status === 'connected' ? '#10b981' : '#f43f5e',
              color: status === 'connected' ? '#6ee7b7' : '#fda4af',
            }}
          >
            {status === 'connected' ? <Wifi size={14} /> : <WifiOff size={14} />}
            {status === 'connected'
              ? peerReadyCode && wssReadyCode
                ? `${t(lang, 'connectionOnline')} · P2P + WSS (${peerReadyCode})`
                : wssReadyCode
                ? `${t(lang, 'connectionOnline')} · WSS (${wssReadyCode})`
                : peerReadyCode
                ? `${t(lang, 'connectionOnline')} · P2P (${peerReadyCode})`
                : t(lang, 'connectionOnline')
              : t(lang, 'connectionOffline')}
          </span>

          {!embedded && (
            <a href="#/simulator" className="nx-btn" style={{ textDecoration: 'none', padding: '7px 12px' }}>
              <MonitorPlay size={16} />
              {t(lang, 'openSimulator')}
            </a>
          )}

          <button type="button" className="nx-btn nx-btn-mp" style={{ padding: '7px 13px' }} onClick={() => setDonateOpen(true)}>
            <HeartHandshake size={16} />
            {embedded ? t(lang, 'donateActionSmall') : t(lang, 'donateBtn')}
          </button>

          <button
            type="button"
            className="nx-btn"
            style={{ padding: 8 }}
            aria-label={t(lang, 'settingsTitle')}
            onClick={() => setSettingsOpen(true)}
          >
            <Settings size={17} />
          </button>
        </div>
      </header>

      {errorBanner && (
        <div
          role="alert"
          style={{
            background: '#be123c',
            color: '#fff',
            padding: '10px 24px',
            textAlign: 'center',
            fontWeight: 600,
          }}
        >
          {errorBanner}
        </div>
      )}

      <main className="nx-main">
        {view === 'home' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 34 }}>
            <section
              className="nx-card"
              style={{
                padding: '32px 30px',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))',
                gap: 24,
                alignItems: 'center',
                background:
                  'linear-gradient(135deg, rgba(19, 27, 62, 0.94) 0%, rgba(36, 17, 68, 0.88) 100%)',
              }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <span className="nx-pill" style={{ alignSelf: 'flex-start' }}>
                  <Sparkles size={14} />
                  {t(lang, 'welcomeBadge')}
                </span>
                <h1 style={{ fontSize: 'clamp(1.65rem, 3vw, 2.5rem)', lineHeight: 1.12 }}>
                  {t(lang, 'welcomeTitle')}
                </h1>
                <p style={{ color: 'var(--nx-text-muted)', fontSize: '1rem', lineHeight: 1.55, margin: 0 }}>
                  {t(lang, 'welcomeSubtitle')}
                </p>
                <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginTop: 6 }}>
                  <button
                    type="button"
                    className="nx-btn nx-btn-primary"
                    onClick={() => createRoomForGame('party-racing')}
                  >
                    <QrCode size={18} />
                    {t(lang, 'createRoom')}
                  </button>
                  <button type="button" className="nx-btn" onClick={() => setView('catalog')}>
                    <Gamepad2 size={18} />
                    {t(lang, 'browseCatalog')}
                  </button>
                </div>
              </div>

              <div className="nx-card" style={{ padding: 20, background: 'rgba(7,9,19,0.55)' }}>
                <div style={{ fontWeight: 700, marginBottom: 12, color: '#22d3ee' }}>
                  {t(lang, 'categoriesTitle')}
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  {(Object.keys(CATEGORY_LABELS) as GameCategory[]).map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      className="nx-btn"
                      style={{ padding: '8px 12px', fontSize: '0.84rem' }}
                      onClick={() => {
                        setCategory(cat);
                        setView('catalog');
                      }}
                    >
                      {CATEGORY_LABELS[cat][lang]}
                    </button>
                  ))}
                </div>
              </div>
            </section>

            <section>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                <h2 style={{ fontSize: '1.35rem' }}>{t(lang, 'featuredGames')}</h2>
                <button type="button" className="nx-btn" onClick={() => setView('catalog')}>
                  {t(lang, 'browseCatalog')} →
                </button>
              </div>
              <div className="nx-grid-games">{featuredGames.map(renderGameCard)}</div>
            </section>

            <section>
              <h2 style={{ fontSize: '1.35rem', marginBottom: 14 }}>{t(lang, 'popularGames')}</h2>
              <div className="nx-grid-games">{popularGames.map(renderGameCard)}</div>
            </section>

            {recentGames.length > 0 && (
              <section>
                <h2 style={{ fontSize: '1.35rem', marginBottom: 14 }}>{t(lang, 'recentGames')}</h2>
                <div className="nx-grid-games">{recentGames.map(renderGameCard)}</div>
              </section>
            )}
          </div>
        )}

        {view === 'catalog' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            <div className="nx-card" style={{ padding: 16, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
              <div style={{ position: 'relative', flex: '1 1 240px' }}>
                <Search size={16} style={{ position: 'absolute', left: 12, top: 12, color: '#94a3b8' }} />
                <input
                  type="search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder={t(lang, 'searchPlaceholder')}
                  style={{
                    width: '100%',
                    padding: '9px 12px 9px 36px',
                    borderRadius: 10,
                    background: '#080d1e',
                    border: '1px solid rgba(255,255,255,0.16)',
                    color: '#ffffff',
                  }}
                />
              </div>

              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as GameCategory | 'all')}
                style={{ padding: '9px 12px', borderRadius: 10, background: '#080d1e', color: '#fff', border: '1px solid rgba(255,255,255,0.16)' }}
              >
                <option value="all">{t(lang, 'allCategories')}</option>
                {(Object.keys(CATEGORY_LABELS) as GameCategory[]).map((c) => (
                  <option key={c} value={c}>
                    {CATEGORY_LABELS[c][lang]}
                  </option>
                ))}
              </select>

              <select
                value={String(playerFilter)}
                onChange={(e) => setPlayerFilter(e.target.value === 'all' ? 'all' : Number(e.target.value))}
                style={{ padding: '9px 12px', borderRadius: 10, background: '#080d1e', color: '#fff', border: '1px solid rgba(255,255,255,0.16)' }}
              >
                <option value="all">{t(lang, 'filterPlayers')}: {t(lang, 'anyPlayers')}</option>
                {[1, 2, 3, 4].map((n) => (
                  <option key={n} value={n}>
                    {n} {t(lang, 'playersLabel')}
                  </option>
                ))}
              </select>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'popularity' | 'alpha' | 'number')}
                style={{ padding: '9px 12px', borderRadius: 10, background: '#080d1e', color: '#fff', border: '1px solid rgba(255,255,255,0.16)' }}
              >
                <option value="popularity">{t(lang, 'sortBy')}: {t(lang, 'sortPopularity')}</option>
                <option value="alpha">{t(lang, 'sortBy')}: {t(lang, 'sortAlpha')}</option>
                <option value="number">#01 - #30</option>
              </select>

              <button
                type="button"
                className={`nx-btn ${favoritesOnly ? 'nx-btn-primary' : ''}`}
                style={{ padding: '8px 12px' }}
                onClick={() => setFavoritesOnly(!favoritesOnly)}
              >
                <Star size={15} fill={favoritesOnly ? '#fbbf24' : 'none'} />
                {t(lang, 'favoritesOnly')}
              </button>
            </div>

            <div className="nx-grid-games">{filteredCatalog.map(renderGameCard)}</div>
          </div>
        )}

        {view === 'room' && room && (
          <div>
            {room.phase === 'lobby' && (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 24 }}>
                <section className="nx-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 18 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
                    <div>
                      <span className="nx-pill">{t(lang, 'lobbyTitle')}</span>
                      <h1 style={{ fontSize: '1.8rem', marginTop: 8 }}>{currentRoomGame?.title ?? room.gameId}</h1>
                    </div>
                    <button
                      type="button"
                      className="nx-btn nx-btn-danger"
                      onClick={() => send({ type: 'host_close_room' })}
                    >
                      {t(lang, 'closeRoom')}
                    </button>
                  </div>

                  <div style={{ display: 'flex', gap: 18, alignItems: 'center', flexWrap: 'wrap' }}>
                    <div style={{ background: '#ffffff', padding: 12, borderRadius: 16 }}>
                      {qrDataUrl ? (
                        <img src={qrDataUrl} alt="QR Join" width={180} height={180} />
                      ) : (
                        <div style={{ width: 180, height: 180, background: '#cbd5e1' }} />
                      )}
                    </div>

                    <div style={{ flex: 1, minWidth: 200, display: 'flex', flexDirection: 'column', gap: 10 }}>
                      <div style={{ fontSize: '0.84rem', color: 'var(--nx-text-muted)' }}>
                        {t(lang, 'roomCodeLabel')}
                      </div>
                      <div
                        className="font-display"
                        style={{
                          fontSize: '2.6rem',
                          fontWeight: 800,
                          letterSpacing: '0.16em',
                          color: '#22d3ee',
                        }}
                      >
                        {room.code}
                      </div>
                      <div style={{ fontSize: '0.84rem', color: 'var(--nx-text-muted)' }}>
                        {t(lang, 'scanQrLabel')}
                        <div style={{ color: '#e2e8f0', fontWeight: 600, wordBreak: 'break-all', marginTop: 4 }}>
                          {joinUrl}
                        </div>
                      </div>
                      <button
                        type="button"
                        className="nx-btn"
                        style={{ alignSelf: 'flex-start' }}
                        onClick={() => {
                          void navigator.clipboard?.writeText(joinUrl);
                          setCopiedLink(true);
                          setTimeout(() => setCopiedLink(false), 1800);
                        }}
                      >
                        {copiedLink ? <Check size={15} color="#10b981" /> : <Copy size={15} />}
                        {copiedLink ? t(lang, 'copied') : t(lang, 'copyJoinLink')}
                      </button>
                    </div>
                  </div>

                  <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 6 }}>
                    <label htmlFor="nx-change-game" style={{ fontSize: '0.86rem', color: 'var(--nx-text-muted)' }}>
                      {t(lang, 'changeGame')}:
                    </label>
                    <select
                      id="nx-change-game"
                      value={room.gameId}
                      onChange={(e) => send({ type: 'host_change_game', gameId: e.target.value })}
                      style={{
                        flex: 1,
                        padding: '9px 12px',
                        borderRadius: 10,
                        background: '#080d1e',
                        color: '#ffffff',
                        border: '1px solid rgba(255,255,255,0.2)',
                      }}
                    >
                      {GAME_CATALOG.map((g) => (
                        <option key={g.id} value={g.id}>
                          #{String(g.number).padStart(2, '0')} {g.title}
                        </option>
                      ))}
                    </select>
                  </div>
                </section>

                <section className="nx-card" style={{ padding: 24, display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <h2 style={{ fontSize: '1.25rem' }}>
                      {t(lang, 'connectedPlayers')} ({room.players.length}/{room.maxPlayers})
                    </h2>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10, flex: 1 }}>
                    {Array.from({ length: room.maxPlayers }).map((_, idx) => {
                      const p = room.players[idx];
                      if (!p) {
                        return (
                          <div
                            key={idx}
                            style={{
                              padding: '14px 16px',
                              borderRadius: 14,
                              border: '1px dashed rgba(255,255,255,0.16)',
                              color: '#64748b',
                            }}
                          >
                            #{idx + 1} · {t(lang, 'emptySlot')}
                          </div>
                        );
                      }
                      return (
                        <div
                          key={p.id}
                          className="nx-card"
                          style={{
                            padding: '12px 16px',
                            borderColor: p.colorHex,
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 10,
                          }}
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                            <span
                              style={{
                                width: 16,
                                height: 16,
                                borderRadius: '50%',
                                background: p.colorHex,
                                boxShadow: `0 0 12px ${p.colorHex}`,
                              }}
                            />
                            <div>
                              <div style={{ fontWeight: 700 }}>{p.name}</div>
                              <div style={{ fontSize: '0.74rem', color: 'var(--nx-text-muted)' }}>
                                {p.deviceStatus} · {p.latencyMs}ms {p.ready ? '· READY' : ''}
                              </div>
                            </div>
                          </div>
                          <button
                            type="button"
                            className="nx-btn nx-btn-danger"
                            style={{ padding: '6px 10px', fontSize: '0.78rem' }}
                            onClick={() => send({ type: 'host_kick_player', playerId: p.id })}
                            aria-label={t(lang, 'kickPlayer')}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  <button
                    type="button"
                    disabled={room.players.length < 1}
                    className="nx-btn nx-btn-primary"
                    style={{ padding: 15, fontSize: '1.08rem' }}
                    onClick={() => send({ type: 'host_start_game' })}
                  >
                    <Play size={18} />
                    {room.players.length < 1 ? t(lang, 'needPlayersHint') : t(lang, 'startGame')}
                  </button>
                </section>
              </div>
            )}

            {room.phase === 'playing' && snapshot && (
              <HostGameStage
                room={room}
                snapshot={snapshot}
                lang={lang}
                onReturnLobby={() => send({ type: 'host_return_lobby' })}
                onRestart={() => send({ type: 'host_rematch' })}
                onTogglePause={() => send({ type: 'host_toggle_pause' })}
              />
            )}

            {room.phase === 'results' && results && (
              <section className="nx-card" style={{ padding: 28, display: 'flex', flexDirection: 'column', gap: 20 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
                  <div>
                    <span className="nx-pill">
                      <Crown size={14} />
                      {results.isCoopVictory ? t(lang, 'coopVictory') : t(lang, 'resultsTitle')}
                    </span>
                    <h1 style={{ fontSize: '1.9rem', marginTop: 8 }}>{results.summaryText[lang]}</h1>
                  </div>
                  <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                    <button type="button" className="nx-btn nx-btn-primary" onClick={() => send({ type: 'host_rematch' })}>
                      <RotateCcw size={16} />
                      {t(lang, 'rematch')}
                    </button>
                    <button type="button" className="nx-btn" onClick={() => send({ type: 'host_return_lobby' })}>
                      {t(lang, 'returnLobby')}
                    </button>
                    <button type="button" className="nx-btn" onClick={() => setView('catalog')}>
                      {t(lang, 'backToCatalog')}
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {results.rankings.map((r) => (
                    <div
                      key={r.playerId}
                      className="nx-card"
                      style={{
                        padding: '14px 18px',
                        borderColor: r.isWinner ? '#fbbf24' : r.colorHex,
                        display: 'grid',
                        gridTemplateColumns: 'auto 1fr repeat(4, auto)',
                        alignItems: 'center',
                        gap: 18,
                      }}
                    >
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: r.isWinner ? '#fbbf24' : '#94a3b8' }}>
                        #{r.rank}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <span style={{ width: 14, height: 14, borderRadius: '50%', background: r.colorHex }} />
                        <strong>{r.playerName}</strong>
                        {r.isWinner && <span className="nx-pill">{t(lang, 'winnerBadge')}</span>}
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--nx-text-muted)' }}>
                        {t(lang, 'accuracy')}: <strong>{r.accuracyPct}%</strong>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--nx-text-muted)' }}>
                        {t(lang, 'objectives')}: <strong>{r.objectivesCompleted}</strong>
                      </div>
                      <div style={{ fontSize: '0.82rem', color: 'var(--nx-text-muted)' }}>
                        {t(lang, 'penalties')}: <strong>{r.penalties}</strong>
                      </div>
                      <div style={{ fontSize: '1.25rem', fontWeight: 800, color: '#22d3ee' }}>{r.totalScore} pts</div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </div>
        )}
      </main>

      {/* Game Detail Sheet */}
      <NativeDialog
        open={Boolean(detailGame)}
        onClose={() => setDetailGame(null)}
        labelledBy="nx-game-detail-title"
        maxWidth={640}
      >
        {detailGame && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="nx-pill">{CATEGORY_LABELS[detailGame.category][lang]}</span>
              <button type="button" className="nx-btn" onClick={() => setDetailGame(null)} style={{ padding: 7 }}>
                <X size={18} />
              </button>
            </div>
            <GameCoverArt game={detailGame} height={175} />
            <h1 id="nx-game-detail-title" style={{ fontSize: '1.65rem' }}>
              {detailGame.title}
            </h1>
            <p style={{ color: 'var(--nx-text-muted)', margin: 0, lineHeight: 1.55 }}>
              {detailGame.fullDescription[lang]}
            </p>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
              <div className="nx-card" style={{ padding: 12 }}>
                <strong style={{ fontSize: '0.82rem', color: '#22d3ee' }}>{t(lang, 'howToPlay')}</strong>
                <p style={{ fontSize: '0.86rem', margin: '6px 0 0' }}>{detailGame.howToPlay[lang]}</p>
              </div>
              <div className="nx-card" style={{ padding: 12 }}>
                <strong style={{ fontSize: '0.82rem', color: '#a855f7' }}>{t(lang, 'rules')}</strong>
                <p style={{ fontSize: '0.86rem', margin: '6px 0 0' }}>{detailGame.rules[lang]}</p>
              </div>
            </div>
            <div className="nx-card" style={{ padding: 12 }}>
              <strong style={{ fontSize: '0.82rem', color: '#34d399' }}>{t(lang, 'controls')}</strong>
              <p style={{ fontSize: '0.86rem', margin: '6px 0 0' }}>{detailGame.controlsSummary[lang]}</p>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {detailGame.modes.map((m) => (
                <span key={m} className="nx-pill">
                  {MODE_LABELS[m][lang]}
                </span>
              ))}
              <span className="nx-pill">
                {detailGame.minPlayers}-{detailGame.maxPlayers} {t(lang, 'playersLabel')} · {detailGame.estimatedDurationMin} {t(lang, 'minDuration')}
              </span>
            </div>
            <button
              type="button"
              className="nx-btn nx-btn-primary"
              style={{ padding: 14, fontSize: '1.04rem', marginTop: 4 }}
              onClick={() => createRoomForGame(detailGame.id)}
            >
              <Play size={18} />
              {t(lang, 'createMatchRoom')}
            </button>
          </div>
        )}
      </NativeDialog>

      <MercadoPagoModal open={donateOpen} onClose={() => setDonateOpen(false)} lang={lang} />
      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} settings={settings} onChange={onSettingsChange} />
    </div>
  );
}
