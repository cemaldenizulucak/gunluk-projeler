/**
 * Pure resume logic: types, sample data, formatting, JSON import/export and
 * the "resume strength" checklist. No Angular imports, so it is unit-tested
 * on its own.
 */

export type TemplateId = 'classic' | 'modern' | 'compact';

export interface Experience {
  role: string;
  company: string;
  location: string;
  /** YYYY-MM */
  start: string;
  /** YYYY-MM, ignored when `current` is true */
  end: string;
  current: boolean;
  /** One bullet per line. */
  bullets: string;
}

export interface Education {
  degree: string;
  school: string;
  start: string;
  end: string;
  note: string;
}

export interface Resume {
  name: string;
  title: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  summary: string;
  experience: Experience[];
  education: Education[];
  skills: string[];
  languages: string[];
}

export interface Settings {
  template: TemplateId;
  accent: string;
}

export const TEMPLATES: { id: TemplateId; label: string; hint: string }[] = [
  { id: 'classic', label: 'Classic', hint: 'Centered header, one column' },
  { id: 'modern', label: 'Modern', hint: 'Sidebar with skills and contact' },
  { id: 'compact', label: 'Compact', hint: 'Dense, fits more on one page' },
];

export const ACCENTS: { value: string; label: string }[] = [
  { value: '#4f46e5', label: 'Indigo' },
  { value: '#0f766e', label: 'Teal' },
  { value: '#be123c', label: 'Rose' },
  { value: '#b45309', label: 'Amber' },
  { value: '#334155', label: 'Slate' },
];

export const DEFAULT_SETTINGS: Settings = { template: 'modern', accent: ACCENTS[0].value };

export const LIMITS = { experience: 12, education: 8, skills: 40, text: 2000 } as const;

export function emptyExperience(): Experience {
  return { role: '', company: '', location: '', start: '', end: '', current: false, bullets: '' };
}

export function emptyEducation(): Education {
  return { degree: '', school: '', start: '', end: '', note: '' };
}

export function emptyResume(): Resume {
  return {
    name: '',
    title: '',
    email: '',
    phone: '',
    location: '',
    website: '',
    summary: '',
    experience: [],
    education: [],
    skills: [],
    languages: [],
  };
}

/** Fictional example so the preview is never blank on first visit. */
export function sampleResume(): Resume {
  return {
    name: 'Alex Morgan',
    title: 'Frontend Developer',
    email: 'alex.morgan@example.com',
    phone: '+1 555 0100',
    location: 'Remote',
    website: 'github.com/alex-morgan',
    summary:
      'Frontend developer who builds fast, accessible web apps with Angular, React and TypeScript. Comfortable owning a feature from design hand-off to tests and deployment, and keen on clean component APIs and good developer experience.',
    experience: [
      {
        role: 'Frontend Developer',
        company: 'Northwind Labs',
        location: 'Remote',
        start: '2023-04',
        end: '',
        current: true,
        bullets: [
          'Rebuilt the customer dashboard in Angular with signals, cutting initial load time by 38%',
          'Introduced typed Reactive Forms and shared validators used by 6 product teams',
          'Raised unit test coverage from 41% to 82% with Vitest and component tests',
        ].join('\n'),
      },
      {
        role: 'Junior Web Developer',
        company: 'Bluebird Studio',
        location: 'Berlin',
        start: '2021-06',
        end: '2023-03',
        current: false,
        bullets: [
          'Shipped 14 responsive marketing sites with React and Tailwind CSS',
          'Built a reusable form library that halved the time to launch a new landing page',
        ].join('\n'),
      },
    ],
    education: [
      { degree: 'B.Sc. Computer Science', school: 'Lakeside University', start: '2017-09', end: '2021-06', note: 'Thesis on web accessibility' },
    ],
    skills: ['TypeScript', 'Angular', 'React', 'RxJS', 'Tailwind CSS', 'Vitest', 'Git', 'Accessibility (WCAG)'],
    languages: ['English (native)', 'German (B2)'],
  };
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export function isMonth(value: string): boolean {
  const m = /^(\d{4})-(\d{2})$/.exec(value);
  return !!m && +m[2] >= 1 && +m[2] <= 12;
}

/** '2024-03' → 'Mar 2024'. Anything else is returned trimmed. */
export function formatMonth(value: string): string {
  if (!isMonth(value)) return value.trim();
  const [y, m] = value.split('-');
  return `${MONTHS[+m - 1]} ${y}`;
}

/** 'Mar 2021 – Present', 'Mar 2021 – Jun 2023', 'Mar 2021' or ''. */
export function dateRange(start: string, end: string, current = false): string {
  const a = formatMonth(start);
  const b = current ? 'Present' : formatMonth(end);
  if (a && b) return `${a} – ${b}`;
  return a || b;
}

/** True when both are months and end is before start. */
export function isRangeInverted(start: string, end: string): boolean {
  return isMonth(start) && isMonth(end) && end < start;
}

/** One bullet per line; strips '-', '*', '•' markers and blank lines. */
export function splitBullets(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\s*[-*•·]\s*/, '').trim())
    .filter(Boolean);
}

/** 'a, b; c\nd' → ['a','b','c','d'], de-duplicated case-insensitively. */
export function parseList(text: string): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  for (const raw of text.split(/[,;\n]/)) {
    const item = raw.trim().replace(/\s+/g, ' ');
    const key = item.toLocaleLowerCase('en');
    if (item && !seen.has(key)) {
      seen.add(key);
      out.push(item);
    }
  }
  return out;
}

export function isEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

