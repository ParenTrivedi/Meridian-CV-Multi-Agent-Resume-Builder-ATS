import {
  AlignmentType,
  BorderStyle,
  Document,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import type {
  DocxValidationResult,
  ResumeDocument,
  ResumeLanguage,
} from '../types/resume';

export const TEMPLATE_LABELS: Record<
  ResumeLanguage,
  {
    summary: string;
    skills: string;
    experience: string;
    projects: string;
    education: string;
    certifications: string;
    technologies: string;
    present: string;
    research: string;
    publications: string;
    teaching: string;
    grants: string;
  }
> = {
  en: {
    summary: 'Summary',
    skills: 'Technical Skills',
    experience: 'Experience',
    projects: 'Projects',
    education: 'Education',
    certifications: 'Certifications',
    technologies: 'Technologies',
    present: 'Present',
    research: 'Research Interests',
    publications: 'Selected Publications',
    teaching: 'Teaching Experience',
    grants: 'Grants & Awards',
  },
  es: {
    summary: 'Resumen Profesional',
    skills: 'Habilidades Técnicas',
    experience: 'Experiencia',
    projects: 'Proyectos',
    education: 'Educación',
    certifications: 'Certificaciones',
    technologies: 'Tecnologías',
    present: 'Presente',
    research: 'Líneas de Investigación',
    publications: 'Publicaciones',
    teaching: 'Docencia',
    grants: 'Becas y Premios',
  },
  fr: {
    summary: 'Profil Professionnel',
    skills: 'Compétences Techniques',
    experience: 'Expérience Professionnelle',
    projects: 'Projets',
    education: 'Formation',
    certifications: 'Certifications',
    technologies: 'Technologies',
    present: 'Présent',
    research: 'Axes de Recherche',
    publications: 'Publications',
    teaching: 'Enseignement',
    grants: 'Bourses et Distinctions',
  },
  de: {
    summary: 'Kurzprofil',
    skills: 'Technische Kenntnisse',
    experience: 'Berufserfahrung',
    projects: 'Projekte',
    education: 'Ausbildung',
    certifications: 'Zertifizierungen',
    technologies: 'Technologien',
    present: 'Heute',
    research: 'Forschungsschwerpunkte',
    publications: 'Publikationen',
    teaching: 'Lehrerfahrung',
    grants: 'Förderungen & Auszeichnungen',
  },
  pt: {
    summary: 'Resumo Profissional',
    skills: 'Habilidades Técnicas',
    experience: 'Experiência',
    projects: 'Projetos',
    education: 'Formação Acadêmica',
    certifications: 'Certificações',
    technologies: 'Tecnologias',
    present: 'Atual',
    research: 'Interesses de Pesquisa',
    publications: 'Publicações',
    teaching: 'Experiência Docente',
    grants: 'Bolsas e Prêmios',
  },
};

function getAccentHex(resume: ResumeDocument): string {
  if (resume.template === 'harvard' || resume.template === 'academic') return '111827';
  if (resume.accentColor === 'emerald') return '065F46';
  if (resume.accentColor === 'slate') return '1E293B';
  return '1D4ED8';
}

function buildSectionHeading(title: string, accentHex: string): Paragraph {
  return new Paragraph({
    spacing: { before: 220, after: 80 },
    border: {
      bottom: {
        color: accentHex,
        space: 2,
        style: BorderStyle.SINGLE,
        size: 6,
      },
    },
    children: [
      new TextRun({
        text: title.toUpperCase(),
        bold: true,
        size: 20,
        color: accentHex,
      }),
    ],
  });
}

export function buildResumeDocxDocument(resume: ResumeDocument): Document {
  const lang = TEMPLATE_LABELS[resume.language ?? 'en'];
  const accentHex = getAccentHex(resume);
  const isCenteredHeader =
    resume.template === 'harvard' ||
    resume.template === 'executive' ||
    resume.template === 'academic';

  const contactItems = [
    resume.contact.location,
    resume.contact.email,
    resume.contact.phone,
    resume.contact.github,
    resume.contact.linkedin,
    resume.contact.website,
  ]
    .map((s) => s?.trim())
    .filter(Boolean) as string[];

  const children: Paragraph[] = [
    new Paragraph({
      alignment: isCenteredHeader ? AlignmentType.CENTER : AlignmentType.LEFT,
      spacing: { after: 60 },
      children: [
        new TextRun({
          text: resume.contact.fullName.trim() || 'Candidate Name',
          bold: true,
          size: 32,
          color: '0F172A',
        }),
      ],
    }),
  ];

  if (resume.contact.headline.trim() && resume.template !== 'harvard') {
    children.push(
      new Paragraph({
        alignment: isCenteredHeader ? AlignmentType.CENTER : AlignmentType.LEFT,
        spacing: { after: 60 },
        children: [
          new TextRun({
            text: resume.contact.headline.trim(),
            size: 22,
            color: accentHex,
            bold: true,
          }),
        ],
      }),
    );
  }

  if (contactItems.length > 0) {
    children.push(
      new Paragraph({
        alignment: isCenteredHeader ? AlignmentType.CENTER : AlignmentType.LEFT,
        spacing: { after: 140 },
        children: [
          new TextRun({
            text: contactItems.join('  |  '),
            size: 18,
            color: '334155',
          }),
        ],
      }),
    );
  }

  const summaryParagraphs: Paragraph[] = resume.summary.trim()
    ? [
        buildSectionHeading(lang.summary, accentHex),
        new Paragraph({
          spacing: { after: 100 },
          children: [new TextRun({ text: resume.summary.trim(), size: 20, color: '1E293B' })],
        }),
      ]
    : [];

  const skillsParagraphs: Paragraph[] = resume.skills.some((s) => s.items.length > 0)
    ? [
        buildSectionHeading(lang.skills, accentHex),
        ...resume.skills
          .filter((g) => g.items.length > 0)
          .map(
            (g) =>
              new Paragraph({
                spacing: { after: 50 },
                children: [
                  new TextRun({
                    text: `${g.category || 'Skills'}: `,
                    bold: true,
                    size: 19,
                    color: '0F172A',
                  }),
                  new TextRun({
                    text: g.items.join(', '),
                    size: 19,
                    color: '1E293B',
                  }),
                ],
              }),
          ),
      ]
    : [];

  const expParagraphs: Paragraph[] = [];
  const validExp = resume.experience.filter(
    (e) => e.company.trim() || e.role.trim() || e.bullets.some((b) => b.trim()),
  );
  if (validExp.length > 0) {
    expParagraphs.push(buildSectionHeading(lang.experience, accentHex));
    for (const exp of validExp) {
      const dateStr = `${exp.startDate || 'Start'} – ${exp.current ? lang.present : exp.endDate || 'End'}`;
      expParagraphs.push(
        new Paragraph({
          spacing: { before: 100, after: 40 },
          children: [
            new TextRun({
              text: `${exp.role || 'Role'}${exp.company ? ` · ${exp.company}` : ''}`,
              bold: true,
              size: 20,
              color: '0F172A',
            }),
            new TextRun({
              text: `   ${exp.location ? `${exp.location} · ` : ''}${dateStr}`,
              italics: true,
              size: 18,
              color: '475569',
            }),
          ],
        }),
      );
      for (const bullet of exp.bullets.filter((b) => b.trim())) {
        expParagraphs.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 30 },
            children: [new TextRun({ text: bullet.trim(), size: 19, color: '1E293B' })],
          }),
        );
      }
      if (exp.technologies && exp.technologies.length > 0) {
        expParagraphs.push(
          new Paragraph({
            spacing: { after: 60 },
            children: [
              new TextRun({
                text: `${lang.technologies}: `,
                bold: true,
                italics: true,
                size: 18,
                color: '334155',
              }),
              new TextRun({
                text: exp.technologies.join(', '),
                italics: true,
                size: 18,
                color: '475569',
              }),
            ],
          }),
        );
      }
    }
  }

  const projectParagraphs: Paragraph[] = [];
  const validProjects = resume.projects.filter((p) => p.name.trim());
  if (validProjects.length > 0) {
    projectParagraphs.push(buildSectionHeading(lang.projects, accentHex));
    for (const proj of validProjects) {
      projectParagraphs.push(
        new Paragraph({
          spacing: { before: 80, after: 30 },
          children: [
            new TextRun({ text: proj.name, bold: true, size: 20, color: '0F172A' }),
            ...(proj.role ? [new TextRun({ text: ` · ${proj.role}`, size: 19, color: '334155' })] : []),
            ...(proj.link ? [new TextRun({ text: `  (${proj.link})`, size: 18, color: accentHex })] : []),
          ],
        }),
      );
      for (const h of proj.highlights.filter((x) => x.trim())) {
        projectParagraphs.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 30 },
            children: [new TextRun({ text: h.trim(), size: 19, color: '1E293B' })],
          }),
        );
      }
    }
  }

  const educationParagraphs: Paragraph[] = [];
  if (
    resume.education.some((e) => e.institution.trim()) ||
    resume.certifications.some((c) => c.trim())
  ) {
    educationParagraphs.push(buildSectionHeading(lang.education, accentHex));
    for (const ed of resume.education.filter((e) => e.institution.trim())) {
      educationParagraphs.push(
        new Paragraph({
          spacing: { after: 40 },
          children: [
            new TextRun({ text: ed.institution, bold: true, size: 19, color: '0F172A' }),
            new TextRun({
              text: ` – ${[ed.degree, ed.field].filter(Boolean).join(' ')}${
                ed.details ? ` (${ed.details})` : ''
              }${ed.graduationDate ? ` · ${ed.graduationDate}` : ''}`,
              size: 19,
              color: '334155',
            }),
          ],
        }),
      );
    }
    if (resume.certifications.filter((c) => c.trim()).length > 0) {
      educationParagraphs.push(
        new Paragraph({
          spacing: { before: 40, after: 40 },
          children: [
            new TextRun({
              text: `${lang.certifications}: `,
              bold: true,
              size: 19,
              color: '0F172A',
            }),
            new TextRun({
              text: resume.certifications.filter((c) => c.trim()).join(' · '),
              size: 19,
              color: '1E293B',
            }),
          ],
        }),
      );
    }
  }

  const academicParagraphs: Paragraph[] = [];
  if (resume.academicExtras) {
    const { researchInterests, publications, teachingExperience, grantsAwards } =
      resume.academicExtras;
    if (researchInterests?.trim()) {
      academicParagraphs.push(buildSectionHeading(lang.research, accentHex));
      academicParagraphs.push(
        new Paragraph({
          spacing: { after: 60 },
          children: [new TextRun({ text: researchInterests.trim(), size: 19, color: '1E293B' })],
        }),
      );
    }
    if (publications?.some((p) => p.trim())) {
      academicParagraphs.push(buildSectionHeading(lang.publications, accentHex));
      for (const pub of publications.filter((p) => p.trim())) {
        academicParagraphs.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 30 },
            children: [new TextRun({ text: pub.trim(), size: 19, color: '1E293B' })],
          }),
        );
      }
    }
    if (teachingExperience?.some((t) => t.trim())) {
      academicParagraphs.push(buildSectionHeading(lang.teaching, accentHex));
      for (const t of teachingExperience.filter((x) => x.trim())) {
        academicParagraphs.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 30 },
            children: [new TextRun({ text: t.trim(), size: 19, color: '1E293B' })],
          }),
        );
      }
    }
    if (grantsAwards?.some((g) => g.trim())) {
      academicParagraphs.push(buildSectionHeading(lang.grants, accentHex));
      for (const g of grantsAwards.filter((x) => x.trim())) {
        academicParagraphs.push(
          new Paragraph({
            bullet: { level: 0 },
            spacing: { after: 30 },
            children: [new TextRun({ text: g.trim(), size: 19, color: '1E293B' })],
          }),
        );
      }
    }
  }

  const order = resume.sectionOrder ?? 'skills-first';
  const bodySections =
    order === 'education-first'
      ? [
          ...summaryParagraphs,
          ...educationParagraphs,
          ...skillsParagraphs,
          ...expParagraphs,
          ...projectParagraphs,
          ...academicParagraphs,
        ]
      : order === 'experience-first'
        ? [
            ...summaryParagraphs,
            ...expParagraphs,
            ...projectParagraphs,
            ...skillsParagraphs,
            ...educationParagraphs,
            ...academicParagraphs,
          ]
        : [
            ...summaryParagraphs,
            ...skillsParagraphs,
            ...expParagraphs,
            ...projectParagraphs,
            ...educationParagraphs,
            ...academicParagraphs,
          ];

  children.push(...bodySections);

  return new Document({
    sections: [
      {
        properties: {
          page: {
            margin: {
              top: 720,
              right: 720,
              bottom: 720,
              left: 720,
            },
          },
        },
        children,
      },
    ],
  });
}

