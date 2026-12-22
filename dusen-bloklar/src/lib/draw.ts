import { COLS, hasCrystal, landingY, mineralOf, ROWS } from '../engine/board';
import { CLEAR_FRAMES, type GameState } from '../engine/game';
import { SHAPES } from '../engine/pieces';

export interface DrawOptions {
  /** Cell size in CSS pixels. */
  cell: number;
  guide: boolean;
  reducedMotion: boolean;
}

/** One rock: base colour, lit top edge, and sediment lines whose pattern differs per mineral. */
export function drawRock(ctx: CanvasRenderingContext2D, px: number, py: number, cell: number, mineral: number, crystal: boolean): void {
  const inset = Math.max(1, cell * 0.04);
  const size = cell - inset * 2;
  ctx.fillStyle = SHAPES[mineral]?.color ?? '#94a3b8';
  ctx.beginPath();
  ctx.roundRect(px + inset, py + inset, size, size, cell * 0.16);
  ctx.fill();
  ctx.fillStyle = 'rgba(255,255,255,0.28)';
  ctx.fillRect(px + cell * 0.16, py + inset, cell * 0.68, cell * 0.08);

  ctx.strokeStyle = 'rgba(0,0,0,0.24)';
  ctx.lineWidth = Math.max(1, cell * 0.05);
  const lines = 1 + (mineral % 3);
  const slope = ((mineral % 4) - 1.5) * cell * 0.12;
  ctx.beginPath();
  for (let i = 1; i <= lines; i++) {
    const y = py + (cell * i) / (lines + 1);
    ctx.moveTo(px + cell * 0.14, y + slope / 2);
    ctx.quadraticCurveTo(px + cell / 2, y + cell * 0.08, px + cell * 0.86, y - slope / 2);
  }
  ctx.stroke();

  if (!crystal) return;
  const cx = px + cell / 2;
  const cy = py + cell / 2;
  const r = cell * 0.32;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.8, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.8, cy);
  ctx.closePath();
  ctx.fillStyle = '#67e8f9';
  ctx.fill();
  ctx.strokeStyle = '#ecfeff';
  ctx.stroke();
}

function drawDrill(ctx: CanvasRenderingContext2D, px: number, py: number, cell: number): void {
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(px + cell * 0.25, py + cell * 0.05, cell * 0.5, cell * 0.3);
  ctx.beginPath();
  ctx.moveTo(px + cell * 0.12, py + cell * 0.35);
  ctx.lineTo(px + cell * 0.88, py + cell * 0.35);
  ctx.lineTo(px + cell * 0.5, py + cell * 0.98);
  ctx.closePath();
  ctx.fillStyle = '#f59e0b';
  ctx.fill();
}

export function drawGame(ctx: CanvasRenderingContext2D, state: GameState, { cell, guide, reducedMotion }: DrawOptions): void {
  const width = COLS * cell;
  const height = ROWS * cell;
  const ground = ctx.createLinearGradient(0, 0, 0, height);
  ground.addColorStop(0, '#292524');
  ground.addColorStop(1, '#0c0a09');
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, width, height);

  ctx.fillStyle = 'rgba(255,255,255,0.025)';
  for (let c = 0; c < COLS; c += 2) ctx.fillRect(c * cell, 0, cell, height);

  state.board.forEach((value, i) => {
    if (value) drawRock(ctx, (i % COLS) * cell, Math.floor(i / COLS) * cell, cell, mineralOf(value), hasCrystal(value));
  });

  const { piece } = state;
  if (piece && (state.phase === 'falling' || state.phase === 'over')) {
    const { matrix, x, y, shape, drill } = piece;
    const cells = matrix.flatMap((row, r) => row.map((v, c) => ({ v, r, c }))).filter(({ v }) => v);
    if (drill) {
      ctx.fillStyle = 'rgba(245,158,11,0.16)';
      ctx.fillRect(x * cell, (y + 1) * cell, cell, height);
    } else if (guide && state.phase === 'falling') {
      const ly = landingY(state.board, matrix, x, y);
      ctx.strokeStyle = 'rgba(250,250,249,0.55)';
      ctx.lineWidth = Math.max(1, cell * 0.05);
      ctx.setLineDash([cell * 0.16, cell * 0.12]);
      for (const { r, c } of cells) {
        ctx.strokeRect((x + c) * cell + cell * 0.12, (ly + r) * cell + cell * 0.12, cell * 0.76, cell * 0.76);
      }
      ctx.setLineDash([]);
    }
    for (const { v, r, c } of cells) {
      if (drill) drawDrill(ctx, (x + c) * cell, (y + r) * cell, cell);
      else drawRock(ctx, (x + c) * cell, (y + r) * cell, cell, shape, v === 2);
    }
  }

  if (state.phase === 'clearing') {
    const progress = 1 - state.timer / CLEAR_FRAMES;
    ctx.fillStyle = `rgba(254,243,199,${reducedMotion ? 0.35 : 0.85 * (1 - progress) + 0.1})`;
    for (const row of state.clearing) {
      const shrink = reducedMotion ? 0 : (width / 2) * progress;
      ctx.fillRect(shrink, row * cell, width - shrink * 2, cell);
    }
    if (state.chain > 1) {
      ctx.fillStyle = '#fde68a';
      ctx.font = `800 ${cell * 1.1}px system-ui, sans-serif`;
      ctx.textAlign = 'center';
      ctx.fillText(`Chain ×${state.chain}`, width / 2, Math.max(cell * 2, state.clearing[0]! * cell - cell * 0.4));
    }
  }
}