/** 'github.com/x' → 'https://github.com/x'; '' stays ''. */
export function toHref(website: string): string {
  const w = website.trim();
  if (!w) return '';
  return /^https?:\/\//i.test(w) ? w : `https://${w}`;
}

/** File-name-safe slug, folds Turkish and other accented letters. */
export function slugify(text: string): string {
  const map: Record<string, string> = { ı: 'i', İ: 'i', ş: 's', Ş: 's', ğ: 'g', Ğ: 'g', ç: 'c', Ç: 'c', ö: 'o', Ö: 'o', ü: 'u', Ü: 'u' };
  return text
    .replace(/[ıİşŞğĞçÇöÖüÜ]/g, (c) => map[c] ?? c)
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export function fileBase(resume: Resume): string {
  return `${slugify(resume.name) || 'my'}-resume`;
}

// ---------- JSON import / export ----------

export interface ExportFile {
  app: 'resume-builder';
  version: 1;
  resume: Resume;
  settings: Settings;
}

export function toExport(resume: Resume, settings: Settings): string {
  const file: ExportFile = { app: 'resume-builder', version: 1, resume, settings };
  return JSON.stringify(file, null, 2);
}

export type ImportResult = { ok: true; resume: Resume; settings: Settings | null } | { ok: false; error: string };

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown): string => (typeof v === 'string' ? v.slice(0, LIMITS.text) : typeof v === 'number' ? String(v) : '');
const strList = (v: unknown, max: number): string[] =>
  Array.isArray(v) ? parseList(v.map(str).join('\n')).slice(0, max) : typeof v === 'string' ? parseList(v).slice(0, max) : [];

function toExperience(v: unknown): Experience | null {
  if (!isObj(v)) return null;
  const bullets = Array.isArray(v['bullets']) ? v['bullets'].map(str).join('\n') : str(v['bullets']);
  return {
    role: str(v['role']),
    company: str(v['company']),
    location: str(v['location']),
    start: str(v['start']),
    end: str(v['end']),
    current: v['current'] === true,
    bullets,
  };
}

function toEducation(v: unknown): Education | null {
  if (!isObj(v)) return null;
  return { degree: str(v['degree']), school: str(v['school']), start: str(v['start']), end: str(v['end']), note: str(v['note']) };
}

/** Coerces any object into a valid Resume (unknown fields dropped, wrong types emptied). */
export function normalizeResume(v: unknown): Resume {
  const o = isObj(v) ? v : {};
  const list = <T>(x: unknown, f: (y: unknown) => T | null, max: number): T[] =>
    Array.isArray(x) ? x.map(f).filter((y): y is T => y !== null).slice(0, max) : [];
  return {
    name: str(o['name']),
    title: str(o['title']),
    email: str(o['email']),
    phone: str(o['phone']),
    location: str(o['location']),
    website: str(o['website']),
    summary: str(o['summary']),
    experience: list(o['experience'], toExperience, LIMITS.experience),
    education: list(o['education'], toEducation, LIMITS.education),
    skills: strList(o['skills'], LIMITS.skills),
    languages: strList(o['languages'], LIMITS.skills),
  };
}

export function normalizeSettings(v: unknown): Settings {
  const o = isObj(v) ? v : {};
  const template = TEMPLATES.some((t) => t.id === o['template']) ? (o['template'] as TemplateId) : DEFAULT_SETTINGS.template;
  const accent = typeof o['accent'] === 'string' && /^#[0-9a-f]{6}$/i.test(o['accent']) ? o['accent'] : DEFAULT_SETTINGS.accent;
  return { template, accent };
}

/** Accepts our export file or a bare resume object. */
export function parseImport(text: string): ImportResult {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file is not valid JSON.' };
  }
  if (!isObj(data)) return { ok: false, error: 'Expected a JSON object with resume fields.' };
  const inner = isObj(data['resume']) ? data['resume'] : data;
  const known = ['name', 'title', 'email', 'summary', 'experience', 'education', 'skills'];
  if (!known.some((k) => k in inner)) return { ok: false, error: 'No resume fields found (name, experience, skills…).' };
  return { ok: true, resume: normalizeResume(inner), settings: 'settings' in data ? normalizeSettings(data['settings']) : null };
}

// ---------- Resume strength ----------

export interface Check {
  id: string;
  label: string;
  done: boolean;
  weight: number;
}

export function strength(r: Resume): { score: number; checks: Check[] } {
  const bullets = r.experience.flatMap((e) => splitBullets(e.bullets));
  const summaryLen = r.summary.trim().length;
  const checks: Check[] = [
    { id: 'header', label: 'Name and job title', done: !!r.name.trim() && !!r.title.trim(), weight: 15 },
    { id: 'contact', label: 'A valid email address', done: isEmail(r.email), weight: 15 },
    { id: 'summary', label: 'Summary of 150–600 characters', done: summaryLen >= 150 && summaryLen <= 600, weight: 15 },
    { id: 'experience', label: 'At least one role with bullet points', done: r.experience.some((e) => e.role.trim() && splitBullets(e.bullets).length > 0), weight: 20 },
    { id: 'numbers', label: 'Bullets with measurable results (numbers)', done: bullets.filter((b) => /\d/.test(b)).length >= 2, weight: 15 },
    { id: 'skills', label: 'Five or more skills', done: r.skills.length >= 5, weight: 10 },
    { id: 'education', label: 'Education added', done: r.education.some((e) => e.degree.trim() || e.school.trim()), weight: 10 },
  ];
  const score = checks.reduce((s, c) => s + (c.done ? c.weight : 0), 0);
  return { score, checks };
}
