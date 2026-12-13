import { MAX_FAVORITES, parseFavorites, parseHash, serializeHash, toggleFavorite } from './pairs';

describe('favourites', () => {
  it('adds to the front and removes on second toggle', () => {
    const one = toggleFavorite([{ from: 'EUR', to: 'USD' }], { from: 'USD', to: 'TRY' });
    expect(one.map((p) => `${p.from}/${p.to}`)).toEqual(['USD/TRY', 'EUR/USD']);
    expect(toggleFavorite(one, { from: 'USD', to: 'TRY' })).toEqual([{ from: 'EUR', to: 'USD' }]);
  });

  it('ignores same-currency pairs and caps the list', () => {
    expect(toggleFavorite([], { from: 'USD', to: 'USD' })).toEqual([]);
    let list: { from: string; to: string }[] = [];
    for (let i = 0; i < 20; i++)
      list = toggleFavorite(list, { from: 'USD', to: `A${String.fromCharCode(65 + i)}Z` });
    expect(list).toHaveLength(MAX_FAVORITES);
  });

  it('validates saved data and drops junk and duplicates', () => {
    const raw = JSON.stringify([
      { from: 'EUR', to: 'USD' },
      { from: 'EUR', to: 'USD' },
      { from: 'usd', to: 'TRY' },
      { from: 'GBP', to: 'GBP' },
      5,
      null,
      { from: 'GBP', to: 'JPY' },
    ]);
    expect(parseFavorites(raw)).toEqual([
      { from: 'EUR', to: 'USD' },
      { from: 'GBP', to: 'JPY' },
    ]);
    expect(parseFavorites('{bad')).toBeNull();
    expect(parseFavorites('{"a":1}')).toBeNull();
    expect(parseFavorites(null)).toBeNull();
  });
});

describe('hash state', () => {
  it('round-trips pair and amount', () => {
    const hash = serializeHash({ from: 'USD', to: 'TRY', amount: '1,250.50' });
    expect(hash).toBe('#/USD/TRY/1%2C250.50');
    expect(parseHash(hash)).toEqual({ from: 'USD', to: 'TRY', amount: '1,250.50' });
  });

  it('accepts lowercase codes, skips invalid parts and empty amounts', () => {
    expect(parseHash('#/gbp/eur')).toEqual({ from: 'GBP', to: 'EUR' });
    expect(parseHash('#/US/EURO/5')).toEqual({ amount: '5' });
    expect(parseHash('')).toEqual({});
    expect(serializeHash({ from: 'EUR', to: 'USD', amount: ' ' })).toBe('#/EUR/USD');
  });
});