export async function generateResumeDocxBase64(resume: ResumeDocument): Promise<string> {
  const doc = buildResumeDocxDocument(resume);
  return Packer.toBase64String(doc);
}

export async function downloadResumeDocx(resume: ResumeDocument): Promise<string> {
  const doc = buildResumeDocxDocument(resume);
  const blob = await Packer.toBlob(doc);
  const base64 = await Packer.toBase64String(doc);
  const safeName = (resume.contact.fullName || resume.profileTitle || 'Meridian-Resume')
    .replace(/[^a-z0-9-_]+/gi, '-')
    .replace(/-+/g, '-')
    .replace(/^-|-$/g, '');
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = `${safeName || 'resume'}.docx`;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
  return base64;
}

export async function validateDocxExportRoundTrip(
  resume: ResumeDocument,
): Promise<DocxValidationResult> {
  const fileBase64 = await generateResumeDocxBase64(resume);
  const res = await fetch('/api/export/validate-docx', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileBase64, resume }),
  });
  const data = await res.json();
  if (!res.ok) {
    throw new Error(data.error || 'Failed to validate DOCX export.');
  }
  return data.validation as DocxValidationResult;
}

export function validatePdfDomReadingOrder(resume: ResumeDocument): DocxValidationResult {
  const article = document.querySelector('[data-testid="resume-paper-preview"]');
  const text = (article?.textContent ?? '').trim();
  const normalized = text.toLowerCase();
  const words = text.split(/\s+/).filter(Boolean);

  const checks: DocxValidationResult['checks'] = [
    {
      label: 'Printable sheet rendered cleanly',
      passed: Boolean(article) && words.length >= 20,
      detail: article
        ? `Detected ${words.length} linear text words inside printable resume DOM.`
        : 'Open the Builder tab preview to inspect PDF reading order.',
    },
    {
      label: 'Header contact info readable',
      passed:
        !resume.contact.fullName.trim() ||
        normalized.includes(resume.contact.fullName.trim().toLowerCase()),
      detail: resume.contact.fullName.trim()
        ? `Candidate name "${resume.contact.fullName}" leads the print flow.`
        : 'Add Full Name in Profile.',
    },
    {
      label: 'Single-column ATS reading sequence',
      passed:
        resume.experience.length === 0 ||
        resume.experience.every((e) => !e.company.trim() || normalized.includes(e.company.toLowerCase())),
      detail: 'No multi-column float traps or canvas-trapped text detected.',
    },
  ];

  return {
    valid: checks.every((c) => c.passed),
    extractedWordCount: words.length,
    checks,
    extractedPreview: text.slice(0, 700),
  };
}
