import type { CharacterAnimState } from '../../shared/types.js';

export type SpriteArchetype =
  | 'soccer'
  | 'basket'
  | 'volley'
  | 'gladiator'
  | 'parkour'
  | 'ninja'
  | 'mech';

const ANIM_ORDER: CharacterAnimState[] = [
  'idle',
  'walk',
  'run',
  'jump',
  'attack',
  'hit',
  'win',
  'lose',
];

const FRAME_SIZE = 72;
const FRAMES_PER_ROW = 6;

const sheetCache = new Map<string, HTMLCanvasElement>();

/**
 * Generates and caches an 8-row x 6-column Sprite Sheet for a given character archetype + color.
 * Rows: idle, walk, run, jump, attack, hit, win, lose.
 */
export function getOrBakeSpriteSheet(
  archetype: SpriteArchetype,
  colorHex: string
): HTMLCanvasElement {
  const key = `${archetype}:${colorHex}`;
  const cached = sheetCache.get(key);
  if (cached) return cached;

  const canvas = document.createElement('canvas');
  canvas.width = FRAME_SIZE * FRAMES_PER_ROW;
  canvas.height = FRAME_SIZE * ANIM_ORDER.length;
  const ctx = canvas.getContext('2d')!;

  ANIM_ORDER.forEach((anim, rowIdx) => {
    for (let col = 0; col < FRAMES_PER_ROW; col += 1) {
      const cx = col * FRAME_SIZE + FRAME_SIZE / 2;
      const cy = rowIdx * FRAME_SIZE + FRAME_SIZE / 2;
      const phase = (col / FRAMES_PER_ROW) * Math.PI * 2;
      drawCharacterFrame(ctx, cx, cy, archetype, colorHex, anim, phase, col);
    }
  });

  sheetCache.set(key, canvas);
  return canvas;
}

export function drawSpriteFromSheet(
  targetCtx: CanvasRenderingContext2D,
  archetype: SpriteArchetype,
  colorHex: string,
  anim: CharacterAnimState,
  timeSec: number,
  x: number,
  y: number,
  scale = 1,
  facingRad = 0
): void {
  const sheet = getOrBakeSpriteSheet(archetype, colorHex);
  const row = Math.max(0, ANIM_ORDER.indexOf(anim));
  const fps = anim === 'run' || anim === 'attack' ? 12 : anim === 'idle' ? 5 : 9;
  const col = Math.floor(timeSec * fps) % FRAMES_PER_ROW;

  const size = FRAME_SIZE * scale;
  targetCtx.save();
  targetCtx.translate(x, y);
  if (Math.cos(facingRad) < -0.25) {
    targetCtx.scale(-1, 1);
  }
  targetCtx.drawImage(
    sheet,
    col * FRAME_SIZE,
    row * FRAME_SIZE,
    FRAME_SIZE,
    FRAME_SIZE,
    -size / 2,
    -size / 2,
    size,
    size
  );
  targetCtx.restore();
}

