import { AbstractControl, FormArray, FormControl, FormGroup, NonNullableFormBuilder, ValidationErrors, Validators } from '@angular/forms';
import { Education, Experience, LIMITS, Resume, isEmail, isRangeInverted, parseList } from './lib/resume';

/** Strictly typed form model: every control is FormControl<string|boolean>, never `any`. */
export type ExperienceGroup = FormGroup<{
  role: FormControl<string>;
  company: FormControl<string>;
  location: FormControl<string>;
  start: FormControl<string>;
  end: FormControl<string>;
  current: FormControl<boolean>;
  bullets: FormControl<string>;
}>;

export type EducationGroup = FormGroup<{
  degree: FormControl<string>;
  school: FormControl<string>;
  start: FormControl<string>;
  end: FormControl<string>;
  note: FormControl<string>;
}>;

export type ResumeForm = FormGroup<{
  name: FormControl<string>;
  title: FormControl<string>;
  email: FormControl<string>;
  phone: FormControl<string>;
  location: FormControl<string>;
  website: FormControl<string>;
  summary: FormControl<string>;
  skills: FormControl<string>;
  languages: FormControl<string>;
  experience: FormArray<ExperienceGroup>;
  education: FormArray<EducationGroup>;
}>;

export type ResumeFormValue = ReturnType<ResumeForm['getRawValue']>;

/** Email is optional, but if given it must look like one. */
export const optionalEmail = (c: AbstractControl<string>): ValidationErrors | null =>
  c.value.trim() && !isEmail(c.value) ? { email: true } : null;

/** Group-level validator: end month must not be before start month. */
export const dateOrder = (g: AbstractControl): ValidationErrors | null => {
  const v = g.value as { start: string; end: string; current?: boolean };
  return !v.current && isRangeInverted(v.start, v.end) ? { range: true } : null;
};

export function experienceGroup(fb: NonNullableFormBuilder, e: Experience): ExperienceGroup {
  return fb.group(
    {
      role: fb.control(e.role, Validators.required),
      company: fb.control(e.company),
      location: fb.control(e.location),
      start: fb.control(e.start),
      end: fb.control(e.end),
      current: fb.control(e.current),
      bullets: fb.control(e.bullets),
    },
    { validators: dateOrder },
  );
}

export function educationGroup(fb: NonNullableFormBuilder, e: Education): EducationGroup {
  return fb.group(
    {
      degree: fb.control(e.degree),
      school: fb.control(e.school),
      start: fb.control(e.start),
      end: fb.control(e.end),
      note: fb.control(e.note),
    },
    { validators: dateOrder },
  );
}

export function buildResumeForm(fb: NonNullableFormBuilder, r: Resume): ResumeForm {
  return fb.group({
    name: fb.control(r.name, Validators.required),
    title: fb.control(r.title),
    email: fb.control(r.email, optionalEmail),
    phone: fb.control(r.phone),
    location: fb.control(r.location),
    website: fb.control(r.website),
    summary: fb.control(r.summary, Validators.maxLength(LIMITS.text)),
    skills: fb.control(r.skills.join(', ')),
    languages: fb.control(r.languages.join(', ')),
    experience: fb.array(r.experience.map((e) => experienceGroup(fb, e))),
    education: fb.array(r.education.map((e) => educationGroup(fb, e))),
  });
}

/** Replaces the whole form content (import, clear, undo) and emits one valueChanges. */
export function setResume(form: ResumeForm, fb: NonNullableFormBuilder, r: Resume): void {
  const { experience, education } = form.controls;
  experience.clear({ emitEvent: false });
  education.clear({ emitEvent: false });
  r.experience.forEach((e) => experience.push(experienceGroup(fb, e), { emitEvent: false }));
  r.education.forEach((e) => education.push(educationGroup(fb, e), { emitEvent: false }));
  form.patchValue({ ...r, skills: r.skills.join(', '), languages: r.languages.join(', ') });
  form.markAsPristine();
  form.markAsUntouched();
}

export function toResume(v: ResumeFormValue): Resume {
  return { ...v, skills: parseList(v.skills), languages: parseList(v.languages) };
}
