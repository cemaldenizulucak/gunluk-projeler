import { loadFilters, DEFAULT_FILTERS } from './dashboard-store';

describe('loadFilters', () => {
  it('falls back to defaults for missing, broken or unknown values', () => {
    expect(loadFilters(null)).toEqual(DEFAULT_FILTERS);
    expect(loadFilters('{not json')).toEqual(DEFAULT_FILTERS);
    expect(loadFilters('{"range":"5y","region":"Mars","channel":"Email"}')).toEqual({ range: '30d', region: 'all', channel: 'Email' });
  });
  it('keeps valid saved filters', () => {
    expect(loadFilters('{"range":"90d","region":"Europe","channel":"Social"}')).toEqual({ range: '90d', region: 'Europe', channel: 'Social' });
  });
});
