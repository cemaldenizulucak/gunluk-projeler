import { seededRandom } from './stats';
import {
  addDays,
  fromMinutes,
  stopIsValid,
  toMinutes,
  weekday,
  type Side,
  type TradeDraft,
} from './trade';

const MARKETS = [
  { symbol: 'EUR/USD', price: 1.17, digits: 4, stop: 0.0025, pointValue: 1 },
  { symbol: 'BTC/USD', price: 96_000, digits: 0, stop: 900, pointValue: 1 },
  { symbol: 'XAU/USD', price: 4_100, digits: 1, stop: 14, pointValue: 1 },
  { symbol: 'US500', price: 6_700, digits: 1, stop: 22, pointValue: 1 },
];

const SETUPS = [
  { tag: 'breakout', weight: 0.36, win: 0.4, reward: 2 },
  { tag: 'pullback', weight: 0.38, win: 0.5, reward: 1.6 },
  { tag: 'fade', weight: 0.26, win: 0.42, reward: 1.3 },
];

const DAYS = 150;
export const SAMPLE_BALANCE = 25_000;

/**
 * Invented trades for a first look. They hide one habit worth finding: trades taken in a hurry
 * right after a loss do much worse than the rest.
 */
export function sampleTrades(today: string, seed = 50): TradeDraft[] {
  const random = seededRandom(seed);
  const pick = <T>(list: readonly T[]) => list[Math.floor(random() * list.length)];
  const out: TradeDraft[] = [];
  let lostBefore = false;

  // Ends on a Friday, so the sample tells the same story on whatever day it is opened.
  const end = addDays(today, -((weekday(today) + 2) % 7));
  for (let back = DAYS; back >= 1; back--) {
    const day = addDays(end, -back);
    if (weekday(day) > 4 || random() < 0.3) continue;
    let clock = toMinutes(`${day}T08:00`)! + Math.floor(random() * 200);
    const count = 1 + Math.floor(random() * 2.2);
    for (let i = 0; i < count; i++) {
      const revenge: boolean = lostBefore && i > 0;
      let roll = random();
      const setup = SETUPS.find((s) => (roll -= s.weight) < 0) ?? SETUPS[0];
      const market = pick(MARKETS);
      const round = (n: number) => Number(n.toFixed(market.digits));
      const side: Side = random() < 0.58 ? 'long' : 'short';
      const sign = side === 'long' ? 1 : -1;
      const entry = round(market.price * (1 + (random() - 0.5) * 0.06));
      const stop = round(entry - sign * market.stop * (0.7 + random() * 0.8));
      const distance = Math.abs(entry - stop);
      const won: boolean = random() < (revenge ? 0.24 : setup.win);
      const result = won
        ? setup.reward * (0.45 + random() * 1.1)
        : random() < 0.72
          ? -1
          : -0.2 - random() * 0.7;
      const riskMoney = 250 * (revenge ? 1.5 : 1);
      const qty = Number((riskMoney / distance).toPrecision(3));
      const minutes = Math.round(won ? 50 + random() * 260 : 8 + random() * 110);
      const tags = revenge ? [setup.tag, 'after a loss'] : [setup.tag];
      const exit = round(entry + sign * distance * result);
      if (!stopIsValid(side, entry, stop)) continue;
      out.push({
        symbol: market.symbol,
        side,
        qty,
        entry,
        exit,
        stop,
        fees: Number((2 + random() * 5).toFixed(2)),
        pointValue: market.pointValue,
        openedAt: fromMinutes(clock),
        closedAt: fromMinutes(clock + minutes),
        tags,
        note: revenge && random() < 0.35 ? 'Wanted the last loss back.' : '',
      });
      lostBefore = !won;
      clock += minutes + 5 + Math.floor(random() * 60);
    }
    lostBefore = false;
  }
  return out;
}
