import {
  AIRequiredChange,
  AIResumeWriterResult,
  DeterministicATSReport,
  HygieneCheckItem,
  JDStrategyResult,
  JobCategoryScore,
  JobListing,
  JobMatchEvaluation,
  JobRequirementEvidence,
  KeywordMatchItem,
  ResumeDocument,
  RewriteProposal,
  VersionDiffEntry,
} from '../types/resume';

const KNOWN_SKILLS_LEXICON = [
  'TypeScript',
  'JavaScript',
  'React',
  'Next.js',
  'Node.js',
  'Python',
  'Go',
  'Java',
  'C++',
  'Rust',
  'SQL',
  'PostgreSQL',
  'MySQL',
  'MongoDB',
  'Redis',
  'GraphQL',
  'REST APIs',
  'REST',
  'gRPC',
  'WebSockets',
  'Docker',
  'Kubernetes',
  'Terraform',
  'AWS',
  'GCP',
  'Azure',
  'CI/CD',
  'GitHub Actions',
  'OpenTelemetry',
  'Datadog',
  'Playwright',
  'Vitest',
  'Jest',
  'Tailwind CSS',
  'HTML',
  'CSS',
  'LLM',
  'AI',
  'Machine Learning',
  'RAG',
  'System Design',
  'Microservices',
  'Distributed Systems',
  'Observability',
  'Accessibility',
  'Product Strategy',
  'Roadmap',
  'A/B Testing',
  'Amplitude',
  'Figma',
  'RBAC',
  'SSO',
  'SOC2',
  'PLG',
  'ARR',
  'GTM',
  'Agile',
  'Scrum',
  'NestJS',
  'FastAPI',
  'Django',
  'Spring Boot',
  'Elasticsearch',
  'DynamoDB',
  'Kafka',
  'RabbitMQ',
  'Hexagonal Architecture',
  'DDD',
  'CQRS',
  'SOLID',
  'HIPAA',
  'PCI-DSS',
  'SAP',
  'Stripe',
  'WebSocket',
];

const TOOL_TOKENS = new Set([
  'docker',
  'kubernetes',
  'terraform',
  'aws',
  'gcp',
  'azure',
  'ci/cd',
  'github actions',
  'opentelemetry',
  'datadog',
  'playwright',
  'vitest',
  'jest',
  'postgresql',
  'mysql',
  'mongodb',
  'redis',
  'elasticsearch',
  'dynamodb',
  'kafka',
  'rabbitmq',
  'graphql',
  'rest apis',
  'grpc',
  'websockets',
  'websocket',
  'stripe',
  'figma',
  'amplitude',
  'next.js',
  'nestjs',
  'fastapi',
  'django',
  'spring boot',
  'sap',
]);

const STRONG_ACTION_VERBS = new Set([
  // English (Harvard & r/EngineeringResumes)
  'accelerated',
  'achieved',
  'analyzed',
  'architected',
  'automated',
  'boosted',
  'built',
  'configured',
  'consolidated',
  'cut',
  'debugged',
  'decreased',
  'defined',
  'delivered',
  'deployed',
  'designed',
  'developed',
  'diagnosed',
  'directed',
  'documented',
  'drove',
  'eliminated',
  'established',
  'evaluated',
  'expanded',
  'generated',
  'grew',
  'identified',
  'implemented',
  'improved',
  'increased',
  'instrumented',
  'integrated',
  'launched',
  'led',
  'managed',
  'mentored',
  'migrated',
  'minimized',
  'modernized',
  'optimized',
  'owned',
  'partnered',
  'published',
  'reduced',
  'refactored',
  'resolved',
  'scaled',
  'shipped',
  'simplified',
  'standardized',
  'streamlined',
  'tested',
  'unlocked',
  'validated',
  // Spanish equivalents
  'arquitecté',
  'arquitecte',
  'automatice',
  'automaticé',
  'construí',
  'construi',
  'coordiné',
  'coordine',
  'desarrollé',
  'desarrolle',
  'desplegué',
  'desplegue',
  'diseñé',
  'disene',
  'escalé',
  'escale',
  'implementé',
  'implemente',
  'integré',
  'integre',
  'lideré',
  'lidere',
  'migré',
  'migre',
  'optimicé',
  'optimice',
  'reduje',
  'refactoricé',
  'refactorice',
  // French equivalents
  'conçu',
  'concu',
  'développé',
  'developpe',
  'déployé',
  'deploye',
  'optimisé',
  'optimise',
  'réduit',
  'reduit',
  'dirigé',
  'dirige',
  'automatisé',
  'automatise',
  'migré',
  'architecturé',
  'architecture',
  'livré',
  'livre',
  // German equivalents
  'entwickelt',
  'architektiert',
  'optimiert',
  'reduziert',
  'automatisiert',
  'migriert',
  'geleitet',
  'skaliert',
  'implementiert',
  'aufgebaut',
  // Portuguese equivalents
  'arquitetei',
  'desenvolvi',
  'implementei',
  'otimizei',
  'reduzi',
  'liderei',
  'automatizei',
  'migrei',
  'escalei',
  'construí',
]);

const WEAK_OR_SUPERFLUOUS_TERMS = [
  'responsible for',
  'helped',
  'worked on',
  'assisted',
  'handled',
  'utilized',
  'utilize',
  'leveraged',
  'leverage',
  'participated in',
  'was involved in',
  'spearheaded',
  'orchestrated',
  'pioneered',
  'revolutionized',
  'synergized',
  'fostered',
  'crafted',
  'innovated',
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'will', 'your',
  'our', 'are', 'you', 'who', 'can', 'all', 'not', 'but', 'into', 'such',
  'more', 'than', 'their', 'about', 'what', 'which', 'when', 'where', 'how',
  'work', 'working', 'team', 'teams', 'experience', 'years', 'strong', 'role',
  'ability', 'skills', 'build', 'building', 'including', 'across', 'using',
  'core', 'high', 'lead', 'seeking', 'responsibilities', 'requirements',
  'preferred', 'plus', 'production', 'software', 'product', 'engineer',
]);

