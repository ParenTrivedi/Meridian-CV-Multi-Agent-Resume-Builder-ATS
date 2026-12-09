import test from 'node:test';
import assert from 'node:assert/strict';
import { SEED_RESUMES, createBlankResume } from '../data/seedResumes';
import { SEED_JOB_LISTINGS } from '../data/jobListings';
import {
  addKeywordToResumeSkills,
  applyAIRequiredChange,
  applyAIResumeDraft,
  applyRewriteProposal,
  bulletHasMetric,
  bulletHasPersonalPronoun,
  bulletStartsWithStrongVerb,
  countTermOccurrences,
  evaluateResumeATS,
  evaluateResumeAgainstJob,
  extractJobKeywords,
  findWeakOrSuperfluousVerbs,
} from './atsEngine';
import { mergeParsedResumeIntoDocument } from './fileUpload';

test('countTermOccurrences handles exact tech tokens including punctuation like Node.js and CI/CD', () => {
  const text = 'Built microservices with Node.js, TypeScript, and CI/CD pipelines on AWS.';
  assert.equal(countTermOccurrences(text, 'Node.js'), 1);
  assert.equal(countTermOccurrences(text, 'CI/CD'), 1);
  assert.equal(countTermOccurrences(text, 'Kubernetes'), 0);
});

test('bulletHasMetric detects percentages, currency, latency, and counts', () => {
  assert.equal(bulletHasMetric('Reduced p95 latency from 420ms to 115ms across billing APIs.'), true);
  assert.equal(bulletHasMetric('Unlocked $4.2M in net-new ARR across enterprise accounts.'), true);
  assert.equal(bulletHasMetric('Helped team with various tasks and sprint planning.'), false);
});

test('bulletStartsWithStrongVerb distinguishes action leadership from passive phrasing', () => {
  assert.equal(bulletStartsWithStrongVerb('Architected real-time dashboard in React.'), true);
  assert.equal(bulletStartsWithStrongVerb('Helped maintain GraphQL gateway.'), false);
});

test('extractJobKeywords prioritizes Agent 1 JDStrategyResult when available', () => {
  const keywords = extractJobKeywords('Generic text', {
    roleTitle: 'Staff Engineer',
    seniorityLevel: 'Staff',
    coreSkills: ['Kubernetes', 'Terraform'],
    preferredSkills: ['Datadog'],
    domainCompetencies: ['Observability'],
    keyActionVerbs: ['Architected'],
    mustHaveRequirements: ['6+ years'],
  });
  assert.deepEqual(
    keywords.map((k) => k.term),
    ['Kubernetes', 'Terraform', 'Observability', 'Datadog'],
  );
  assert.equal(keywords[0].tier, 'core');
  assert.equal(keywords[3].tier, 'preferred');
});

test('evaluateResumeATS scores rich seed resume significantly higher than blank resume', () => {
  const richReport = evaluateResumeATS(SEED_RESUMES[0]);
  const blankReport = evaluateResumeATS(createBlankResume('Empty'));

  assert.ok(richReport.overallScore >= 65, `Expected seed score >= 65, got ${richReport.overallScore}`);
  assert.ok(blankReport.overallScore <= 30, `Expected blank score <= 30, got ${blankReport.overallScore}`);
  assert.ok(richReport.stats.matchedKeywordCount > 0);
  assert.ok(richReport.hygieneChecks.some((c) => c.status === 'pass'));
});

test('addKeywordToResumeSkills prevents duplicates and increases matched keyword count', () => {
  const base = SEED_RESUMES[0];
  const before = evaluateResumeATS(base);
  const missingKw = before.keywords.find((k) => !k.matched);
  assert.ok(missingKw, 'Expected at least one missing keyword in seed resume vs target JD');

  const updated = addKeywordToResumeSkills(base, missingKw.term);
  const after = evaluateResumeATS(updated);
  assert.equal(after.stats.matchedKeywordCount, before.stats.matchedKeywordCount + 1);
  assert.ok(after.overallScore >= before.overallScore);

  const deduped = addKeywordToResumeSkills(updated, missingKw.term.toLowerCase());
  assert.equal(deduped.skills[0].items.length, updated.skills[0].items.length);
});

