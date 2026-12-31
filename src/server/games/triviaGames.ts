import { BaseGameSession, type GameRuntimeCallbacks } from '../game-engine.js';
import type { RoomRuntime } from '../room-manager.js';
import type { ControllerInputPayload } from '../../shared/protocol.js';
import type { ControllerPromptState, LocalizedText } from '../../shared/types.js';

interface TriviaQuestion {
  q: LocalizedText;
  options: [string, string, string, string];
  correctIdx: number;
  tag: LocalizedText;
}

const GENERAL_QUESTIONS: TriviaQuestion[] = [
  {
    q: { es: '¿Cuál es el planeta más cercano al Sol?', en: 'Which planet is closest to the Sun?' },
    options: ['Venus', 'Mercurio / Mercury', 'Marte / Mars', 'Júpiter'],
    correctIdx: 1,
    tag: { es: 'Astronomía', en: 'Astronomy' },
  },
  {
    q: { es: '¿En qué año llegó el ser humano a la Luna por primera vez?', en: 'In what year did humans first land on the Moon?' },
    options: ['1965', '1969', '1972', '1959'],
    correctIdx: 1,
    tag: { es: 'Historia', en: 'History' },
  },
  {
    q: { es: '¿Cuál es el elemento químico con símbolo Au?', en: 'Which chemical element has the symbol Au?' },
    options: ['Plata / Silver', 'Argón / Argon', 'Oro / Gold', 'Aluminio'],
    correctIdx: 2,
    tag: { es: 'Ciencia', en: 'Science' },
  },
  {
    q: { es: '¿Qué océano es el más grande de la Tierra?', en: 'Which ocean is the largest on Earth?' },
    options: ['Atlántico', 'Índico', 'Pacífico / Pacific', 'Ártico'],
    correctIdx: 2,
    tag: { es: 'Geografía', en: 'Geography' },
  },
  {
    q: { es: '¿Cuántos bits conforman un byte?', en: 'How many bits make up one byte?' },
    options: ['4', '8', '16', '32'],
    correctIdx: 1,
    tag: { es: 'Tecnología', en: 'Tech' },
  },
  {
    q: { es: '¿Qué país tiene la mayor cantidad de husos horarios (contando territorios)?', en: 'Which country spans the most time zones (including territories)?' },
    options: ['Rusia / Russia', 'Estados Unidos / USA', 'Francia / France', 'Canadá'],
    correctIdx: 2,
    tag: { es: 'Geografía', en: 'Geography' },
  },
  {
    q: { es: '¿Cuál es el órgano más grande del cuerpo humano?', en: 'What is the largest organ of the human body?' },
    options: ['Hígado / Liver', 'Piel / Skin', 'Pulmón / Lung', 'Cerebro / Brain'],
    correctIdx: 1,
    tag: { es: 'Biología', en: 'Biology' },
  },
  {
    q: { es: '¿Quién pintó "La noche estrellada"?', en: 'Who painted "The Starry Night"?' },
    options: ['Claude Monet', 'Pablo Picasso', 'Vincent van Gogh', 'Salvador Dalí'],
    correctIdx: 2,
    tag: { es: 'Arte', en: 'Art' },
  },
  {
    q: { es: '¿Aproximadamente cuántos km/s viaja la luz en el vacío?', en: 'Approximately how fast does light travel in a vacuum?' },
    options: ['30,000 km/s', '150,000 km/s', '300,000 km/s', '1,000,000 km/s'],
    correctIdx: 2,
    tag: { es: 'Física', en: 'Physics' },
  },
  {
    q: { es: '¿Cuál es la capital de Australia?', en: 'What is the capital city of Australia?' },
    options: ['Sídney', 'Melbourne', 'Canberra', 'Brisbane'],
    correctIdx: 2,
    tag: { es: 'Geografía', en: 'Geography' },
  },
];