function escapeRegex(input: string): string {
  return input.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function countTermOccurrences(haystack: string, term: string): number {
  const cleanTerm = term.trim();
  if (!cleanTerm || !haystack) return 0;
  const escaped = escapeRegex(cleanTerm);
  const startsWord = /^[A-Za-z0-9]/.test(cleanTerm);
  const endsWord = /[A-Za-z0-9]$/.test(cleanTerm);
  const pattern = `${startsWord ? '\\b' : ''}${escaped}${endsWord ? '\\b' : ''}`;
  const regex = new RegExp(pattern, 'gi');
  const matches = haystack.match(regex);
  return matches ? matches.length : 0;
}

export function bulletHasMetric(bullet: string): boolean {
  return /(\d+%|\$\d+|\d+[kmbKMB]\b|\b\d+x\b|\b\d+\s*(ms|s|sec|seconds|days|hours|months|quarters|users|accounts|requests|deployments|endpoints)\b|\b\d{2,}\b)/.test(
    bullet,
  );
}

export function bulletStartsWithStrongVerb(bullet: string): boolean {
  const firstWord =
    bullet.trim().replace(/^[^a-zA-Z\u00C0-\u017F]+/, '').split(/\s+/)[0]?.toLowerCase() ?? '';
  return STRONG_ACTION_VERBS.has(firstWord);
}

export function findWeakOrSuperfluousVerbs(bullet: string): string[] {
  const lower = bullet.toLowerCase();
  return WEAK_OR_SUPERFLUOUS_TERMS.filter((term) => {
    const escaped = escapeRegex(term);
    return new RegExp(`\\b${escaped}\\b`, 'i').test(lower);
  });
}

export function bulletHasPersonalPronoun(bullet: string): boolean {
  return /\b(i|my|me|we|our|us)\b/i.test(bullet);
}

export function resumeToPlainText(resume: ResumeDocument): string {
  const parts: string[] = [
    resume.contact.fullName,
    resume.contact.headline,
    resume.contact.email,
    resume.contact.phone,
    resume.contact.location,
    resume.summary,
  ];

  for (const exp of resume.experience) {
    parts.push(exp.role, exp.company, exp.location, ...exp.bullets, ...(exp.technologies ?? []));
  }
  for (const proj of resume.projects) {
    parts.push(proj.name, proj.role, ...proj.highlights);
  }
  for (const edu of resume.education) {
    parts.push(edu.institution, edu.degree, edu.field, edu.details);
  }
  for (const sk of resume.skills) {
    parts.push(sk.category, ...sk.items);
  }
  parts.push(...resume.certifications);
  if (resume.academicExtras) {
    parts.push(
      resume.academicExtras.researchInterests,
      ...resume.academicExtras.publications,
      ...resume.academicExtras.teachingExperience,
      ...resume.academicExtras.grantsAwards,
    );
  }

  return parts.filter(Boolean).join('\n');
}

export function extractJobKeywords(
  jdText: string,
  jdStrategy?: JDStrategyResult,
): { term: string; tier: 'core' | 'preferred' }[] {
  const seen = new Map<string, { term: string; tier: 'core' | 'preferred' }>();

  if (jdStrategy) {
    for (const skill of jdStrategy.coreSkills) {
      const key = skill.trim().toLowerCase();
      if (key && !seen.has(key)) seen.set(key, { term: skill.trim(), tier: 'core' });
    }
    for (const comp of jdStrategy.domainCompetencies) {
      const key = comp.trim().toLowerCase();
      if (key && !seen.has(key)) seen.set(key, { term: comp.trim(), tier: 'core' });
    }
    for (const pref of jdStrategy.preferredSkills) {
      const key = pref.trim().toLowerCase();
      if (key && !seen.has(key)) seen.set(key, { term: pref.trim(), tier: 'preferred' });
    }
  }

  if (jdText.trim()) {
    for (const known of KNOWN_SKILLS_LEXICON) {
      const count = countTermOccurrences(jdText, known);
      if (count > 0) {
        const key = known.toLowerCase();
        if (!seen.has(key)) {
          const lowerJd = jdText.toLowerCase();
          const prefIndex = lowerJd.indexOf('preferred');
          const firstMatchIdx = lowerJd.indexOf(key);
          const isPreferredOnly = prefIndex !== -1 && firstMatchIdx > prefIndex && count === 1;
          seen.set(key, { term: known, tier: isPreferredOnly ? 'preferred' : 'core' });
        }
      }
    }

    if (seen.size < 6) {
      const tokens = jdText.match(/\b[A-Za-z][A-Za-z0-9+#.-]{2,20}\b/g) ?? [];
      const freq = new Map<string, { raw: string; count: number }>();
      for (const tok of tokens) {
        const lower = tok.toLowerCase();
        if (STOP_WORDS.has(lower)) continue;
        const prev = freq.get(lower);
        freq.set(lower, { raw: prev?.raw ?? tok, count: (prev?.count ?? 0) + 1 });
      }
      const ranked = Array.from(freq.entries())
        .filter(([, v]) => v.count >= 2 || /^[A-Z0-9]{2,}/.test(v.raw))
        .sort((a, b) => b[1].count - a[1].count)
        .slice(0, 12);
      for (const [key, val] of ranked) {
        if (!seen.has(key)) {
          seen.set(key, { term: val.raw, tier: val.count >= 2 ? 'core' : 'preferred' });
        }
      }
    }
  }

  return Array.from(seen.values()).slice(0, 28);
}

export function evaluateResumeATS(resume: ResumeDocument): DeterministicATSReport {
  const jdText = `${resume.targetJob.title}\n${resume.targetJob.description}`.trim();
  const extracted = extractJobKeywords(jdText, resume.agentReport?.jdStrategy);

  const summaryText = resume.summary;
  const experienceText = resume.experience
    .map((e) => `${e.role} ${e.company} ${e.bullets.join(' ')} ${(e.technologies ?? []).join(' ')}`)
    .join('\n');
  const skillsText = resume.skills.map((s) => `${s.category} ${s.items.join(' ')}`).join('\n');
  const projectsText = resume.projects.map((p) => `${p.name} ${p.highlights.join(' ')}`).join('\n');
  const fullText = resumeToPlainText(resume);

  const keywords: KeywordMatchItem[] = extracted.map(({ term, tier }) => {
    const locations: string[] = [];
    if (countTermOccurrences(summaryText, term) > 0) locations.push('Summary');
    if (countTermOccurrences(experienceText, term) > 0) locations.push('Experience');
    if (countTermOccurrences(skillsText, term) > 0) locations.push('Skills');
    if (countTermOccurrences(projectsText, term) > 0) locations.push('Projects');

    const matchCount = countTermOccurrences(fullText, term);
    return {
      term,
      tier,
      matched: matchCount > 0,
      matchCount,
      locations,
    };
  });

  let keywordScore = 0;
  if (keywords.length > 0) {
    let totalWeight = 0;
    let matchedWeight = 0;
    for (const kw of keywords) {
      const w = kw.tier === 'core' ? 1.5 : 1.0;
      totalWeight += w;
      if (kw.matched) matchedWeight += w;
    }
    keywordScore = Math.round((matchedWeight / totalWeight) * 100);
  } else {
    const skillCount = resume.skills.reduce((acc, g) => acc + g.items.length, 0);
    keywordScore = Math.min(100, skillCount * 8);
  }

  const allBullets = [
    ...resume.experience.flatMap((e) => e.bullets),
    ...resume.projects.flatMap((p) => p.highlights),
  ]
    .map((b) => b.trim())
    .filter(Boolean);

  const quantifiedBullets = allBullets.filter(bulletHasMetric);
  const strongVerbBullets = allBullets.filter(bulletStartsWithStrongVerb);
  const quantificationRate =
    allBullets.length > 0 ? Math.round((quantifiedBullets.length / allBullets.length) * 100) : 0;
  const verbRate =
    allBullets.length > 0 ? Math.round((strongVerbBullets.length / allBullets.length) * 100) : 0;
  const impactScore =
    allBullets.length === 0 ? 0 : Math.min(100, Math.round(quantificationRate * 0.65 + verbRate * 0.35));

  const hasName = resume.contact.fullName.trim().length > 1;
  const hasEmail = /\S+@\S+\.\S+/.test(resume.contact.email);
  const hasPhoneOrLink =
    resume.contact.phone.trim().length > 4 ||
    resume.contact.linkedin.trim().length > 4 ||
    resume.contact.website.trim().length > 4;
  const hasSummary = resume.summary.trim().length >= 40;
  const hasExperience = resume.experience.some((e) => e.company.trim() && e.role.trim() && e.bullets.some((b) => b.trim()));
  const hasEducation = resume.education.some((ed) => ed.institution.trim());
  const hasSkills = resume.skills.some((s) => s.items.length >= 3);

  const completenessPoints = [hasName, hasEmail, hasPhoneOrLink, hasSummary, hasExperience, hasEducation, hasSkills];
  const completenessScore = Math.round(
    (completenessPoints.filter(Boolean).length / completenessPoints.length) * 100,
  );

  const words = fullText.trim().split(/\s+/).filter(Boolean);
  const wordCount = words.length;
  let lengthScore = 100;
  if (wordCount < 150) lengthScore = 35;
  else if (wordCount < 280) lengthScore = 70;
  else if (wordCount > 1100) lengthScore = 75;

  const avgBulletWords =
    allBullets.length > 0
      ? allBullets.reduce((sum, b) => sum + b.split(/\s+/).length, 0) / allBullets.length
      : 0;
  const bulletReadabilityScore =
    allBullets.length === 0 ? 40 : avgBulletWords >= 10 && avgBulletWords <= 34 ? 100 : 75;
  const formattingScore = Math.round(lengthScore * 0.6 + bulletReadabilityScore * 0.4);

  const overallScore = Math.round(
    keywordScore * 0.45 + impactScore * 0.25 + completenessScore * 0.15 + formattingScore * 0.15,
  );

  const hygieneChecks: HygieneCheckItem[] = [
    {
      id: 'contact',
      label: 'Contact & Recruiter Links',
      status: hasName && hasEmail && hasPhoneOrLink ? 'pass' : hasName || hasEmail ? 'warn' : 'fail',
      detail:
        hasName && hasEmail && hasPhoneOrLink
          ? 'Name, valid email, and phone/portfolio links are parseable.'
          : 'Add full name, valid email address, and phone or LinkedIn URL.',
    },
    {
      id: 'summary',
      label: 'Executive Summary',
      status: hasSummary ? 'pass' : resume.summary.trim().length > 0 ? 'warn' : 'fail',
      detail: hasSummary
        ? `${resume.summary.trim().split(/\s+/).length} words framing core domain expertise.`
        : 'Add a 2–3 sentence summary aligned with the target role.',
    },
    {
      id: 'quantification',
      label: 'Quantified Impact Bullets',
      status: quantificationRate >= 60 ? 'pass' : quantificationRate >= 30 ? 'warn' : 'fail',
      detail:
        allBullets.length === 0
          ? 'No experience bullets added yet.'
          : `${quantifiedBullets.length} of ${allBullets.length} bullets (${quantificationRate}%) include measurable metrics.`,
    },
    {
      id: 'verbs',
      label: 'Action Verb Leadership',
      status: verbRate >= 70 ? 'pass' : verbRate >= 40 ? 'warn' : 'fail',
      detail:
        allBullets.length === 0
          ? 'Add accomplishment bullets starting with strong past-tense verbs.'
          : `${strongVerbBullets.length} of ${allBullets.length} bullets open with strong action verbs.`,
    },
    {
      id: 'length',
      label: 'ATS Document Length',
      status: wordCount >= 280 && wordCount <= 950 ? 'pass' : wordCount >= 150 ? 'warn' : 'fail',
      detail: `${wordCount} total words (recommended 300–850 words for 1–2 pages).`,
    },
    {
      id: 'jd-match',
      label: 'Target Job Keyword Coverage',
      status:
        keywords.length === 0
          ? 'warn'
          : keywordScore >= 75
            ? 'pass'
            : keywordScore >= 45
              ? 'warn'
              : 'fail',
      detail:
        keywords.length === 0
          ? 'Paste a target job description to unlock keyword gap scoring.'
          : `${keywords.filter((k) => k.matched).length} of ${keywords.length} target keywords detected.`,
    },
    {
      id: 'weak-verbs',
      label: 'Weak & Cliché Verb Audit',
      status: (() => {
        const flagged = allBullets.flatMap((b) => findWeakOrSuperfluousVerbs(b));
        return flagged.length === 0 ? 'pass' : flagged.length <= 2 ? 'warn' : 'fail';
      })(),
      detail: (() => {
        const flagged = Array.from(new Set(allBullets.flatMap((b) => findWeakOrSuperfluousVerbs(b))));
        return flagged.length === 0
          ? 'Zero passive ("helped", "worked on") or superfluous ("utilized", "spearheaded") verbs.'
          : `Replace flagged phrasing: ${flagged.slice(0, 4).join(', ')}.`;
      })(),
    },
    {
      id: 'pronouns-voice',
      label: 'Pronoun-Free Active Voice',
      status: allBullets.some(bulletHasPersonalPronoun) ? 'warn' : 'pass',
      detail: allBullets.some(bulletHasPersonalPronoun)
        ? 'Remove first-person pronouns (I, my, we, our) from experience bullets.'
        : 'All experience bullets omit first-person pronouns per Harvard resume style.',
    },
  ];

  return {
    overallScore,
    breakdown: {
      keywordScore,
      impactScore,
      completenessScore,
      formattingScore,
    },
    keywords,
    hygieneChecks,
    stats: {
      wordCount,
      bulletCount: allBullets.length,
      quantifiedBulletCount: quantifiedBullets.length,
      quantificationRate,
      matchedKeywordCount: keywords.filter((k) => k.matched).length,
      totalKeywordCount: keywords.length,
    },
  };
}

export function addKeywordToResumeSkills(resume: ResumeDocument, keyword: string): ResumeDocument {
  const trimmed = keyword.trim();
  if (!trimmed) return resume;

  const alreadyExists = resume.skills.some((group) =>
    group.items.some((item) => item.toLowerCase() === trimmed.toLowerCase()),
  );
  if (alreadyExists) return resume;

  const nextSkills =
    resume.skills.length > 0
      ? resume.skills.map((group, idx) =>
          idx === 0 ? { ...group, items: [...group.items, trimmed] } : group,
        )
      : [{ id: `sk-${Date.now()}`, category: 'Target Skills', items: [trimmed] }];

  return {
    ...resume,
    updatedAt: new Date().toISOString(),
    skills: nextSkills,
  };
}

export function applyRewriteProposal(resume: ResumeDocument, proposalId: string): ResumeDocument {
  const report = resume.agentReport;
  if (!report) return resume;

  const proposal = report.rewriteProposals.find((p) => p.id === proposalId);
  if (!proposal || proposal.status === 'accepted') return resume;

  let nextSummary = resume.summary;
  let nextExperience = resume.experience;

  if (proposal.targetType === 'summary') {
    nextSummary = proposal.proposedText;
  } else if (
    proposal.targetType === 'bullet' &&
    proposal.experienceId &&
    typeof proposal.bulletIndex === 'number'
  ) {
    nextExperience = resume.experience.map((exp) => {
      if (exp.id !== proposal.experienceId) return exp;
      const updatedBullets = [...exp.bullets];
      if (proposal.bulletIndex! >= 0 && proposal.bulletIndex! < updatedBullets.length) {
        updatedBullets[proposal.bulletIndex!] = proposal.proposedText;
      }
      return { ...exp, bullets: updatedBullets };
    });
  }

  return {
    ...resume,
    updatedAt: new Date().toISOString(),
    summary: nextSummary,
    experience: nextExperience,
    agentReport: {
      ...report,
      rewriteProposals: report.rewriteProposals.map((p) =>
        p.id === proposalId ? { ...p, status: 'accepted' as const } : p,
      ),
    },
  };
}

function findEvidenceSnippet(
  resume: ResumeDocument,
  term: string,
): { matched: boolean; snippet?: string; location?: string } {
  for (const exp of resume.experience) {
    for (const bullet of exp.bullets) {
      if (countTermOccurrences(bullet, term) > 0) {
        return {
          matched: true,
          snippet: bullet.length > 120 ? `${bullet.slice(0, 117)}...` : bullet,
          location: `${exp.role || 'Role'} @ ${exp.company || 'Company'}`,
        };
      }
    }
    if ((exp.technologies ?? []).some((t) => countTermOccurrences(t, term) > 0)) {
      return {
        matched: true,
        snippet: `Technologies: ${(exp.technologies ?? []).join(', ')}`,
        location: `${exp.company || 'Experience'} Tech Stack`,
      };
    }
  }
  for (const proj of resume.projects) {
    for (const h of proj.highlights) {
      if (countTermOccurrences(h, term) > 0) {
        return {
          matched: true,
          snippet: h.length > 120 ? `${h.slice(0, 117)}...` : h,
          location: `Project: ${proj.name}`,
        };
      }
    }
  }
  if (resume.summary && countTermOccurrences(resume.summary, term) > 0) {
    return {
      matched: true,
      snippet: resume.summary.length > 120 ? `${resume.summary.slice(0, 117)}...` : resume.summary,
      location: 'Summary',
    };
  }
  for (const sk of resume.skills) {
    if (sk.items.some((i) => countTermOccurrences(i, term) > 0)) {
      return {
        matched: true,
        snippet: `${sk.category}: ${sk.items.join(', ')}`,
        location: 'Skills',
      };
    }
  }
  return { matched: false };
}

export function evaluateResumeAgainstJob(
  resume: ResumeDocument,
  job: JobListing,
): JobMatchEvaluation {
  const fullText = resumeToPlainText(resume);
  const coreList =
    job.requiredSkills.length > 0
      ? job.requiredSkills
      : extractJobKeywords(job.description)
          .filter((k) => k.tier === 'core')
          .map((k) => k.term);
  const prefList =
    job.preferredSkills.length > 0
      ? job.preferredSkills
      : extractJobKeywords(job.description)
          .filter((k) => k.tier === 'preferred')
          .map((k) => k.term);

  const matchedSkills: string[] = [];
  const missingCoreSkills: string[] = [];
  const missingPreferredSkills: string[] = [];
  const evidenceSnippets: JobRequirementEvidence[] = [];

  let totalWeight = 0;
  let matchedWeight = 0;

  for (const term of coreList) {
    totalWeight += 1.5;
    const ev = findEvidenceSnippet(resume, term);
    const isTool = TOOL_TOKENS.has(term.toLowerCase());
    if (ev.matched || countTermOccurrences(fullText, term) > 0) {
      matchedWeight += 1.5;
      matchedSkills.push(term);
      evidenceSnippets.push({
        requirement: term,
        category: isTool ? 'tools' : 'skills',
        matched: true,
        snippet: ev.snippet,
        location: ev.location,
      });
    } else {
      missingCoreSkills.push(term);
      evidenceSnippets.push({
        requirement: term,
        category: isTool ? 'tools' : 'skills',
        matched: false,
      });
    }
  }

  for (const term of prefList) {
    totalWeight += 1.0;
    const ev = findEvidenceSnippet(resume, term);
    const isTool = TOOL_TOKENS.has(term.toLowerCase());
    if (ev.matched || countTermOccurrences(fullText, term) > 0) {
      matchedWeight += 1.0;
      matchedSkills.push(term);
      evidenceSnippets.push({
        requirement: term,
        category: isTool ? 'tools' : 'skills',
        matched: true,
        snippet: ev.snippet,
        location: ev.location,
      });
    } else {
      missingPreferredSkills.push(term);
      evidenceSnippets.push({
        requirement: term,
        category: isTool ? 'tools' : 'skills',
        matched: false,
      });
    }
  }

  const keywordMatchPercent =
    totalWeight > 0 ? Math.round((matchedWeight / totalWeight) * 100) : 0;

  // 1) Skills Category (30%)
  const skillsScore = keywordMatchPercent;

  // 2) Tools Category (10%)
  const allJobTerms = [...coreList, ...prefList];
  const toolTerms = allJobTerms.filter((t) => TOOL_TOKENS.has(t.toLowerCase()));
  const toolsMatched = toolTerms.filter((t) => countTermOccurrences(fullText, t) > 0);
  const toolsScore =
    toolTerms.length > 0 ? Math.round((toolsMatched.length / toolTerms.length) * 100) : skillsScore;

  // 3) Experience Category (25%)
  const allBullets = [
    ...resume.experience.flatMap((e) => e.bullets),
    ...resume.projects.flatMap((p) => p.highlights),
  ]
    .map((b) => b.trim())
    .filter(Boolean);

  const quantifiedCount = allBullets.filter(bulletHasMetric).length;
  const strongVerbCount = allBullets.filter(bulletStartsWithStrongVerb).length;
  const weakVerbHits = allBullets.flatMap(findWeakOrSuperfluousVerbs).length;
  const quantificationRate =
    allBullets.length > 0 ? (quantifiedCount / allBullets.length) * 100 : 0;
  const verbRate = allBullets.length > 0 ? (strongVerbCount / allBullets.length) * 100 : 0;

  const hasName = resume.contact.fullName.trim().length > 1;
  const hasEmail = /\S+@\S+\.\S+/.test(resume.contact.email);
  const hasExperience = resume.experience.some((e) => e.company.trim() && e.bullets.some((b) => b.trim()));

  let experienceQuality = 0;
  if (hasExperience && allBullets.length > 0) {
    const metricPts = quantificationRate >= 70 ? 50 : Math.round((quantificationRate / 70) * 50);
    const verbPts =
      verbRate >= 70 && weakVerbHits === 0
        ? 50
        : Math.max(0, Math.round((verbRate / 70) * 50) - weakVerbHits * 10);
    experienceQuality = Math.min(100, metricPts + verbPts);
  }
  const experienceScore =
    missingCoreSkills.length === 0 && missingPreferredSkills.length === 0
      ? experienceQuality
      : Math.round(experienceQuality * 0.7 + skillsScore * 0.3);

  // 4) Responsibilities Category (20%)
  const responsibilitiesScore = Math.round(skillsScore * 0.75 + experienceQuality * 0.25);

  // 5) Education Category (10%)
  const hasEducation = resume.education.some((ed) => ed.institution.trim().length > 0);
  const jdLower = job.description.toLowerCase();
  const requiresPhd = /\bph\.?d\b|\bdoctorate\b/.test(jdLower);
  const hasPhd = resume.education.some((ed) => /\bph\.?d\b|\bdoctorate\b/i.test(ed.degree));
  const educationScore = requiresPhd
    ? hasPhd
      ? 100
      : hasEducation
        ? 50
        : 0
    : hasEducation
      ? 100
      : hasName && hasEmail
        ? 75
        : 40;

  // 6) Certifications & Compliance Category (5%)
  const certKeywords = ['AWS Certified', 'CKA', 'CISSP', 'PMP', 'HIPAA', 'PCI-DSS', 'SOC2'];
  const requestedCerts = certKeywords.filter((c) => countTermOccurrences(job.description, c) > 0);
  const matchedCerts = requestedCerts.filter((c) => countTermOccurrences(fullText, c) > 0);
  const certificationsScore =
    requestedCerts.length > 0
      ? Math.round((matchedCerts.length / requestedCerts.length) * 100)
      : resume.certifications.length > 0 || (hasName && hasEmail)
        ? 100
        : 60;

  const categoryBreakdown: JobCategoryScore[] = [
    {
      category: 'skills',
      label: 'Core & Preferred Skills',
      weight: 30,
      score: skillsScore,
      weightedContribution: Number(((skillsScore * 30) / 100).toFixed(1)),
      evidence: matchedSkills.slice(0, 5),
    },
    {
      category: 'experience',
      label: 'Work Experience & Impact',
      weight: 25,
      score: experienceScore,
      weightedContribution: Number(((experienceScore * 25) / 100).toFixed(1)),
      evidence: [
        `${resume.experience.length} roles · ${Math.round(quantificationRate)}% quantified bullets`,
      ],
    },
    {
      category: 'responsibilities',
      label: 'Responsibilities Alignment',
      weight: 20,
      score: responsibilitiesScore,
      weightedContribution: Number(((responsibilitiesScore * 20) / 100).toFixed(1)),
      evidence: evidenceSnippets
        .filter((e) => e.matched && e.location)
        .slice(0, 3)
        .map((e) => `${e.requirement} in ${e.location}`),
    },
    {
      category: 'tools',
      label: 'Tools & Infrastructure',
      weight: 10,
      score: toolsScore,
      weightedContribution: Number(((toolsScore * 10) / 100).toFixed(1)),
      evidence: toolsMatched.slice(0, 4),
    },
    {
      category: 'education',
      label: 'Education & Foundations',
      weight: 10,
      score: educationScore,
      weightedContribution: Number(((educationScore * 10) / 100).toFixed(1)),
      evidence: resume.education
        .filter((ed) => ed.institution.trim())
        .map((ed) => `${ed.degree} ${ed.field} · ${ed.institution}`.trim()),
    },
    {
      category: 'certifications',
      label: 'Certifications & Compliance',
      weight: 5,
      score: certificationsScore,
      weightedContribution: Number(((certificationsScore * 5) / 100).toFixed(1)),
      evidence:
        matchedCerts.length > 0
          ? matchedCerts
          : resume.certifications.length > 0
            ? resume.certifications
            : ['No blocking certifications required'],
    },
  ];

  const matchPercent = Math.max(
    0,
    Math.min(
      100,
      Math.round(
        categoryBreakdown.reduce((sum, item) => sum + (item.score * item.weight) / 100, 0),
      ),
    ),
  );

  const bucket: JobMatchEvaluation['bucket'] =
    matchPercent === 100 ? 'perfect' : matchPercent > 60 ? 'strong' : 'needs-work';

  const deterministicPros: string[] = [];
  if (matchedSkills.length > 0) {
    deterministicPros.push(
      `Matches ${matchedSkills.length} of ${coreList.length + prefList.length} target skills (${matchedSkills.slice(0, 6).join(', ')}).`,
    );
  }
  if (quantificationRate >= 70) {
    deterministicPros.push(
      `${Math.round(quantificationRate)}% of resume bullets include concrete scale or impact metrics.`,
    );
  }
  if (verbRate >= 70 && weakVerbHits === 0) {
    deterministicPros.push('Strong active-voice Harvard action verbs with zero cliché phrasing.');
  }
  if (hasExperience && resume.skills.some((s) => s.items.length >= 3)) {
    deterministicPros.push('Core work experience and categorized technical skills are ATS-parseable.');
  }

  const deterministicCons: string[] = [];
  if (missingCoreSkills.length > 0) {
    deterministicCons.push(
      `Missing ${missingCoreSkills.length} core requirement${missingCoreSkills.length > 1 ? 's' : ''}: ${missingCoreSkills.join(', ')}.`,
    );
  }
  if (missingPreferredSkills.length > 0) {
    deterministicCons.push(
      `Missing ${missingPreferredSkills.length} preferred skill${missingPreferredSkills.length > 1 ? 's' : ''}: ${missingPreferredSkills.join(', ')}.`,
    );
  }
  if (quantificationRate < 70 && allBullets.length > 0) {
    deterministicCons.push(
      `Only ${Math.round(quantificationRate)}% of bullets are quantified (70%+ needed for 100% score).`,
    );
  }
  if (weakVerbHits > 0) {
    deterministicCons.push(
      `Contains ${weakVerbHits} weak or superfluous verb phrase${weakVerbHits > 1 ? 's' : ''} that lower recruiter score.`,
    );
  }
  if (!hasExperience) {
    deterministicCons.push('No detailed work experience bullets added yet.');
  }

  return {
    jobId: job.id,
    matchPercent,
    keywordMatchPercent,
    bucket,
    matchedSkills,
    missingCoreSkills,
    missingPreferredSkills,
    deterministicPros,
    deterministicCons,
    categoryBreakdown,
    evidenceSnippets,
  };
}

export function applyAIRequiredChange(
  resume: ResumeDocument,
  change: AIRequiredChange,
): ResumeDocument {
  let updated: ResumeDocument = { ...resume, updatedAt: new Date().toISOString() };

  for (const kw of change.keywordsToAdd ?? []) {
    updated = addKeywordToResumeSkills(updated, kw);
  }

  if (change.area === 'headline' && change.suggestedValue.trim()) {
    updated = {
      ...updated,
      contact: { ...updated.contact, headline: change.suggestedValue.trim() },
    };
  } else if (change.area === 'summary' && change.suggestedValue.trim()) {
    updated = {
      ...updated,
      summary: change.suggestedValue.trim(),
    };
  } else if (change.area === 'experience' && change.suggestedValue.trim()) {
    const targetExp =
      updated.experience.find((e) => e.id === change.experienceId) ?? updated.experience[0];
    if (targetExp) {
      updated = {
        ...updated,
        experience: updated.experience.map((exp) => {
          if (exp.id !== targetExp.id) return exp;
          const nextBullets = [...exp.bullets];
          if (
            typeof change.bulletIndex === 'number' &&
            change.bulletIndex >= 0 &&
            change.bulletIndex < nextBullets.length
          ) {
            nextBullets[change.bulletIndex] = change.suggestedValue.trim();
          } else {
            nextBullets.push(change.suggestedValue.trim());
          }
          return { ...exp, bullets: nextBullets };
        }),
      };
    }
  } else if (change.area === 'skills' && change.suggestedValue.trim() && (change.keywordsToAdd?.length ?? 0) === 0) {
    const items = change.suggestedValue
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const item of items) {
      updated = addKeywordToResumeSkills(updated, item);
    }
  }

  return updated;
}

export function applyAIResumeDraft(
  resume: ResumeDocument,
  draft: AIResumeWriterResult,
  sections?: Array<'headline' | 'summary' | 'experience' | 'projects' | 'skills'>,
): ResumeDocument {
  const applyAll = !sections || sections.length === 0;
  const should = (s: 'headline' | 'summary' | 'experience' | 'projects' | 'skills') =>
    applyAll || sections!.includes(s);

  return {
    ...resume,
    updatedAt: new Date().toISOString(),
    contact: should('headline') && draft.headline.trim()
      ? { ...resume.contact, headline: draft.headline.trim() }
      : resume.contact,
    summary: should('summary') && draft.summary.trim() ? draft.summary.trim() : resume.summary,
    experience:
      should('experience') && draft.experience.length > 0
        ? draft.experience.map((e, idx) => ({
            ...e,
            id: e.id || `ai-exp-${Date.now()}-${idx}`,
            bullets: e.bullets.length > 0 ? e.bullets : [''],
          }))
        : resume.experience,
    projects:
      should('projects') && draft.projects.length > 0
        ? draft.projects.map((p, idx) => ({
            ...p,
            id: p.id || `ai-proj-${Date.now()}-${idx}`,
          }))
        : resume.projects,
    skills:
      should('skills') && draft.skills.length > 0
        ? draft.skills.map((s, idx) => ({
            ...s,
            id: s.id || `ai-sk-${Date.now()}-${idx}`,
          }))
        : resume.skills,
  };
}

export function syncMasterIntoDerived(
  master: ResumeDocument,
  derived: ResumeDocument,
  options: { syncContact?: boolean; syncExperience?: boolean; syncSkills?: boolean; syncEducation?: boolean } = {
    syncContact: true,
    syncExperience: true,
    syncSkills: true,
    syncEducation: true,
  },
): ResumeDocument {
  if (master.id === derived.id) return derived;
  const now = new Date().toISOString();
  let nextSkills = structuredClone(derived.skills);
  if (options.syncSkills) {
    for (const mGroup of master.skills) {
      const targetIdx = nextSkills.findIndex(
        (g) => g.category.toLowerCase() === mGroup.category.toLowerCase(),
      );
      if (targetIdx >= 0) {
        const merged = Array.from(new Set([...nextSkills[targetIdx].items, ...mGroup.items]));
        nextSkills[targetIdx] = { ...nextSkills[targetIdx], items: merged };
      } else {
        nextSkills.push({ ...structuredClone(mGroup), id: `sync-sk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` });
      }
    }
  }

  let nextExperience = structuredClone(derived.experience);
  if (options.syncExperience) {
    for (const mExp of master.experience) {
      const exists = nextExperience.some(
        (dExp) =>
          dExp.company.trim().toLowerCase() === mExp.company.trim().toLowerCase() &&
          dExp.role.trim().toLowerCase() === mExp.role.trim().toLowerCase(),
      );
      if (!exists && (mExp.company.trim() || mExp.role.trim())) {
        nextExperience.push({
          ...structuredClone(mExp),
          id: `sync-exp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        });
      }
    }
  }

  let nextEducation = structuredClone(derived.education);
  if (options.syncEducation) {
    for (const mEdu of master.education) {
      const exists = nextEducation.some(
        (dEdu) =>
          dEdu.institution.trim().toLowerCase() === mEdu.institution.trim().toLowerCase() &&
          dEdu.degree.trim().toLowerCase() === mEdu.degree.trim().toLowerCase(),
      );
      if (!exists && mEdu.institution.trim()) {
        nextEducation.push({
          ...structuredClone(mEdu),
          id: `sync-edu-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        });
      }
    }
  }

  const nextCerts = Array.from(new Set([...derived.certifications, ...master.certifications]));

  return {
    ...derived,
    derivedFromMasterId: master.id,
    syncedAt: now,
    updatedAt: now,
    contact: options.syncContact
      ? {
          ...derived.contact,
          fullName: master.contact.fullName || derived.contact.fullName,
          email: master.contact.email || derived.contact.email,
          phone: master.contact.phone || derived.contact.phone,
          location: master.contact.location || derived.contact.location,
          linkedin: master.contact.linkedin || derived.contact.linkedin,
          github: master.contact.github || derived.contact.github,
          website: master.contact.website || derived.contact.website,
        }
      : derived.contact,
    experience: nextExperience,
    education: nextEducation,
    skills: nextSkills,
    certifications: nextCerts,
  };
}

export function promoteFactsToMaster(
  master: ResumeDocument,
  source: ResumeDocument,
): ResumeDocument {
  if (master.id === source.id) return master;
  const now = new Date().toISOString();
  const nextSkills = structuredClone(master.skills);
  for (const sGroup of source.skills) {
    const idx = nextSkills.findIndex(
      (m) => m.category.toLowerCase() === sGroup.category.toLowerCase(),
    );
    if (idx >= 0) {
      nextSkills[idx] = {
        ...nextSkills[idx],
        items: Array.from(new Set([...nextSkills[idx].items, ...sGroup.items])),
      };
    } else if (sGroup.items.length > 0) {
      nextSkills.push({ ...structuredClone(sGroup), id: `m-sk-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` });
    }
  }

  const nextExp = structuredClone(master.experience);
  for (const sExp of source.experience) {
    const matchIdx = nextExp.findIndex(
      (mExp) =>
        mExp.company.trim().toLowerCase() === sExp.company.trim().toLowerCase() &&
        mExp.role.trim().toLowerCase() === sExp.role.trim().toLowerCase(),
    );
    if (matchIdx === -1 && (sExp.company.trim() || sExp.role.trim())) {
      nextExp.push({ ...structuredClone(sExp), id: `m-exp-${Date.now()}-${Math.random().toString(36).slice(2, 5)}` });
    } else if (matchIdx >= 0) {
      const mergedBullets = Array.from(new Set([...nextExp[matchIdx].bullets, ...sExp.bullets])).filter((b) => b.trim());
      nextExp[matchIdx] = { ...nextExp[matchIdx], bullets: mergedBullets.length ? mergedBullets : [''] };
    }
  }

  return {
    ...master,
    updatedAt: now,
    skills: nextSkills,
    experience: nextExp,
    certifications: Array.from(new Set([...master.certifications, ...source.certifications])),
  };
}

export function computeResumeDiff(
  before: ResumeDocument,
  after: ResumeDocument,
): VersionDiffEntry[] {
  const diffs: VersionDiffEntry[] = [];

  if (before.contact.headline !== after.contact.headline) {
    diffs.push({
      section: 'Profile',
      fieldLabel: 'Professional Headline',
      changeType: !before.contact.headline ? 'added' : !after.contact.headline ? 'removed' : 'modified',
      before: before.contact.headline,
      after: after.contact.headline,
    });
  }

  if (before.summary !== after.summary) {
    diffs.push({
      section: 'Summary',
      fieldLabel: 'Professional Summary',
      changeType: !before.summary ? 'added' : !after.summary ? 'removed' : 'modified',
      before: before.summary,
      after: after.summary,
    });
  }

  const beforeSkills = before.skills.flatMap((g) => g.items);
  const afterSkills = after.skills.flatMap((g) => g.items);
  const addedSkills = afterSkills.filter((s) => !beforeSkills.includes(s));
  const removedSkills = beforeSkills.filter((s) => !afterSkills.includes(s));
  if (addedSkills.length > 0) {
    diffs.push({
      section: 'Skills',
      fieldLabel: 'Added Skills',
      changeType: 'added',
      after: addedSkills.join(', '),
    });
  }
  if (removedSkills.length > 0) {
    diffs.push({
      section: 'Skills',
      fieldLabel: 'Removed Skills',
      changeType: 'removed',
      before: removedSkills.join(', '),
    });
  }

  const maxExp = Math.max(before.experience.length, after.experience.length);
  for (let i = 0; i < maxExp; i++) {
    const bExp = before.experience[i];
    const aExp = after.experience[i];
    if (!bExp && aExp) {
      diffs.push({
        section: 'Experience',
        fieldLabel: `${aExp.role || 'Role'} @ ${aExp.company || 'Company'}`,
        changeType: 'added',
        after: aExp.bullets.join(' | '),
      });
    } else if (bExp && !aExp) {
      diffs.push({
        section: 'Experience',
        fieldLabel: `${bExp.role || 'Role'} @ ${bExp.company || 'Company'}`,
        changeType: 'removed',
        before: bExp.bullets.join(' | '),
      });
    } else if (bExp && aExp) {
      const maxB = Math.max(bExp.bullets.length, aExp.bullets.length);
      for (let j = 0; j < maxB; j++) {
        const bText = bExp.bullets[j];
        const aText = aExp.bullets[j];
        if (bText !== aText) {
          diffs.push({
            section: 'Experience',
            fieldLabel: `${aExp.company || bExp.company || `Role ${i + 1}`} · Bullet ${j + 1}`,
            changeType: !bText ? 'added' : !aText ? 'removed' : 'modified',
            before: bText,
            after: aText,
          });
        }
      }
    }
  }

  return diffs;
}

export function verifyProposalProvenance(
  proposal: RewriteProposal,
  master?: ResumeDocument,
  active?: ResumeDocument,
): { verified: boolean; source: string } {
  const refDoc = master ?? active;
  if (!refDoc) return { verified: false, source: 'No reference profile available' };

  const refText = resumeToPlainText(refDoc);
  const numbersInProposal = proposal.proposedText.match(/\b\d+(?:\.\d+)?%?\b/g) ?? [];
  const unverifiedNumbers = numbersInProposal.filter((num) => !refText.includes(num));

  if (proposal.targetType === 'bullet' && proposal.experienceId) {
    const exp =
      refDoc.experience.find((e) => e.id === proposal.experienceId) ??
      active?.experience.find((e) => e.id === proposal.experienceId);
    if (exp) {
      const label = `Master Profile · ${exp.role} @ ${exp.company}`;
      if (unverifiedNumbers.length > 0) {
        return {
          verified: false,
          source: `${label} (Verify figures: ${unverifiedNumbers.join(', ')})`,
        };
      }
      return { verified: true, source: label };
    }
  }

  if (unverifiedNumbers.length > 0) {
    return {
      verified: false,
      source: `Verify numbers (${unverifiedNumbers.join(', ')}) against Master Career Profile`,
    };
  }
  return {
    verified: true,
    source: master ? `Verified in ${master.profileTitle}` : 'Verified in Active Resume',
  };
}