test('applyRewriteProposal updates summary or bullet text and marks proposal accepted', () => {
  const base = structuredClone(SEED_RESUMES[0]);
  base.agentReport = {
    runAt: '2026-12-09T10:00:00.000Z',
    rewriteProposals: [
      {
        id: 'prop-1',
        targetType: 'bullet',
        experienceId: 'exp-2',
        bulletIndex: 2,
        contextLabel: 'Harbor Logistics Tech · Bullet 3',
        originalText: base.experience[1].bullets[2],
        proposedText:
          'Modernized GraphQL federation gateway with OpenTelemetry tracing, cutting schema latency by 34%.',
        rationale: 'Adds strong action verb, measurable metric, and target observability keywords.',
        keywordsAdded: ['GraphQL', 'OpenTelemetry'],
        status: 'pending',
      },
    ],
  };

  const applied = applyRewriteProposal(base, 'prop-1');
  assert.equal(
    applied.experience[1].bullets[2],
    'Modernized GraphQL federation gateway with OpenTelemetry tracing, cutting schema latency by 34%.',
  );
  assert.equal(applied.agentReport?.rewriteProposals[0].status, 'accepted');
});

test('findWeakOrSuperfluousVerbs and bulletHasPersonalPronoun catch Harvard/r-EngineeringResumes anti-patterns', () => {
  assert.deepEqual(
    findWeakOrSuperfluousVerbs('Helped team and utilized Docker to streamline CI/CD.'),
    ['helped', 'utilized'],
  );
  assert.deepEqual(
    findWeakOrSuperfluousVerbs('Spearheaded migration and leveraged AWS Lambda.'),
    ['leveraged', 'spearheaded'],
  );
  assert.equal(bulletHasPersonalPronoun('I built the API for our mobile app.'), true);
  assert.equal(bulletHasPersonalPronoun('Built the REST API serving 50K+ daily requests.'), false);
  assert.equal(bulletStartsWithStrongVerb('Desarrollé microservicios de pagos con NestJS.'), true);
});

test('evaluateResumeATS indexes per-role technologies line for keyword matching', () => {
  const custom = structuredClone(SEED_RESUMES[0]);
  custom.experience[0].technologies = ['Kubernetes', 'Terraform'];
  const report = evaluateResumeATS(custom);
  const k8s = report.keywords.find((k) => k.term === 'Kubernetes');
  assert.equal(k8s?.matched, true);
  assert.ok(k8s?.locations.includes('Experience'));
});

test('evaluateResumeAgainstJob classifies 100% perfect matches, >60% matches, and <60% stretch roles', () => {
  const alex = SEED_RESUMES.find((r) => r.id === 'res-alex-harvard-example');
  assert.ok(alex);

  const curastream = SEED_JOB_LISTINGS.find((j) => j.id === 'job-meridian-backend-100');
  const linearity = SEED_JOB_LISTINGS.find((j) => j.id === 'job-linearity-staff-platform');
  const cloudscale = SEED_JOB_LISTINGS.find((j) => j.id === 'job-cloudscale-sre-go');
  assert.ok(curastream && linearity && cloudscale);

  const perfectEval = evaluateResumeAgainstJob(alex, curastream);
  assert.equal(perfectEval.matchPercent, 100);
  assert.equal(perfectEval.bucket, 'perfect');
  assert.equal(perfectEval.deterministicCons.length, 0);

  const strongEval = evaluateResumeAgainstJob(alex, linearity);
  assert.ok(strongEval.matchPercent > 60 && strongEval.matchPercent < 100, `Expected >60 and <100, got ${strongEval.matchPercent}`);
  assert.equal(strongEval.bucket, 'strong');
  assert.ok(strongEval.deterministicPros.length > 0);
  assert.ok(strongEval.deterministicCons.length > 0);

  const stretchEval = evaluateResumeAgainstJob(alex, cloudscale);
  assert.ok(stretchEval.matchPercent < 60, `Expected <60, got ${stretchEval.matchPercent}`);
  assert.equal(stretchEval.bucket, 'needs-work');
});

