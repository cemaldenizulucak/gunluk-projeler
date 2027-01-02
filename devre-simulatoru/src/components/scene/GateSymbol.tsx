import type { Gate } from '../../engine/circuit';

const BUBBLE = 3.5;
const inverts = (gate: Gate) => gate === 'nand' || gate === 'nor' || gate === 'xnor' || gate === 'not';

/** The usual distinctive shape of a gate, 60 wide, with short leads to the pins at both sides. */
export function GateSymbol({ gate, height, pins }: { gate: Gate; height: number; pins: readonly number[] }) {
  const middle = height / 2;
  const tip = inverts(gate) ? 46 : 51;
  const top = 2;
  const bottom = height - 2;
  const curved = gate === 'or' || gate === 'nor' || gate === 'xor' || gate === 'xnor';
  const body =
    gate === 'not' || gate === 'delay'
      ? `M12 5L${tip} ${middle}L12 ${height - 5}Z`
      : curved
        ? `M10 ${top}H22Q${tip - 8} ${top} ${tip} ${middle}Q${tip - 8} ${bottom} 22 ${bottom}H10Q19 ${middle} 10 ${top}Z`
        : `M10 ${top}H${tip - 18}A18 ${middle - 2} 0 0 1 ${tip - 18} ${bottom}H10Z`;
  /** Where a lead meets the curved back. */
  const back = (y: number) => {
    if (!curved) return 11;
    const share = (y - top) / (bottom - top);
    return (gate === 'xor' || gate === 'xnor' ? 6 : 11) + 18 * share * (1 - share);
  };
  return (
    <g fill="none" stroke="var(--ink)" strokeWidth={2} strokeLinejoin="round">
      {pins.map((y) => (
        <path key={y} d={`M0 ${y}H${back(y)}`} />
      ))}
      <path d={`M${inverts(gate) ? tip + BUBBLE * 2 : tip} ${middle}H60`} />
      <path d={body} fill="var(--panel)" />
      {(gate === 'xor' || gate === 'xnor') && <path d={`M5 ${top}Q14 ${middle} 5 ${bottom}`} />}
      {inverts(gate) && <circle cx={tip + BUBBLE} cy={middle} r={BUBBLE} fill="var(--panel)" />}
    </g>
  );
}
