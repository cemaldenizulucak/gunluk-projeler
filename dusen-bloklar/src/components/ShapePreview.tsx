import type { QueuedPiece } from '../engine/game';
import { SHAPES } from '../engine/pieces';

export function ShapePreview({ piece, size = 18 }: { piece: QueuedPiece; size?: number }) {
  const { name, color } = SHAPES[piece.shape]!;
  const cols = piece.matrix[0]!.length;
  const rows = piece.matrix.length;
  const crystal = piece.matrix.flat().includes(2);
  return (
    <svg
      role="img"
      aria-label={crystal ? `${name} with crystal` : name}
      width={cols * size}
      height={rows * size}
      viewBox={`0 0 ${cols * 10} ${rows * 10}`}
    >
      {piece.matrix.flatMap((row, r) =>
        row.map((v, c) =>
          v ? (
            <g key={`${r}-${c}`} transform={`translate(${c * 10} ${r * 10})`}>
              <rect x=".5" y=".5" width="9" height="9" rx="1.6" fill={color} />
              {v === 2 && <path d="M5 1.8 7.6 5 5 8.2 2.4 5Z" fill="#67e8f9" stroke="#ecfeff" strokeWidth=".6" />}
            </g>
          ) : null,
        ),
      )}
    </svg>
  );
}