test('applyAIRequiredChange and applyAIResumeDraft update resume fields toward higher job match', () => {
  const alex = SEED_RESUMES.find((r) => r.id === 'res-alex-harvard-example')!;
  const linearity = SEED_JOB_LISTINGS.find((j) => j.id === 'job-linearity-staff-platform')!;
  const before = evaluateResumeAgainstJob(alex, linearity);

  const updated = applyAIRequiredChange(alex, {
    id: 'chg-1',
    area: 'skills',
    title: 'Add observability & testing stack',
    reason: 'Matches missing core & preferred skills',
    suggestedValue: 'OpenTelemetry, Playwright, CI/CD, LLM',
    keywordsToAdd: ['OpenTelemetry', 'Playwright', 'CI/CD', 'LLM'],
  });
  const after = evaluateResumeAgainstJob(updated, linearity);
  assert.ok(after.matchPercent > before.matchPercent);
  assert.equal(after.matchPercent, 100);

  const drafted = applyAIResumeDraft(createBlankResume('Draft Test'), {
    strategyNotes: 'Focus on distributed backend impact',
    headline: 'Staff Backend Engineer',
    summary: 'Backend engineer with 6 years building Kafka and Node.js systems.',
    experience: [
      {
        id: 'w-1',
        company: 'Acme',
        role: 'Senior Engineer',
        location: 'Remote',
        startDate: '2022',
        endDate: 'Present',
        current: true,
        bullets: ['Built distributed APIs handling 10K RPS with 99.99% uptime.'],
        technologies: ['Node.js', 'Kafka'],
      },
    ],
    projects: [],
    skills: [{ id: 'ws-1', category: 'Core', items: ['Node.js', 'Kafka'] }],
    pros: ['Quantified uptime'],
    cons: ['Add database skill'],
    recommendedEdits: ['Verify RPS metric'],
  });
  assert.equal(drafted.contact.headline, 'Staff Backend Engineer');
  assert.equal(drafted.experience[0].company, 'Acme');
});

test('mergeParsedResumeIntoDocument clears stale contact, summary, projects, and certifications from prior persona while preserving targetJob', () => {
  const elena = SEED_RESUMES[0];
  const merged = mergeParsedResumeIntoDocument(elena, {
    profileTitle: 'Alex Morgan Rivera',
    contact: {
      fullName: 'Alex Morgan Rivera',
      headline: '',
      email: 'alex.morgan.dev@email.com',
      phone: '',
      location: '',
      website: '',
      linkedin: 'linkedin.com/in/alexmorgandev',
      github: 'github.com/alexmorgandev',
    },
    summary: '',
    experience: [
      {
        id: 'alex-exp-1',
        company: 'Meridian Health Technologies',
        role: 'Senior Software Engineer',
        location: 'Remote',
        startDate: 'Jun 2023',
        endDate: 'Present',
        current: true,
        bullets: ['Built patient data pipeline processing 2M+ daily events.'],
      },
    ],
    projects: [],
    education: [],
    skills: [{ id: 'sk-a', category: 'Languages', items: ['TypeScript', 'Node.js'] }],
    certifications: [],
  });

  assert.equal(merged.contact.fullName, 'Alex Morgan Rivera');
  assert.equal(merged.contact.email, 'alex.morgan.dev@email.com');
  assert.equal(merged.contact.phone, '');
  assert.equal(merged.contact.website, '');
  assert.equal(merged.summary, '');
  assert.equal(merged.projects.length, 0);
  assert.equal(merged.certifications.length, 0);
  assert.equal(merged.targetJob.title, elena.targetJob.title);
});
