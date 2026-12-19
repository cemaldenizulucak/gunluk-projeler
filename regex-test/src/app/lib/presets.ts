export interface Preset {
  id: string;
  name: string;
  pattern: string;
  flags: string;
  sample: string;
  /** Optional replacement that shows off the pattern's groups. */
  replacement?: string;
  note: string;
}

export const PRESETS: readonly Preset[] = [
  {
    id: 'email',
    name: 'Email address',
    pattern: String.raw`[\w.+-]+@[\w-]+(?:\.[\w-]+)*\.[a-z]{2,}`,
    flags: 'gi',
    sample: 'Write to support@example.com or sales.team+eu@mail.example.co.uk.\nNot valid: user@localhost, @example.com',
    note: 'Practical check, not the full RFC 5322 grammar.',
  },
  {
    id: 'url',
    name: 'URL (http/https)',
    pattern: String.raw`https?:\/\/(?<host>[\w-]+(?:\.[\w-]+)+)(?<path>\/[^\s?#]*)?(?:\?[^\s#]*)?`,
    flags: 'gi',
    sample: 'Docs: https://developer.mozilla.org/en-US/docs/Web/JavaScript and http://example.com?q=regex\nftp://old.example.org is skipped.',
    note: 'Named groups capture the host and the path.',
  },
  {
    id: 'iso-date',
    name: 'ISO date → DD.MM.YYYY',
    pattern: String.raw`\b(?<year>\d{4})-(?<month>0[1-9]|1[0-2])-(?<day>0[1-9]|[12]\d|3[01])\b`,
    flags: 'g',
    sample: 'Release 2026-12-19, review 2027-01-05.\nInvalid: 2026-13-01, 2026-00-10.',
    replacement: '$<day>.$<month>.$<year>',
    note: 'Named groups reused in the replacement.',
  },
  {
    id: 'time',
    name: 'Time (24-hour)',
    pattern: String.raw`\b([01]\d|2[0-3]):([0-5]\d)\b`,
    flags: 'g',
    sample: 'Stand-up 09:30, lunch 12:45, deploy 23:59.\nNot times: 24:00, 7:5, 12:60',
    note: 'Hours 00–23 and minutes 00–59.',
  },
  {
    id: 'ipv4',
    name: 'IPv4 address',
    pattern: String.raw`\b(?:(?:25[0-5]|2[0-4]\d|1?\d?\d)\.){3}(?:25[0-5]|2[0-4]\d|1?\d?\d)\b`,
    flags: 'g',
    sample: 'Gateway 192.168.1.1, DNS 8.8.8.8, loopback 127.0.0.1\nOut of range: 256.1.1.1',
    note: 'Each part is checked to be 0–255.',
  },
  {
    id: 'hex',
    name: 'Hex colour',
    pattern: String.raw`#(?:[0-9a-f]{3}){1,2}\b`,
    flags: 'gi',
    sample: 'Brand #4F46E5, text #111, border #e2e8f0\nNot colours: #12, #ggg',
    note: 'Three or six hex digits.',
  },
  {
    id: 'password',
    name: 'Strong password',
    pattern: String.raw`^(?=.*[a-z])(?=.*[A-Z])(?=.*\d)(?=.*[^\w\s]).{10,}$`,
    flags: 'gm',
    sample: 'Summer2026!Rain\npassword\nNoDigitsHere!!\nabc123XYZ#\nShort1!',
    note: 'Lookaheads require each character type; one password per line.',
  },
  {
    id: 'dupe',
    name: 'Repeated words',
    pattern: String.raw`\b(\w+)\s+\1\b`,
    flags: 'gi',
    sample: 'This is is a test of the the backreference.\nIt also catches Paris paris.',
    replacement: '$1',
    note: 'A backreference (\\1) matches the same word again.',
  },
  {
    id: 'semver',
    name: 'Semantic version',
    pattern: String.raw`\bv?(?<major>0|[1-9]\d*)\.(?<minor>0|[1-9]\d*)\.(?<patch>0|[1-9]\d*)(?:-(?<pre>[\da-z.-]+))?\b`,
    flags: 'gi',
    sample: 'Angular 22.3.4, TypeScript v6.0.2, next 23.0.0-rc.1\nNot semver: 1.2, 01.2.3',
    note: 'major.minor.patch with an optional pre-release tag.',
  },
  {
    id: 'spaces',
    name: 'Extra whitespace',
    pattern: String.raw`[ \t]{2,}|^[ \t]+|[ \t]+$`,
    flags: 'gm',
    sample: '  Too   many    spaces here.  \nAnd\t\ttabs too.',
    replacement: ' ',
    note: 'Alternation with multiline anchors; replace with one space.',
  },
];