const MOVIE_QUESTIONS: TriviaQuestion[] = [
  {
    q: { es: '¿Qué estudio creó "El viaje de Chihiro"?', en: 'Which studio created "Spirited Away"?' },
    options: ['Pixar', 'Studio Ghibli', 'DreamWorks', 'Kyoto Animation'],
    correctIdx: 1,
    tag: { es: 'Animación', en: 'Animation' },
  },
  {
    q: { es: '¿Quién dirigió "Inception" e "Interstellar"?', en: 'Who directed "Inception" and "Interstellar"?' },
    options: ['Denis Villeneuve', 'Ridley Scott', 'Christopher Nolan', 'James Cameron'],
    correctIdx: 2,
    tag: { es: 'Dirección', en: 'Directing' },
  },
  {
    q: { es: '¿Qué película animada ganó el primer Oscar a Mejor Película de Animación?', en: 'Which film won the first Academy Award for Best Animated Feature?' },
    options: ['Toy Story', 'Shrek', 'Monsters, Inc.', 'Buscando a Nemo'],
    correctIdx: 1,
    tag: { es: 'Premios', en: 'Awards' },
  },
  {
    q: { es: '¿Cómo se llama el planeta desértico de "Dune"?', en: 'What is the desert planet called in "Dune"?' },
    options: ['Tatooine', 'Arrakis', 'Krypton', 'Pandora'],
    correctIdx: 1,
    tag: { es: 'Sci-Fi', en: 'Sci-Fi' },
  },
  {
    q: { es: '¿Qué compositor creó las bandas sonoras de "Star Wars" y "Jurassic Park"?', en: 'Which composer scored both "Star Wars" and "Jurassic Park"?' },
    options: ['Hans Zimmer', 'Ennio Morricone', 'John Williams', 'Howard Shore'],
    correctIdx: 2,
    tag: { es: 'Música de cine', en: 'Film Score' },
  },
  {
    q: { es: '¿Cuál fue el primer largometraje animado por computadora de Pixar?', en: 'What was Pixar’s first full-length computer-animated film?' },
    options: ['Bichos / A Bug’s Life', 'Toy Story', 'Cars', 'Wall-E'],
    correctIdx: 1,
    tag: { es: 'Animación', en: 'Animation' },
  },
  {
    q: { es: '¿En qué película un Delorean viaja a 88 millas por hora?', en: 'In which movie does a DeLorean hit 88 miles per hour?' },
    options: ['Blade Runner', 'Volver al Futuro / Back to the Future', 'The Matrix', 'Tron'],
    correctIdx: 1,
    tag: { es: 'Clásicos', en: 'Classics' },
  },
  {
    q: { es: '¿Qué película surcoreana ganó el Oscar a Mejor Película en 2020?', en: 'Which South Korean film won Best Picture at the 2020 Oscars?' },
    options: ['Oldboy', 'Minari', 'Parásitos / Parasite', 'Train to Busan'],
    correctIdx: 2,
    tag: { es: 'Cine Internacional', en: 'World Cinema' },
  },
];

