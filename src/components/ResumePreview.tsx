import { useMemo, useState } from 'react';
import { Eye } from 'lucide-react';
import type { AccentTheme, DeterministicATSReport, ResumeDocument } from '../types/resume';
import { TEMPLATE_LABELS } from '../utils/docxExport';

interface ResumePreviewProps {
  resume: ResumeDocument;
  atsReport: DeterministicATSReport;
}

const ACCENT_MAP: Record<AccentTheme, { heading: string; rule: string; link: string }> = {
  cobalt: {
    heading: 'text-blue-800',
    rule: 'border-blue-800',
    link: 'text-blue-700',
  },
  slate: {
    heading: 'text-slate-900',
    rule: 'border-slate-800',
    link: 'text-slate-700',
  },
  emerald: {
    heading: 'text-emerald-800',
    rule: 'border-emerald-800',
    link: 'text-emerald-700',
  },
};

function HighlightedText({
  text,
  terms,
  enabled,
}: {
  text: string;
  terms: string[];
  enabled: boolean;
}) {
  const parts = useMemo(() => {
    if (!enabled || terms.length === 0 || !text) return [{ text, match: false }];
    const escaped = terms
      .slice()
      .sort((a, b) => b.length - a.length)
      .map((t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'));
    if (escaped.length === 0) return [{ text, match: false }];
    const regex = new RegExp(`(${escaped.join('|')})`, 'gi');
    const split = text.split(regex);
    return split.filter(Boolean).map((chunk) => ({
      text: chunk,
      match: terms.some((t) => t.toLowerCase() === chunk.toLowerCase()),
    }));
  }, [text, terms, enabled]);

  return (
    <>
      {parts.map((part, idx) =>
        part.match ? (
          <mark key={idx} className="rounded-xs bg-blue-100 px-0.5 text-blue-950">
            {part.text}
          </mark>
        ) : (
          <span key={idx}>{part.text}</span>
        ),
      )}
    </>
  );
}

export function ResumePreview({ resume, atsReport }: ResumePreviewProps) {
  const [highlightKeywords, setHighlightKeywords] = useState(false);

  const matchedTerms = useMemo(
    () => atsReport.keywords.filter((k) => k.matched).map((k) => k.term),
    [atsReport.keywords],
  );

  const isHarvard = resume.template === 'harvard';
  const isExecutive = resume.template === 'executive';
  const isCompact = resume.template === 'compact';
  const isAcademic = resume.template === 'academic';

  const accent =
    isHarvard || isAcademic
      ? { heading: 'text-slate-950', rule: 'border-slate-900', link: 'text-slate-900' }
      : ACCENT_MAP[resume.accentColor];

  const lang = TEMPLATE_LABELS[resume.language ?? 'en'] ?? TEMPLATE_LABELS.en;
  const sectionOrder = resume.sectionOrder ?? 'skills-first';

  const contactItems = [
    resume.contact.location,
    resume.contact.email,
    resume.contact.phone,
    resume.contact.github,
    resume.contact.linkedin,
    resume.contact.website,
  ].filter((item) => item && item.trim().length > 0);

  const headingClass =
    isHarvard || isAcademic
      ? 'border-b border-slate-900 pb-0.5 text-xs font-bold tracking-wide uppercase text-slate-950'
      : `border-b border-slate-200 pb-1 text-xs font-bold tracking-wide uppercase ${accent.heading}`;

  const summarySection = resume.summary.trim() ? (
    <section key="summary" className={isCompact || isHarvard ? 'mt-3.5' : 'mt-5'}>
      <h2 className={headingClass}>{lang.summary}</h2>
      <p className="mt-1.5 text-slate-800">
        <HighlightedText text={resume.summary} terms={matchedTerms} enabled={highlightKeywords} />
      </p>
    </section>
  ) : null;

  const skillsSection = resume.skills.some((s) => s.items.length > 0) ? (
    <section key="skills" className={isCompact || isHarvard ? 'mt-3.5' : 'mt-5'}>
      <h2 className={headingClass}>{lang.skills}</h2>
      <div className="mt-1.5 space-y-0.5">
        {resume.skills.map((group) => {
          if (group.items.length === 0) return null;
          return (
            <p key={group.id} className="text-slate-800">
              <span className="font-semibold text-slate-950">{group.category || 'Skills'}: </span>
              <HighlightedText
                text={group.items.join(', ')}
                terms={matchedTerms}
                enabled={highlightKeywords}
              />
            </p>
          );
        })}
      </div>
    </section>
  ) : null;

  const experienceSection = resume.experience.some(
    (e) => e.company.trim() || e.role.trim() || e.bullets.some((b) => b.trim()),
  ) ? (
    <section key="experience" className={isCompact || isHarvard ? 'mt-3.5' : 'mt-5'}>
      <h2 className={headingClass}>{lang.experience}</h2>
      <div className={isCompact || isHarvard ? 'mt-2 space-y-3' : 'mt-3 space-y-4'}>
        {resume.experience.map((exp) => {
          const validBullets = exp.bullets.filter((b) => b.trim());
          if (!exp.company.trim() && !exp.role.trim() && validBullets.length === 0) return null;
          return (
            <div key={exp.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-0.5">
                <div>
                  <span className="font-bold text-slate-950">{exp.role || 'Role Title'}</span>
                  {exp.company && (
                    <span className="text-slate-800">
                      {isHarvard || isAcademic ? `, ${exp.company}` : ` · ${exp.company}`}
                    </span>
                  )}
                  {(isHarvard || isAcademic) && exp.location && (
                    <span className="text-slate-700"> – {exp.location}</span>
                  )}
                </div>
                <div className="text-xs text-slate-700 italic tabular-nums">
                  {!(isHarvard || isAcademic) && exp.location ? `${exp.location} · ` : ''}
                  {exp.startDate || 'Start'} – {exp.current ? lang.present : exp.endDate || 'End'}
                </div>
              </div>
              {validBullets.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-800">
                  {validBullets.map((bullet, bIdx) => (
                    <li key={bIdx}>
                      <HighlightedText
                        text={bullet}
                        terms={matchedTerms}
                        enabled={highlightKeywords}
                      />
                    </li>
                  ))}
                </ul>
              )}
              {(exp.technologies ?? []).length > 0 && (
                <p className="mt-1 text-[11.5px] italic text-slate-600">
                  <span className="font-semibold text-slate-700">{lang.technologies}: </span>
                  <HighlightedText
                    text={(exp.technologies ?? []).join(', ')}
                    terms={matchedTerms}
                    enabled={highlightKeywords}
                  />
                </p>
              )}
            </div>
          );
        })}
      </div>
    </section>
  ) : null;

  const projectsSection = resume.projects.some((p) => p.name.trim()) ? (
    <section key="projects" className={isCompact || isHarvard ? 'mt-3.5' : 'mt-5'}>
      <h2 className={headingClass}>{lang.projects}</h2>
      <div className="mt-2 space-y-2">
        {resume.projects.map((proj) => {
          if (!proj.name.trim()) return null;
          return (
            <div key={proj.id}>
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="font-bold text-slate-950">{proj.name}</span>
                  {proj.role && <span className="text-slate-700"> · {proj.role}</span>}
                </div>
                {proj.link && <span className={`text-xs ${accent.link}`}>{proj.link}</span>}
              </div>
              {proj.highlights.filter((h) => h.trim()).length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-4 text-slate-800">
                  {proj.highlights
                    .filter((h) => h.trim())
                    .map((h, i) => (
                      <li key={i}>
                        <HighlightedText text={h} terms={matchedTerms} enabled={highlightKeywords} />
                      </li>
                    ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
    </section>
  ) : null;

  const educationSection =
    resume.education.some((e) => e.institution.trim()) ||
    resume.certifications.some((c) => c.trim()) ? (
      <section key="education" className={isCompact || isHarvard ? 'mt-3.5' : 'mt-5'}>
        <h2 className={headingClass}>{lang.education}</h2>
        <div className="mt-1.5 space-y-1.5">
          {resume.education.map((ed) => {
            if (!ed.institution.trim()) return null;
            return (
              <div key={ed.id} className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <span className="font-semibold text-slate-950">{ed.institution}</span>
                  {(ed.degree || ed.field) && (
                    <span className="text-slate-700">
                      {' '}
                      – {[ed.degree, ed.field].filter(Boolean).join(' ')}
                    </span>
                  )}
                  {ed.details && <span className="text-slate-600"> ({ed.details})</span>}
                </div>
                {ed.graduationDate && (
                  <span className="text-xs italic text-slate-700 tabular-nums">
                    {ed.graduationDate}
                  </span>
                )}
              </div>
            );
          })}
          {resume.certifications.filter((c) => c.trim()).length > 0 && (
            <p className="text-slate-800">
              <span className="font-semibold text-slate-950">{lang.certifications}: </span>
              {resume.certifications.filter((c) => c.trim()).join(' · ')}
            </p>
          )}
        </div>
      </section>
    ) : null;

  const academicSections = resume.academicExtras ? (
    <>
      {resume.academicExtras.researchInterests.trim() && (
        <section key="research" className="mt-4">
          <h2 className={headingClass}>{lang.research}</h2>
          <p className="mt-1.5 text-slate-800">{resume.academicExtras.researchInterests}</p>
        </section>
      )}
      {resume.academicExtras.publications.some((p) => p.trim()) && (
        <section key="publications" className="mt-4">
          <h2 className={headingClass}>{lang.publications}</h2>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-800">
            {resume.academicExtras.publications
              .filter((p) => p.trim())
              .map((pub, idx) => (
                <li key={idx}>{pub}</li>
              ))}
          </ul>
        </section>
      )}
      {resume.academicExtras.teachingExperience.some((t) => t.trim()) && (
        <section key="teaching" className="mt-4">
          <h2 className={headingClass}>{lang.teaching}</h2>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-800">
            {resume.academicExtras.teachingExperience
              .filter((t) => t.trim())
              .map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
          </ul>
        </section>
      )}
      {resume.academicExtras.grantsAwards.some((g) => g.trim()) && (
        <section key="grants" className="mt-4">
          <h2 className={headingClass}>{lang.grants}</h2>
          <ul className="mt-1.5 list-disc space-y-1 pl-4 text-slate-800">
            {resume.academicExtras.grantsAwards
              .filter((g) => g.trim())
              .map((item, idx) => (
                <li key={idx}>{item}</li>
              ))}
          </ul>
        </section>
      )}
    </>
  ) : null;

  const orderedSections =
    sectionOrder === 'education-first'
      ? [summarySection, educationSection, skillsSection, experienceSection, projectsSection]
      : sectionOrder === 'experience-first'
        ? [summarySection, experienceSection, projectsSection, skillsSection, educationSection]
        : [summarySection, skillsSection, experienceSection, projectsSection, educationSection];

  return (
    <div className="flex flex-col gap-3">
      <div className="no-print flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs text-slate-500">
          <span className="font-medium text-slate-700">Live ATS Paper Preview</span>
          <span aria-hidden="true">·</span>
          <span className="font-mono tabular-nums">{atsReport.stats.wordCount} words</span>
        </div>

        <button
          type="button"
          onClick={() => setHighlightKeywords((prev) => !prev)}
          aria-pressed={highlightKeywords}
          className={`inline-flex items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
            highlightKeywords
              ? 'border-blue-700 bg-blue-50 text-blue-800'
              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Eye className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{highlightKeywords ? 'Highlighting Matched Keywords' : 'Highlight Keywords'}</span>
        </button>
      </div>

      <article
        aria-label="Resume Preview Document"
        data-testid="resume-paper-preview"
        className={`print-only-container mx-auto w-full rounded-lg border border-slate-200 bg-white text-slate-900 shadow-xs ${
          isCompact || isHarvard
            ? 'p-7 text-[12.5px] leading-[1.42]'
            : 'p-8 sm:p-10 text-[13px] leading-[1.5]'
        } ${isExecutive || isAcademic ? 'font-serif' : 'font-sans'}`}
      >
        <header
          className={`${isExecutive || isHarvard || isAcademic ? 'text-center' : ''} ${
            isHarvard ? 'pb-2' : `border-b pb-4 ${accent.rule}`
          }`}
        >
          <h1
            className={`font-bold tracking-tight text-slate-950 ${
              isExecutive || isAcademic
                ? 'font-serif text-2xl'
                : isCompact || isHarvard
                  ? 'text-xl'
                  : 'text-2xl'
            }`}
          >
            {resume.contact.fullName.trim() || 'Your Full Name'}
          </h1>
          {resume.contact.headline.trim() && !isHarvard && (
            <p className={`mt-0.5 font-medium ${accent.heading} ${isCompact ? 'text-xs' : 'text-sm'}`}>
              {resume.contact.headline}
            </p>
          )}
          {contactItems.length > 0 && (
            <p
              className={`mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-slate-700 ${
                isExecutive || isHarvard || isAcademic ? 'justify-center' : ''
              }`}
            >
              {contactItems.map((item, idx) => (
                <span key={idx} className="inline-flex items-center gap-2">
                  <span>{item}</span>
                  {idx < contactItems.length - 1 && (
                    <span aria-hidden="true" className="text-slate-400">
                      {isHarvard || isAcademic ? '|' : '·'}
                    </span>
                  )}
                </span>
              ))}
            </p>
          )}
        </header>

        {orderedSections}
        {academicSections}
      </article>
    </div>
  );
}