function drawCharacterFrame(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  archetype: SpriteArchetype,
  color: string,
  anim: CharacterAnimState,
  phase: number,
  col: number
): void {
  ctx.save();
  ctx.translate(cx, cy);

  // Compute pose offsets by animation state
  let bobY = 0;
  let lean = 0;
  let legSwing = 0;
  let armSwing = 0;
  let scaleY = 1;
  let alpha = 1;

  switch (anim) {
    case 'idle':
      bobY = Math.sin(phase) * 1.8;
      armSwing = Math.sin(phase) * 0.12;
      break;
    case 'walk':
      bobY = Math.abs(Math.sin(phase)) * -3.5;
      legSwing = Math.sin(phase) * 0.55;
      armSwing = -Math.sin(phase) * 0.45;
      lean = 0.08;
      break;
    case 'run':
      bobY = Math.abs(Math.sin(phase * 1.5)) * -5.5;
      legSwing = Math.sin(phase) * 0.9;
      armSwing = -Math.sin(phase) * 0.85;
      lean = 0.24;
      break;
    case 'jump':
      bobY = -8 - Math.sin((col / (FRAMES_PER_ROW - 1)) * Math.PI) * 6;
      legSwing = -0.4;
      armSwing = -0.9;
      break;
    case 'attack':
      lean = 0.34;
      armSwing = 1.2 - col * 0.15;
      legSwing = 0.5;
      break;
    case 'hit':
      lean = -0.35;
      bobY = (col % 2 === 0 ? -3 : 3);
      alpha = col % 2 === 0 ? 0.55 : 1;
      break;
    case 'win':
      bobY = -Math.abs(Math.sin(phase)) * 7;
      armSwing = -1.35 + Math.sin(phase) * 0.2;
      break;
    case 'lose':
      lean = -1.15;
      bobY = 12;
      scaleY = 0.78;
      alpha = 0.7;
      break;
  }

  ctx.globalAlpha = alpha;
  ctx.translate(0, bobY);
  ctx.scale(1, scaleY);
  ctx.rotate(lean);

  // Ground shadow
  ctx.fillStyle = 'rgba(0,0,0,0.35)';
  ctx.beginPath();
  ctx.ellipse(0, 24 - bobY * 0.5, 14, 5, 0, 0, Math.PI * 2);
  ctx.fill();

  // Legs
  ctx.lineWidth = 5;
  ctx.lineCap = 'round';
  ctx.strokeStyle = archetype === 'ninja' ? '#1e293b' : '#cbd5e1';
  ctx.beginPath();
  ctx.moveTo(-4, 6);
  ctx.lineTo(-4 + Math.sin(legSwing) * 11, 22);
  ctx.moveTo(4, 6);
  ctx.lineTo(4 - Math.sin(legSwing) * 11, 22);
  ctx.stroke();

  // Archetype torso + distinct gear
  ctx.fillStyle = color;
  if (archetype === 'mech') {
    ctx.fillRect(-12, -10, 24, 20);
    // Jetpack flame on run/jump
    if (anim === 'run' || anim === 'jump') {
      ctx.fillStyle = '#38bdf8';
      ctx.beginPath();
      ctx.moveTo(-14, -4);
      ctx.lineTo(-24 - (col % 2) * 4, 2);
      ctx.lineTo(-14, 8);
      ctx.fill();
    }
  } else if (archetype === 'gladiator') {
    ctx.beginPath();
    ctx.moveTo(-13, -10);
    ctx.lineTo(13, -10);
    ctx.lineTo(9, 10);
    ctx.lineTo(-9, 10);
    ctx.closePath();
    ctx.fill();
    ctx.strokeStyle = '#f8fafc';
    ctx.lineWidth = 1.8;
    ctx.stroke();
  } else {
    ctx.beginPath();
    ctx.roundRect(-10, -10, 20, 20, 6);
    ctx.fill();
  }

  // Head & Archetype headwear
  ctx.fillStyle = archetype === 'mech' ? '#0f172a' : '#fde68a';
  ctx.beginPath();
  ctx.arc(0, -18, 9.5, 0, Math.PI * 2);
  ctx.fill();

  if (archetype === 'gladiator' || archetype === 'mech') {
    ctx.fillStyle = '#22d3ee';
    ctx.fillRect(-6, -21, 13, 5);
  } else if (archetype === 'basket') {
    ctx.fillStyle = '#f43f5e';
    ctx.fillRect(-9, -24, 18, 4);
  } else if (archetype === 'ninja') {
    ctx.fillStyle = '#0f172a';
    ctx.beginPath();
    ctx.arc(0, -18, 9.6, Math.PI, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = color;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(-9, -20);
    ctx.lineTo(-22, -16 + Math.sin(phase) * 4);
    ctx.stroke();
  } else if (archetype === 'parkour') {
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(0, -19, 10.5, Math.PI * 0.9, Math.PI * 2.1);
    ctx.fill();
  } else if (archetype === 'volley') {
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-6, -24, 16, 3.5);
  } else if (archetype === 'soccer') {
    // Jersey stripe
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(-3, -10, 6, 20);
  }

  // Leading arm & attack weapon/fx
  ctx.strokeStyle = color;
  ctx.lineWidth = 4.5;
  ctx.beginPath();
  ctx.moveTo(6, -5);
  const handX = 6 + Math.cos(armSwing) * 14;
  const handY = -5 + Math.sin(armSwing) * 12;
  ctx.lineTo(handX, handY);
  ctx.stroke();

  if (anim === 'attack') {
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.arc(handX + 4, handY, 8, -0.8, 0.8);
    ctx.stroke();
  }
  if (anim === 'hit') {
    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(-16, -24);
    ctx.lineTo(16, 12);
    ctx.moveTo(16, -24);
    ctx.lineTo(-16, 12);
    ctx.stroke();
  }
  if (anim === 'win') {
    ctx.fillStyle = '#fbbf24';
    ctx.beginPath();
    ctx.arc(0, -33, 3.5, 0, Math.PI * 2);
    ctx.fill();
  }

  ctx.restore();
}