function shuffle<T>(arr: T[]): T[] {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export class MultipleChoiceTriviaGame extends BaseGameSession {
  private questions: TriviaQuestion[] = [];
  private answers = new Map<string, { optionIdx: number; responseMs: number }>();
  private roundStartedAt = 0;
  private revealTimer = 0;
  private showingReveal = false;

  constructor(
    gameId: 'quiz-battle' | 'movie-challenge',
    room: RoomRuntime,
    callbacks: GameRuntimeCallbacks
  ) {
    super(gameId, room, callbacks, 100);
    const pool = gameId === 'movie-challenge' ? MOVIE_QUESTIONS : GENERAL_QUESTIONS;
    this.questions = shuffle(pool).slice(0, 8);
    this.maxRounds = this.questions.length;
    this.timeRemainingSec = 12;
  }

  protected onStart(): void {
    this.roundStartedAt = Date.now();
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (this.showingReveal || input.kind !== 'answer') return;
    if (this.answers.has(playerId)) return;
    const optionIdx = Number(input.optionId);
    if (!Number.isInteger(optionIdx) || optionIdx < 0 || optionIdx > 3) return;
    this.answers.set(playerId, {
      optionIdx,
      responseMs: Date.now() - this.roundStartedAt,
    });
    this.callbacks.sendHaptic(playerId, 'tap');
  }

  protected onTick(dt: number): void {
    if (this.showingReveal) {
      this.revealTimer -= dt;
      if (this.revealTimer <= 0) {
        if (this.round >= this.maxRounds) {
          this.endGame({
            es: '¡Trivia completada!',
            en: 'Trivia match complete!',
          });
          return;
        }
        this.round += 1;
        this.answers.clear();
        this.showingReveal = false;
        this.timeRemainingSec = 12;
        this.roundStartedAt = Date.now();
      }
      return;
    }

    this.timeRemainingSec -= dt;
    const allAnswered = this.getPlayerIds().every((id) => this.answers.has(id));
    if (allAnswered || this.timeRemainingSec <= 0) {
      this.resolveRound();
    }
  }

  private resolveRound(): void {
    this.showingReveal = true;
    this.revealTimer = 2.6;
    const current = this.questions[this.round - 1];
    for (const pid of this.getPlayerIds()) {
      const ans = this.answers.get(pid);
      if (!ans) {
        this.room.scores.recordAttempt(pid, false, 0, 12000);
      } else if (ans.optionIdx === current.correctIdx) {
        const speedBonus = Math.max(0, Math.round((12000 - ans.responseMs) / 170));
        this.room.scores.recordAttempt(pid, true, 80 + speedBonus, ans.responseMs);
        this.callbacks.sendHaptic(pid, 'score');
      } else {
        this.room.scores.recordAttempt(pid, false, -20, ans.responseMs);
        this.callbacks.sendHaptic(pid, 'error');
      }
    }
    this.callbacks.broadcastSfx('score');
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const current = this.questions[this.round - 1];
    const prompts: Record<string, ControllerPromptState> = {};
    const optColors = ['#22d3ee', '#a855f7', '#f59e0b', '#f43f5e'];
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'trivia_options',
        locked: this.showingReveal || this.answers.has(pid),
        roundKey: `${this.round}`,
        options: current.options.map((label, i) => ({
          id: String(i),
          label,
          color: optColors[i],
        })),
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    const current = this.questions[this.round - 1];
    return {
      question: current.q,
      tag: current.tag,
      options: current.options,
      showingReveal: this.showingReveal,
      correctIdx: this.showingReveal ? current.correctIdx : null,
      answeredIds: Array.from(this.answers.keys()),
    };
  }
}

interface TFStatement {
  text: LocalizedText;
  isTrue: boolean;
}

const TF_STATEMENTS: TFStatement[] = [
  { text: { es: 'Los pulpos tienen tres corazones.', en: 'Octopuses have three hearts.' }, isTrue: true },
  { text: { es: 'La Gran Muralla China se ve a simple vista desde la Luna.', en: 'The Great Wall of China is visible to the naked eye from the Moon.' }, isTrue: false },
  { text: { es: 'Un día en Venus dura más que un año en Venus.', en: 'A day on Venus is longer than a year on Venus.' }, isTrue: true },
  { text: { es: 'Los murciélagos son completamente ciegos.', en: 'Bats are completely blind.' }, isTrue: false },
  { text: { es: 'La miel natural prácticamente nunca caduca.', en: 'Natural honey practically never spoils.' }, isTrue: true },
  { text: { es: 'El sonido viaja más rápido en el aire que en el agua.', en: 'Sound travels faster in air than in water.' }, isTrue: false },
  { text: { es: 'Los plátanos son botánicamente bayas.', en: 'Bananas are botanically classified as berries.' }, isTrue: true },
  { text: { es: 'El monte Everest es la montaña más alta desde su base submarina hasta la cima.', en: 'Mount Everest is the tallest mountain measured from underwater base to peak.' }, isTrue: false },
  { text: { es: 'En JavaScript, typeof null devuelve "object".', en: 'In JavaScript, typeof null returns "object".' }, isTrue: true },
  { text: { es: 'Los tiburones existen desde antes que los árboles.', en: 'Sharks existed before trees.' }, isTrue: true },
];

export class TrueOrFalseGame extends BaseGameSession {
  private statements = shuffle(TF_STATEMENTS).slice(0, 10);
  private answers = new Map<string, { choice: boolean; responseMs: number }>();
  private streaks = new Map<string, number>();
  private roundStartedAt = 0;
  private showingReveal = false;
  private revealTimer = 0;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('true-or-false', room, callbacks, 100);
    this.maxRounds = this.statements.length;
    this.timeRemainingSec = 8;
  }

  protected onStart(): void {
    this.roundStartedAt = Date.now();
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (this.showingReveal || input.kind !== 'answer' || this.answers.has(playerId)) return;
    if (input.optionId !== 'true' && input.optionId !== 'false') return;
    this.answers.set(playerId, {
      choice: input.optionId === 'true',
      responseMs: Date.now() - this.roundStartedAt,
    });
    this.callbacks.sendHaptic(playerId, 'tap');
  }

  protected onTick(dt: number): void {
    if (this.showingReveal) {
      this.revealTimer -= dt;
      if (this.revealTimer <= 0) {
        if (this.round >= this.maxRounds) {
          this.endGame({ es: '¡Verdadero o Falso finalizado!', en: 'True or False complete!' });
          return;
        }
        this.round += 1;
        this.answers.clear();
        this.showingReveal = false;
        this.timeRemainingSec = 8;
        this.roundStartedAt = Date.now();
      }
      return;
    }

    this.timeRemainingSec -= dt;
    if (this.getPlayerIds().every((id) => this.answers.has(id)) || this.timeRemainingSec <= 0) {
      this.showingReveal = true;
      this.revealTimer = 2.0;
      const cur = this.statements[this.round - 1];
      for (const pid of this.getPlayerIds()) {
        const ans = this.answers.get(pid);
        if (ans && ans.choice === cur.isTrue) {
          const nextStreak = (this.streaks.get(pid) ?? 0) + 1;
          this.streaks.set(pid, nextStreak);
          const pts = 60 + Math.min(3, nextStreak) * 20 + Math.max(0, Math.round((8000 - ans.responseMs) / 200));
          this.room.scores.recordAttempt(pid, true, pts, ans.responseMs);
          this.callbacks.sendHaptic(pid, 'score');
        } else {
          this.streaks.set(pid, 0);
          this.room.scores.recordAttempt(pid, false, ans ? -15 : 0, ans?.responseMs ?? 8000);
          this.callbacks.sendHaptic(pid, 'error');
        }
      }
      this.callbacks.broadcastSfx('score');
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'true_false',
        locked: this.showingReveal || this.answers.has(pid),
        roundKey: `${this.round}`,
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    const cur = this.statements[this.round - 1];
    return {
      statement: cur.text,
      showingReveal: this.showingReveal,
      correctAnswer: this.showingReveal ? cur.isTrue : null,
      answeredIds: Array.from(this.answers.keys()),
    };
  }
}

interface WordEntry {
  word: string;
  clues: LocalizedText[];
}

const WORD_BANK: WordEntry[] = [
  {
    word: 'VOLCAN',
    clues: [
      { es: 'Accidente geográfico conectado al manto terrestre.', en: 'Geological formation connected to Earth’s mantle.' },
      { es: 'Puede entrar en erupción expulsando magma y ceniza.', en: 'Can erupt expelling magma and volcanic ash.' },
      { es: 'En español termina en N y suena como "volcano".', en: 'Spanish word for volcano (6 letters).' },
    ],
  },
  {
    word: 'ORBITA',
    clues: [
      { es: 'Trayectoria curva alrededor de un astro.', en: 'Curved path around a celestial body.' },
      { es: 'La Luna describe una alrededor de la Tierra.', en: 'The Moon follows one around Earth.' },
      { es: 'Tiene 6 letras y empieza con O (en español).', en: 'Spanish word for orbit (6 letters, starts with O).' },
    ],
  },
  {
    word: 'BRUJULA',
    clues: [
      { es: 'Instrumento histórico de navegación.', en: 'Historic navigation instrument.' },
      { es: 'Su aguja imantada señala hacia el norte.', en: 'Its magnetized needle points north.' },
      { es: 'En español tiene 7 letras y empieza con B.', en: 'Spanish word for compass (7 letters, starts with B).' },
    ],
  },
  {
    word: 'PRISMA',
    clues: [
      { es: 'Objeto óptico transparente con caras planas.', en: 'Transparent optical object with flat faces.' },
      { es: 'Descompone la luz blanca en un arcoíris.', en: 'Splits white light into a rainbow spectrum.' },
      { es: '6 letras, empieza por P.', en: '6 letters, starts with P (Spanish/similar to prism).' },
    ],
  },
  {
    word: 'SATELITE',
    clues: [
      { es: 'Objeto que gira alrededor de un planeta.', en: 'Object orbiting a planet.' },
      { es: 'Los artificiales permiten GPS y telecomunicaciones.', en: 'Artificial ones enable GPS and telecoms.' },
      { es: '8 letras, empieza con S (en español).', en: 'Spanish word for satellite (8 letters).' },
    ],
  },
  {
    word: 'DINAMO',
    clues: [
      { es: 'Dispositivo electromagnético clásico.', en: 'Classic electromagnetic device.' },
      { es: 'Convierte energía mecánica en corriente eléctrica.', en: 'Converts mechanical rotation into electricity.' },
      { es: '6 letras, empieza con D.', en: '6 letters, starts with D (dynamo in Spanish).' },
    ],
  },
];

function normalizeText(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .trim()
    .toUpperCase();
}

export class GuessTheWordGame extends BaseGameSession {
  private entries = shuffle(WORD_BANK).slice(0, 6);
  private solvedIds = new Set<string>();
  private roundStartedAt = 0;
  private revealTimer = 0;
  private showingReveal = false;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('guess-the-word', room, callbacks, 100);
    this.maxRounds = this.entries.length;
    this.timeRemainingSec = 20;
  }

  protected onStart(): void {
    this.roundStartedAt = Date.now();
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (this.showingReveal || input.kind !== 'text' || this.solvedIds.has(playerId)) return;
    const guess = normalizeText(input.text);
    const target = this.entries[this.round - 1].word;
    const responseMs = Date.now() - this.roundStartedAt;
    if (guess === target) {
      this.solvedIds.add(playerId);
      const pts = Math.max(60, Math.round(160 - responseMs / 160));
      this.room.scores.recordAttempt(playerId, true, pts, responseMs);
      this.callbacks.sendHaptic(playerId, 'score');
      this.callbacks.broadcastSfx('score');
    } else {
      this.room.scores.recordAttempt(playerId, false, 0, responseMs);
      this.callbacks.sendHaptic(playerId, 'error');
    }
  }

  protected onTick(dt: number): void {
    if (this.showingReveal) {
      this.revealTimer -= dt;
      if (this.revealTimer <= 0) {
        if (this.round >= this.maxRounds) {
          this.endGame({ es: '¡Desafío de palabras completado!', en: 'Guess the Word complete!' });
          return;
        }
        this.round += 1;
        this.solvedIds.clear();
        this.showingReveal = false;
        this.timeRemainingSec = 20;
        this.roundStartedAt = Date.now();
      }
      return;
    }

    this.timeRemainingSec -= dt;
    if (this.getPlayerIds().every((id) => this.solvedIds.has(id)) || this.timeRemainingSec <= 0) {
      this.showingReveal = true;
      this.revealTimer = 2.4;
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const prompts: Record<string, ControllerPromptState> = {};
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'word_guess',
        locked: this.showingReveal || this.solvedIds.has(pid),
        roundKey: `${this.round}`,
        promptText: this.solvedIds.has(pid)
          ? { es: '¡Palabra acertada!', en: 'Word solved!' }
          : { es: 'Escribe la palabra secreta', en: 'Type the secret word' },
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    const entry = this.entries[this.round - 1];
    const elapsed = 20 - this.timeRemainingSec;
    const clueCount = elapsed > 12 ? 3 : elapsed > 5 ? 2 : 1;
    const masked = entry.word
      .split('')
      .map((ch, idx) => (this.showingReveal || idx === 0 || (elapsed > 14 && idx === entry.word.length - 1) ? ch : '_'))
      .join(' ');
    return {
      maskedWord: masked,
      clues: entry.clues.slice(0, clueCount),
      showingReveal: this.showingReveal,
      word: this.showingReveal ? entry.word : null,
      solvedIds: Array.from(this.solvedIds),
    };
  }
}

export interface FlagDef {
  code: string;
  country: string;
  type: 'v_tri' | 'h_tri' | 'h_bi' | 'circle' | 'cross';
  colors: [string, string, string];
}

const FLAG_POOL: FlagDef[] = [
  { code: 'AR', country: 'Argentina', type: 'h_tri', colors: ['#74acdf', '#ffffff', '#74acdf'] },
  { code: 'JP', country: 'Japón / Japan', type: 'circle', colors: ['#ffffff', '#bc002d', '#ffffff'] },
  { code: 'FR', country: 'Francia / France', type: 'v_tri', colors: ['#0055a4', '#ffffff', '#ef4135'] },
  { code: 'IT', country: 'Italia / Italy', type: 'v_tri', colors: ['#009246', '#ffffff', '#ce2b37'] },
  { code: 'DE', country: 'Alemania / Germany', type: 'h_tri', colors: ['#111827', '#dd0000', '#ffce00'] },
  { code: 'BR', country: 'Brasil / Brazil', type: 'circle', colors: ['#009c3b', '#ffdf00', '#002776'] },
  { code: 'SE', country: 'Suecia / Sweden', type: 'cross', colors: ['#006aa7', '#fecc00', '#006aa7'] },
  { code: 'PL', country: 'Polonia / Poland', type: 'h_bi', colors: ['#ffffff', '#dc143c', '#dc143c'] },
  { code: 'UA', country: 'Ucrania / Ukraine', type: 'h_bi', colors: ['#0057b7', '#ffd700', '#ffd700'] },
  { code: 'IE', country: 'Irlanda / Ireland', type: 'v_tri', colors: ['#169b62', '#ffffff', '#ff883e'] },
  { code: 'BE', country: 'Bélgica / Belgium', type: 'v_tri', colors: ['#111827', '#fae042', '#ed2939'] },
  { code: 'CO', country: 'Colombia', type: 'h_tri', colors: ['#fcd116', '#003893', '#ce1126'] },
];

export class FlagMastersGame extends BaseGameSession {
  private roundsData: Array<{ target: FlagDef; options: FlagDef[]; correctIdx: number }> = [];
  private answers = new Map<string, { optionIdx: number; responseMs: number }>();
  private roundStartedAt = 0;
  private showingReveal = false;
  private revealTimer = 0;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('flag-masters', room, callbacks, 100);
    const picked = shuffle(FLAG_POOL).slice(0, 8);
    this.roundsData = picked.map((target) => {
      const decoys = shuffle(FLAG_POOL.filter((f) => f.code !== target.code)).slice(0, 3);
      const options = shuffle([target, ...decoys]);
      return {
        target,
        options,
        correctIdx: options.findIndex((o) => o.code === target.code),
      };
    });
    this.maxRounds = this.roundsData.length;
    this.timeRemainingSec = 10;
  }

  protected onStart(): void {
    this.roundStartedAt = Date.now();
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (this.showingReveal || input.kind !== 'answer' || this.answers.has(playerId)) return;
    const idx = Number(input.optionId);
    if (!Number.isInteger(idx) || idx < 0 || idx > 3) return;
    this.answers.set(playerId, { optionIdx: idx, responseMs: Date.now() - this.roundStartedAt });
    this.callbacks.sendHaptic(playerId, 'tap');
  }

  protected onTick(dt: number): void {
    if (this.showingReveal) {
      this.revealTimer -= dt;
      if (this.revealTimer <= 0) {
        if (this.round >= this.maxRounds) {
          this.endGame({ es: '¡Flag Masters completado!', en: 'Flag Masters complete!' });
          return;
        }
        this.round += 1;
        this.answers.clear();
        this.showingReveal = false;
        this.timeRemainingSec = 10;
        this.roundStartedAt = Date.now();
      }
      return;
    }

    this.timeRemainingSec -= dt;
    if (this.getPlayerIds().every((id) => this.answers.has(id)) || this.timeRemainingSec <= 0) {
      this.showingReveal = true;
      this.revealTimer = 2.2;
      const cur = this.roundsData[this.round - 1];
      for (const pid of this.getPlayerIds()) {
        const ans = this.answers.get(pid);
        if (ans && ans.optionIdx === cur.correctIdx) {
          const bonus = Math.max(0, Math.round((10000 - ans.responseMs) / 160));
          this.room.scores.recordAttempt(pid, true, 80 + bonus, ans.responseMs);
          this.callbacks.sendHaptic(pid, 'score');
        } else {
          this.room.scores.recordAttempt(pid, false, ans ? -15 : 0, ans?.responseMs ?? 10000);
          this.callbacks.sendHaptic(pid, 'error');
        }
      }
      this.callbacks.broadcastSfx('score');
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const cur = this.roundsData[this.round - 1];
    const prompts: Record<string, ControllerPromptState> = {};
    const optColors = ['#22d3ee', '#a855f7', '#f59e0b', '#10b981'];
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'trivia_options',
        locked: this.showingReveal || this.answers.has(pid),
        roundKey: `${this.round}`,
        options: cur.options.map((o, i) => ({ id: String(i), label: o.country, color: optColors[i] })),
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    const cur = this.roundsData[this.round - 1];
    return {
      flag: cur.target,
      options: cur.options.map((o) => o.country),
      showingReveal: this.showingReveal,
      correctIdx: this.showingReveal ? cur.correctIdx : null,
      answeredIds: Array.from(this.answers.keys()),
    };
  }
}

interface MusicMotif {
  title: LocalizedText;
  genre: string;
  bpm: number;
  notes: number[];
}

const MUSIC_MOTIFS: MusicMotif[] = [
  { title: { es: 'Pulso Synthwave 80s', en: '80s Synthwave Pulse' }, genre: 'Synthwave', bpm: 120, notes: [261.6, 329.6, 392.0, 523.3, 392.0, 329.6] },
  { title: { es: 'Marcha Chiptune 8-Bit', en: '8-Bit Chiptune March' }, genre: 'Chiptune', bpm: 140, notes: [440, 523.3, 659.3, 587.3, 523.3, 440] },
  { title: { es: 'Bajo Funk Galáctico', en: 'Galactic Funk Bass' }, genre: 'Funk', bpm: 110, notes: [196, 233.1, 261.6, 293.7, 261.6, 196] },
  { title: { es: 'Vals Espacial Etéreo', en: 'Ethereal Space Waltz' }, genre: 'Ambient', bpm: 92, notes: [329.6, 392.0, 493.9, 659.3, 493.9, 392.0] },
  { title: { es: 'Arpegio Trance Neón', en: 'Neon Trance Arp' }, genre: 'Electronic', bpm: 136, notes: [293.7, 349.2, 440, 587.3, 440, 349.2] },
  { title: { es: 'Riff Rock Arcade', en: 'Arcade Rock Riff' }, genre: 'Rock', bpm: 128, notes: [220, 261.6, 293.7, 329.6, 293.7, 220] },
  { title: { es: 'Melodía Jazz Nocturna', en: 'Midnight Jazz Motif' }, genre: 'Jazz', bpm: 100, notes: [261.6, 311.1, 392.0, 466.2, 392.0, 311.1] },
];

export class MusicQuizGame extends BaseGameSession {
  private roundsData: Array<{ target: MusicMotif; options: MusicMotif[]; correctIdx: number }> = [];
  private answers = new Map<string, { optionIdx: number; responseMs: number }>();
  private roundStartedAt = 0;
  private showingReveal = false;
  private revealTimer = 0;

  constructor(room: RoomRuntime, callbacks: GameRuntimeCallbacks) {
    super('music-quiz', room, callbacks, 100);
    const picked = shuffle(MUSIC_MOTIFS);
    this.roundsData = picked.map((target) => {
      const decoys = shuffle(MUSIC_MOTIFS.filter((m) => m.genre !== target.genre)).slice(0, 3);
      const options = shuffle([target, ...decoys]);
      return { target, options, correctIdx: options.indexOf(target) };
    });
    this.maxRounds = this.roundsData.length;
    this.timeRemainingSec = 12;
  }

  protected onStart(): void {
    this.roundStartedAt = Date.now();
  }

  handleInput(playerId: string, input: ControllerInputPayload): void {
    if (this.showingReveal || input.kind !== 'answer' || this.answers.has(playerId)) return;
    const idx = Number(input.optionId);
    if (!Number.isInteger(idx) || idx < 0 || idx > 3) return;
    this.answers.set(playerId, { optionIdx: idx, responseMs: Date.now() - this.roundStartedAt });
    this.callbacks.sendHaptic(playerId, 'tap');
  }

  protected onTick(dt: number): void {
    if (this.showingReveal) {
      this.revealTimer -= dt;
      if (this.revealTimer <= 0) {
        if (this.round >= this.maxRounds) {
          this.endGame({ es: '¡Music Quiz completado!', en: 'Music Quiz complete!' });
          return;
        }
        this.round += 1;
        this.answers.clear();
        this.showingReveal = false;
        this.timeRemainingSec = 12;
        this.roundStartedAt = Date.now();
      }
      return;
    }

    this.timeRemainingSec -= dt;
    if (this.getPlayerIds().every((id) => this.answers.has(id)) || this.timeRemainingSec <= 0) {
      this.showingReveal = true;
      this.revealTimer = 2.4;
      const cur = this.roundsData[this.round - 1];
      for (const pid of this.getPlayerIds()) {
        const ans = this.answers.get(pid);
        if (ans && ans.optionIdx === cur.correctIdx) {
          const bonus = Math.max(0, Math.round((12000 - ans.responseMs) / 170));
          this.room.scores.recordAttempt(pid, true, 85 + bonus, ans.responseMs);
          this.callbacks.sendHaptic(pid, 'score');
        } else {
          this.room.scores.recordAttempt(pid, false, ans ? -15 : 0, ans?.responseMs ?? 12000);
          this.callbacks.sendHaptic(pid, 'error');
        }
      }
      this.callbacks.broadcastSfx('score');
    }
  }

  protected buildPlayerPrompts(): Record<string, ControllerPromptState> {
    const cur = this.roundsData[this.round - 1];
    const prompts: Record<string, ControllerPromptState> = {};
    const optColors = ['#22d3ee', '#a855f7', '#f59e0b', '#f43f5e'];
    for (const pid of this.getPlayerIds()) {
      prompts[pid] = {
        layout: 'trivia_options',
        locked: this.showingReveal || this.answers.has(pid),
        roundKey: `${this.round}`,
        options: cur.options.map((o, i) => ({
          id: String(i),
          label: `${o.title.es} (${o.genre})`,
          color: optColors[i],
        })),
      };
    }
    return prompts;
  }

  protected buildState(): Record<string, unknown> {
    const cur = this.roundsData[this.round - 1];
    return {
      motif: {
        bpm: cur.target.bpm,
        genre: cur.target.genre,
        notes: cur.target.notes,
        roundKey: this.round,
      },
      options: cur.options.map((o) => o.title),
      showingReveal: this.showingReveal,
      correctIdx: this.showingReveal ? cur.correctIdx : null,
      answeredIds: Array.from(this.answers.keys()),
    };
  }
}
