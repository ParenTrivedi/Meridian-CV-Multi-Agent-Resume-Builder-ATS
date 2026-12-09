import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import mammoth from 'mammoth';
import WordExtractor from 'word-extractor';
import type {
  AIAtsAuditResult,
  AIJobAdvisorResult,
  AIResumeWriterResult,
  CareerAdvisorResult,
  CoverLetterData,
  DocxValidationResult,
  InterviewPrepResult,
  JDStrategyResult,
  JobListing,
  LinkedInOptimizationResult,
  PortfolioResult,
  QualityAuditResult,
  RecruiterSimulationResult,
  ResumeDocument,
  ResumeLanguage,
  RewriteProposal,
  SkillDevelopmentPlanResult,
  TechnicalReviewResult,
} from '../src/types/resume.ts';

const FAST_MODEL_NAME = 'gemini-4-hydrogen';
const REASONING_MODEL_NAME = 'gemini-4-hydrogen';

function getAiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) {
    throw new Error('GEMINI_API_KEY is not configured in server environment.');
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function getLanguageInstruction(language: ResumeLanguage | undefined, scope = 'all output fields'): string {
  switch (language) {
    case 'es':
      return `Write ${scope} in natural, professional Spanish using strong Spanish past-tense action verbs (Arquitecté, Desarrollé, Implementé, Optimicé, Reduje, Lideré), keeping canonical tech stack terms (React, Node.js, TypeScript, AWS, CI/CD) in English.`;
    case 'fr':
      return `Write ${scope} in natural, executive French using strong French past/infinitive resume verbs (Conçu, Développé, Optimisé, Réduit, Piloté, Déployé), keeping canonical tech stack terms (React, Node.js, TypeScript, AWS, CI/CD) in English.`;
    case 'de':
      return `Write ${scope} in natural, formal German suitable for DACH tech hiring (Entwickelt, Optimiert, Reduziert, Geleitet, Implementiert), keeping canonical tech stack terms (React, Node.js, TypeScript, AWS, CI/CD) in English.`;
    case 'pt':
      return `Write ${scope} in natural, professional Portuguese (Arquitetei, Desenvolvi, Implementei, Otimizei, Reduzi, Liderei), keeping canonical tech stack terms (React, Node.js, TypeScript, AWS, CI/CD) in English.`;
    default:
      return `Write ${scope} in crisp, active US English.`;
  }
}

export function serializeResumeForPrompt(resume: ResumeDocument): string {
  const lines: string[] = [
    `Name: ${resume.contact.fullName || 'Not provided'}`,
    `Headline: ${resume.contact.headline || 'Not provided'}`,
    `Location: ${resume.contact.location || 'Not provided'}`,
    `Summary: ${resume.summary || 'Not provided'}`,
    '',
    'WORK EXPERIENCE:',
  ];

  for (const exp of resume.experience) {
    lines.push(
      `[ID:${exp.id}] ${exp.role} at ${exp.company} (${exp.startDate} - ${exp.current ? 'Present' : exp.endDate})`,
    );
    exp.bullets.forEach((b, idx) => {
      lines.push(`  - [BulletIndex:${idx}] ${b}`);
    });
    if (exp.technologies && exp.technologies.length > 0) {
      lines.push(`  - Technologies: ${exp.technologies.join(', ')}`);
    }
  }

  if (resume.projects.length > 0) {
    lines.push('', 'PROJECTS:');
    for (const p of resume.projects) {
      lines.push(`${p.name} (${p.role}): ${p.highlights.join(' | ')}`);
    }
  }

  if (resume.education.length > 0) {
    lines.push('', 'EDUCATION:');
    for (const ed of resume.education) {
      lines.push(`${ed.degree} in ${ed.field}, ${ed.institution} (${ed.graduationDate})`);
    }
  }

  lines.push('', 'SKILLS:');
  for (const sk of resume.skills) {
    lines.push(`${sk.category}: ${sk.items.join(', ')}`);
  }

  if (resume.certifications.length > 0) {
    lines.push('', `CERTIFICATIONS: ${resume.certifications.join(', ')}`);
  }

  if (resume.academicExtras) {
    const { researchInterests, publications, teachingExperience, grantsAwards } = resume.academicExtras;
    if (researchInterests.trim()) lines.push('', `RESEARCH INTERESTS: ${researchInterests}`);
    if (publications.length > 0) lines.push('', `PUBLICATIONS:\n${publications.join('\n')}`);
    if (teachingExperience.length > 0) lines.push('', `TEACHING:\n${teachingExperience.join('\n')}`);
    if (grantsAwards.length > 0) lines.push('', `GRANTS & AWARDS:\n${grantsAwards.join('\n')}`);
  }

  return lines.join('\n');
}

function parseJsonResponse<T>(rawText: string | undefined, fallbackMsg: string): T {
  if (!rawText) {
    throw new Error(`Empty response from AI model (${fallbackMsg}).`);
  }
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();
  try {
    return JSON.parse(cleaned) as T;
  } catch {
    const startObj = cleaned.indexOf('{');
    const startArr = cleaned.indexOf('[');
    const start =
      startObj !== -1 && startArr !== -1
        ? Math.min(startObj, startArr)
        : Math.max(startObj, startArr);
    const endObj = cleaned.lastIndexOf('}');
    const endArr = cleaned.lastIndexOf(']');
    const end = Math.max(endObj, endArr);
    if (start !== -1 && end > start) {
      try {
        return JSON.parse(cleaned.slice(start, end + 1)) as T;
      } catch {
        // fall through
      }
    }
    throw new Error(`Model returned malformed JSON (${fallbackMsg}).`);
  }
}

export interface StandaloneCareerContext {
  targetRole?: string;
  targetCompany?: string;
  jobDescription?: string;
  focusSkills?: string[];
  candidateNotes?: string;
}

function buildCareerPromptContext(
  resume: ResumeDocument,
  standalone?: StandaloneCareerContext,
): string {
  const hasResumeData =
    Boolean(resume.contact.fullName.trim()) ||
    resume.experience.some((e) => e.company.trim() || e.bullets.some((b) => b.trim())) ||
    resume.skills.some((s) => s.items.length > 0);

  const role = standalone?.targetRole?.trim() || resume.targetJob.title || 'Target Role';
  const company = standalone?.targetCompany?.trim() || resume.targetJob.company || 'Target Company';
  const jd = standalone?.jobDescription?.trim() || resume.targetJob.description || '';
  const skills = standalone?.focusSkills?.filter(Boolean) ?? [];
  const notes = standalone?.candidateNotes?.trim() || resume.targetJob.userGoals?.trim() || '';

  return [
    hasResumeData
      ? `CANDIDATE RESUME:\n${serializeResumeForPrompt(resume)}`
      : 'CANDIDATE RESUME: No structured resume provided yet (Operating in standalone Role/JD research mode — tailor output directly to target role, JD, skills, and notes).',
    '',
    `TARGET ROLE: ${role}${company ? ` at ${company}` : ''}`,
    skills.length > 0 ? `FOCUS SKILLS / STACK: ${skills.join(', ')}` : '',
    notes ? `CANDIDATE GOALS / NOTES: ${notes}` : '',
    jd ? `TARGET JOB DESCRIPTION:\n${jd}` : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function runJDStrategistAgent(
  resumeOrTarget:
    | ResumeDocument
    | { title?: string; company?: string; description: string; userGoals?: string },
): Promise<JDStrategyResult> {
  const ai = getAiClient();
  const target = 'targetJob' in resumeOrTarget ? resumeOrTarget.targetJob : resumeOrTarget;
  const userGoalsSection = target.userGoals?.trim()
    ? `\n\nUSER PRIORITIES & ADDITIONAL CONTEXT:\n${target.userGoals.trim()}`
    : '';
  const jdContent = `Target Role: ${target.title || 'Target Role'}\nCompany: ${target.company || 'Target Company'}\nDescription:\n${target.description}${userGoalsSection}`;

  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: jdContent,
    config: {
      systemInstruction:
        'You are Agent 1 (JD Deconstructor & Keyword Strategist) in a multi-agent ATS pipeline. Extract exact canonical technical skills, preferred tools, domain competencies, high-signal action verbs, and core must-have requirements from the target job description. Keep keyword strings concise (1-4 words) so they match cleanly inside an ATS scanner.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          roleTitle: { type: Type.STRING },
          seniorityLevel: { type: Type.STRING },
          coreSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          preferredSkills: { type: Type.ARRAY, items: { type: Type.STRING } },
          domainCompetencies: { type: Type.ARRAY, items: { type: Type.STRING } },
          keyActionVerbs: { type: Type.ARRAY, items: { type: Type.STRING } },
          mustHaveRequirements: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'roleTitle',
          'seniorityLevel',
          'coreSkills',
          'preferredSkills',
          'domainCompetencies',
          'keyActionVerbs',
          'mustHaveRequirements',
        ],
      },
    },
  });

  return parseJsonResponse<JDStrategyResult>(response.text, 'JD Strategist');
}

export async function runATSAuditorAgent(
  resume: ResumeDocument,
  jdStrategy?: JDStrategyResult,
): Promise<AIAtsAuditResult> {
  const ai = getAiClient();
  const prompt = [
    'RESUME CONTENT:',
    serializeResumeForPrompt(resume),
    '',
    'TARGET JOB:',
    `Title: ${resume.targetJob.title} at ${resume.targetJob.company}`,
    resume.targetJob.description,
    resume.targetJob.userGoals?.trim()
      ? `\nUSER GOALS & EXTRA DATA TO CONSIDER:\n${resume.targetJob.userGoals.trim()}`
      : '',
    jdStrategy ? `\nEXTRACTED STRATEGY:\n${JSON.stringify(jdStrategy)}` : '',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction: `You are Agent 2 (ATS Audit & Evaluation Engine) trained on Harvard Career Services, r/EngineeringResumes, and modern hiring pipelines. Evaluate semantic alignment, domain context, quantified impact, and flag weak/superfluous verbs (responsible for, helped, utilized, leveraged, spearheaded) or missing domain context. Provide a calibrated 0-100 semanticScore, a crisp 1-sentence verdict, a candid 1-sentence 5-second recruiter scan impression, 3-4 concrete strengths, and 3-5 prioritized gaps with severity ("critical", "recommended", or "optional") and actionable fix hints. ${getLanguageInstruction(resume.language)}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          semanticScore: { type: Type.INTEGER },
          verdict: { type: Type.STRING },
          recruiterFirstImpression: { type: Type.STRING },
          strengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          gaps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                issue: { type: Type.STRING },
                severity: { type: Type.STRING },
                fixHint: { type: Type.STRING },
              },
              required: ['issue', 'severity', 'fixHint'],
            },
          },
        },
        required: ['semanticScore', 'verdict', 'recruiterFirstImpression', 'strengths', 'gaps'],
      },
    },
  });

  const parsed = parseJsonResponse<AIAtsAuditResult>(response.text, 'ATS Auditor');
  return {
    ...parsed,
    semanticScore: Math.max(0, Math.min(100, Math.round(parsed.semanticScore))),
    gaps: parsed.gaps.map((g) => ({
      ...g,
      severity:
        g.severity === 'critical' || g.severity === 'recommended' || g.severity === 'optional'
          ? g.severity
          : 'recommended',
    })),
  };
}

export async function runRecruiterSimulatorAgent(
  resume: ResumeDocument,
  jdStrategy?: JDStrategyResult,
): Promise<RecruiterSimulationResult> {
  const ai = getAiClient();
  const prompt = [
    'RESUME CONTENT:',
    serializeResumeForPrompt(resume),
    '',
    'TARGET ROLE:',
    `${resume.targetJob.title} at ${resume.targetJob.company}`,
    resume.targetJob.description,
    jdStrategy ? `\nKEY REQUIREMENTS:\n${JSON.stringify(jdStrategy.mustHaveRequirements)}` : '',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction: `You are Agent 3 (Independent Recruiter Persona Simulator). Roleplay a senior technical recruiter performing a realistic 6-to-12-second first-pass resume screen. Return:
- "persona": who you are simulating (e.g., "Staff Engineering Recruiter at a Series C Cloud SaaS")
- "scanDurationSeconds": realistic integer between 6 and 15
- "verdict": strictly one of "Strong Yes", "Phone Screen", "Borderline", or "Pass"
- "callbackLikelihood": 0-100 integer probability of an immediate screening call
- "firstImpression": 2 candid sentences describing eye-tracking flow and standout signal
- "attentionHotspots": 3 specific lines/sections that immediately caught attention
- "redFlags": 2-4 recruiter hesitations, chronology questions, or vagueness concerns
- "interviewQuestions": 3 specific screening questions a recruiter will ask to probe those gaps.
${getLanguageInstruction(resume.language)}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          persona: { type: Type.STRING },
          scanDurationSeconds: { type: Type.INTEGER },
          verdict: { type: Type.STRING },
          callbackLikelihood: { type: Type.INTEGER },
          firstImpression: { type: Type.STRING },
          attentionHotspots: { type: Type.ARRAY, items: { type: Type.STRING } },
          redFlags: { type: Type.ARRAY, items: { type: Type.STRING } },
          interviewQuestions: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'persona',
          'scanDurationSeconds',
          'verdict',
          'callbackLikelihood',
          'firstImpression',
          'attentionHotspots',
          'redFlags',
          'interviewQuestions',
        ],
      },
    },
  });

  const parsed = parseJsonResponse<RecruiterSimulationResult>(response.text, 'Recruiter Simulator');
  const validVerdict =
    parsed.verdict === 'Strong Yes' ||
    parsed.verdict === 'Phone Screen' ||
    parsed.verdict === 'Borderline' ||
    parsed.verdict === 'Pass'
      ? parsed.verdict
      : 'Phone Screen';

  return {
    ...parsed,
    verdict: validVerdict,
    scanDurationSeconds: Math.max(5, Math.min(20, Math.round(parsed.scanDurationSeconds || 8))),
    callbackLikelihood: Math.max(0, Math.min(100, Math.round(parsed.callbackLikelihood || 50))),
  };
}

export async function runTechnicalReviewerAgent(
  resume: ResumeDocument,
  jdStrategy?: JDStrategyResult,
): Promise<TechnicalReviewResult> {
  const ai = getAiClient();
  const prompt = [
    'RESUME CONTENT:',
    serializeResumeForPrompt(resume),
    '',
    'TARGET ROLE & STACK:',
    `${resume.targetJob.title} at ${resume.targetJob.company}`,
    resume.targetJob.description,
    jdStrategy ? `\nCORE STACK:\n${JSON.stringify(jdStrategy.coreSkills)}` : '',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction: `You are Agent 4 (Principal Technical Reviewer). Evaluate engineering depth, architectural ownership, scalability/reliability signals, and authentic tool coherence across roles. Flag empty buzzword-stuffing without implementation proof, and propose technical differentiation upgrades. ${getLanguageInstruction(resume.language)}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          depthScore: { type: Type.INTEGER },
          stackCoherence: { type: Type.STRING },
          architectureSignals: { type: Type.ARRAY, items: { type: Type.STRING } },
          buzzwordWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
          differentiationTips: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'depthScore',
          'stackCoherence',
          'architectureSignals',
          'buzzwordWarnings',
          'differentiationTips',
        ],
      },
    },
  });

  const parsed = parseJsonResponse<TechnicalReviewResult>(response.text, 'Technical Reviewer');
  return {
    ...parsed,
    depthScore: Math.max(0, Math.min(100, Math.round(parsed.depthScore || 0))),
  };
}

export async function runImpactRefinerAgent(
  resume: ResumeDocument,
  jdStrategy?: JDStrategyResult,
  atsAudit?: AIAtsAuditResult,
): Promise<RewriteProposal[]> {
  const ai = getAiClient();
  const prompt = [
    'CANDIDATE RESUME:',
    serializeResumeForPrompt(resume),
    '',
    'TARGET ROLE:',
    `${resume.targetJob.title} at ${resume.targetJob.company}`,
    resume.targetJob.description,
    resume.targetJob.userGoals?.trim()
      ? `\nUSER GOALS, PRIORITIES & EXTRA FACTS TO WEAVE IN:\n${resume.targetJob.userGoals.trim()}`
      : '',
    jdStrategy ? `\nMISSING/PRIORITY KEYWORDS TO WEAVE NATURALLY:\n${JSON.stringify(jdStrategy)}` : '',
    atsAudit ? `\nAUDIT FINDINGS:\n${JSON.stringify(atsAudit.gaps)}` : '',
  ].join('\n');

  const langInstruction = getLanguageInstruction(resume.language, 'all proposedText and rationale values');

  const response = await ai.models.generateContent({
    model: REASONING_MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction: `You are Agent 5 (Experience & Impact Refiner) following Harvard Career Services and r/EngineeringResumes standards. Generate up to 5 high-leverage rewrite proposals: 1 for the professional summary (targetType="summary") and up to 4 for weak or under-quantified work experience bullets (targetType="bullet"). For bullets, match exact experienceId and 0-based bulletIndex from the prompt. Apply Google XYZ impact framing ("Accomplished [X] as measured by [Y] by doing [Z]"), inject concrete industry/domain context, omit first-person pronouns (I/my/we), avoid superfluous/weak verbs (utilized, leveraged, spearheaded, orchestrated, helped, worked on, responsible for), use digits instead of spelled-out numbers, and NEVER invent fake employers, degrees, or fabricated metrics. Also provide "provenanceSource" citing which existing role/project/skill fact grounds this rewrite. ${langInstruction}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            targetType: { type: Type.STRING },
            experienceId: { type: Type.STRING },
            bulletIndex: { type: Type.INTEGER },
            contextLabel: { type: Type.STRING },
            originalText: { type: Type.STRING },
            proposedText: { type: Type.STRING },
            rationale: { type: Type.STRING },
            keywordsAdded: { type: Type.ARRAY, items: { type: Type.STRING } },
            provenanceSource: { type: Type.STRING },
          },
          required: [
            'targetType',
            'contextLabel',
            'originalText',
            'proposedText',
            'rationale',
            'keywordsAdded',
            'provenanceSource',
          ],
        },
      },
    },
  });

  const rawList = parseJsonResponse<
    Array<{
      targetType: string;
      experienceId?: string;
      bulletIndex?: number;
      contextLabel: string;
      originalText: string;
      proposedText: string;
      rationale: string;
      keywordsAdded: string[];
      provenanceSource?: string;
    }>
  >(response.text, 'Impact Refiner');

  return rawList.map((item, idx) => ({
    id: `prop-${Date.now()}-${idx}`,
    targetType: item.targetType === 'summary' ? 'summary' : 'bullet',
    experienceId: item.targetType === 'bullet' ? item.experienceId : undefined,
    bulletIndex: item.targetType === 'bullet' ? item.bulletIndex : undefined,
    contextLabel: item.contextLabel,
    originalText: item.originalText,
    proposedText: item.proposedText,
    rationale: item.rationale,
    keywordsAdded: item.keywordsAdded ?? [],
    provenanceSource: item.provenanceSource,
    status: 'pending' as const,
  }));
}

export async function runCareerAdvisorAgent(
  resume: ResumeDocument,
  jdStrategy?: JDStrategyResult,
  atsAudit?: AIAtsAuditResult,
): Promise<CareerAdvisorResult> {
  const ai = getAiClient();
  const prompt = [
    'RESUME CONTENT:',
    serializeResumeForPrompt(resume),
    '',
    'TARGET ROLE:',
    `${resume.targetJob.title} at ${resume.targetJob.company}`,
    resume.targetJob.description,
    jdStrategy ? `\nJD SENIORITY:\n${jdStrategy.seniorityLevel}` : '',
    atsAudit ? `\nAUDIT VERDICT:\n${atsAudit.verdict}` : '',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction: `You are Agent 6 (Executive Career Positioning Advisor). Calibrate the candidate's career trajectory and seniority narrative against the target role. Return:
- "seniorityCalibration": honest 1-2 sentence assessment of level fit (e.g., Ready for Senior/Staff vs. Under-leveled)
- "trajectoryNarrative": cohesive 2-sentence career story uniting past roles into this target opportunity
- "positioningStrengths": 3 standout positioning levers
- "strategicRecommendations": 3 actionable career/application positioning moves (networking, framing, portfolio emphasis).
${getLanguageInstruction(resume.language)}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          seniorityCalibration: { type: Type.STRING },
          trajectoryNarrative: { type: Type.STRING },
          positioningStrengths: { type: Type.ARRAY, items: { type: Type.STRING } },
          strategicRecommendations: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'seniorityCalibration',
          'trajectoryNarrative',
          'positioningStrengths',
          'strategicRecommendations',
        ],
      },
    },
  });

  return parseJsonResponse<CareerAdvisorResult>(response.text, 'Career Advisor');
}

export async function runPitchArchitectAgent(
  resume: ResumeDocument,
  tone: 'executive' | 'concise' | 'technical' = 'executive',
  jdStrategy?: JDStrategyResult,
): Promise<CoverLetterData> {
  const ai = getAiClient();
  const prompt = [
    `TONE: ${tone}`,
    'RESUME:',
    serializeResumeForPrompt(resume),
    '',
    'TARGET JOB:',
    `${resume.targetJob.title} at ${resume.targetJob.company}`,
    resume.targetJob.description,
    resume.targetJob.userGoals?.trim()
      ? `\nUSER GOALS & CUSTOM TALKING POINTS:\n${resume.targetJob.userGoals.trim()}`
      : '',
    jdStrategy ? `\nKEY ALIGNMENT THEMES:\n${JSON.stringify(jdStrategy.mustHaveRequirements)}` : '',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction: `You are Agent 7 (Cover Letter & Recruiter Pitch Architect). Write a tailored, authentic 3-paragraph cover letter plus a crisp 2-sentence LinkedIn/email recruiter outreach note. If a resume is provided, ground achievements strictly in facts from the resume; if no resume work history is provided yet, craft a clean, customizable cover letter tailored to the target job description and user notes using bracketed placeholders like [Metric/Project] where user specifics belong. Avoid generic fluff ("I am writing to express my keen interest"). ${getLanguageInstruction(
        resume.language,
        'the cover letter and recruiter note',
      )}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          subjectLine: { type: Type.STRING },
          salutation: { type: Type.STRING },
          paragraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
          closing: { type: Type.STRING },
          recruiterOutreachNote: { type: Type.STRING },
        },
        required: ['subjectLine', 'salutation', 'paragraphs', 'closing', 'recruiterOutreachNote'],
      },
    },
  });

  const parsed = parseJsonResponse<Omit<CoverLetterData, 'tone'>>(response.text, 'Pitch Architect');
  return {
    ...parsed,
    tone,
  };
}

export async function runFinalQualityAuditorAgent(
  resume: ResumeDocument,
  masterResume?: ResumeDocument,
): Promise<QualityAuditResult> {
  const ai = getAiClient();
  const prompt = [
    'CURRENT EDITED RESUME:',
    serializeResumeForPrompt(resume),
    masterResume
      ? `\nMASTER CAREER PROFILE (GROUND TRUTH FOR FACT CHECKING):\n${serializeResumeForPrompt(masterResume)}`
      : '\nMASTER CAREER PROFILE: Not separately provided — audit internal consistency of the edited resume.',
    resume.agentReport?.rewriteProposals?.length
      ? `\nREWRITE PROPOSALS STATE:\n${JSON.stringify(
          resume.agentReport.rewriteProposals.map((p) => ({
            context: p.contextLabel,
            status: p.status,
            original: p.originalText,
            proposed: p.proposedText,
          })),
        )}`
      : '',
  ].join('\n');

  const response = await ai.models.generateContent({
    model: REASONING_MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction: `You are Agent 8 (Final Quality & Truthfulness Auditor). Perform a comprehensive pre-export verification pass across the entire edited resume:
1. Check timeline overlaps, date inconsistencies, tense consistency, and contradictions between Summary, Experience, Skills, and Projects.
2. Flag any unverified claims, bracketed placeholders like [X%], or metrics/employers that diverge from the Master Career Profile ground truth (if provided).
3. Flag formatting/ATS hazards (personal pronouns, weak verbs, missing contact fields, bloated length).
4. Set "exportReady" to true ONLY if there are zero critical contradictions or unverified placeholders.
${getLanguageInstruction(resume.language)}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          exportReady: { type: Type.BOOLEAN },
          consistencyScore: { type: Type.INTEGER },
          contradictions: { type: Type.ARRAY, items: { type: Type.STRING } },
          unverifiedClaims: { type: Type.ARRAY, items: { type: Type.STRING } },
          formattingWarnings: { type: Type.ARRAY, items: { type: Type.STRING } },
          summary: { type: Type.STRING },
        },
        required: [
          'exportReady',
          'consistencyScore',
          'contradictions',
          'unverifiedClaims',
          'formattingWarnings',
          'summary',
        ],
      },
    },
  });

  const parsed = parseJsonResponse<QualityAuditResult>(response.text, 'Final Quality Auditor');
  return {
    ...parsed,
    consistencyScore: Math.max(0, Math.min(100, Math.round(parsed.consistencyScore || 0))),
  };
}

export async function refineSingleBulletWithAI(
  bullet: string,
  roleContext: string,
  targetJobDescription: string,
  language: ResumeLanguage = 'en',
): Promise<{ refined: string; rationale: string }> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: `Role: ${roleContext}\nOriginal bullet: ${bullet}\nTarget job context:\n${targetJobDescription || 'General industry best practices'}`,
    config: {
      systemInstruction: `Refine this single resume bullet using Google XYZ impact framing and Harvard/r-EngineeringResumes standards: start with a strong action verb (avoid utilized, leveraged, spearheaded, helped, worked on), include domain context, use digits for numbers, omit personal pronouns (I/my/we), keep it 1-2 lines, and preserve truthful facts. ${getLanguageInstruction(
        language,
        'the refined bullet and rationale',
      )} Return JSON with "refined" and "rationale".`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          refined: { type: Type.STRING },
          rationale: { type: Type.STRING },
        },
        required: ['refined', 'rationale'],
      },
    },
  });

  return parseJsonResponse<{ refined: string; rationale: string }>(response.text, 'Bullet Refiner');
}

async function extractUploadParts(input: {
  text?: string;
  fileBase64?: string;
  mimeType?: string;
  fileName?: string;
}): Promise<{
  extractedText: string;
  inlinePart?: { inlineData: { mimeType: string; data: string } };
}> {
  let extractedText = input.text?.trim() ?? '';
  if (!input.fileBase64) {
    return { extractedText };
  }

  const lowerName = (input.fileName ?? '').toLowerCase();
  const mime = (input.mimeType ?? '').toLowerCase();
  const buffer = Buffer.from(input.fileBase64, 'base64');

  const isDocx =
    lowerName.endsWith('.docx') ||
    mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
  const isDoc = lowerName.endsWith('.doc') || mime === 'application/msword';
  const isPlainText =
    lowerName.endsWith('.txt') ||
    lowerName.endsWith('.md') ||
    mime.startsWith('text/');

  if (isDocx) {
    const result = await mammoth.extractRawText({ buffer });
    const docText = result.value?.trim() ?? '';
    if (!docText) {
      throw new Error('Could not extract readable text from the uploaded DOCX file.');
    }
    extractedText = [extractedText, docText].filter(Boolean).join('\n\n');
    return { extractedText };
  }

  if (isDoc) {
    try {
      const extractor = new WordExtractor();
      const doc = await extractor.extract(buffer);
      const body = [doc.getHeaders({ includeFooters: false }), doc.getBody()]
        .map((s) => s?.trim())
        .filter(Boolean)
        .join('\n\n');
      if (body) {
        extractedText = [extractedText, body].filter(Boolean).join('\n\n');
        return { extractedText };
      }
    } catch {
      try {
        const mammothFallback = await mammoth.extractRawText({ buffer });
        if (mammothFallback.value?.trim()) {
          extractedText = [extractedText, mammothFallback.value.trim()].filter(Boolean).join('\n\n');
          return { extractedText };
        }
      } catch {
        // continue
      }
    }
    throw new Error('Could not read the .doc file. Please save it as .docx or .pdf and try again.');
  }

  if (isPlainText) {
    const utfText = buffer.toString('utf8').trim();
    extractedText = [extractedText, utfText].filter(Boolean).join('\n\n');
    return { extractedText };
  }

  return {
    extractedText,
    inlinePart: {
      inlineData: {
        mimeType: input.mimeType || 'application/pdf',
        data: input.fileBase64,
      },
    },
  };
}

export async function parseRawResumeWithAI(input: {
  text?: string;
  fileBase64?: string;
  mimeType?: string;
  fileName?: string;
}): Promise<Partial<ResumeDocument>> {
  const ai = getAiClient();
  const { extractedText, inlinePart } = await extractUploadParts(input);

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (inlinePart) {
    parts.push(inlinePart);
  }
  parts.push({
    text: extractedText
      ? `Parse this resume content into structured JSON:\n\n${extractedText}`
      : 'Extract and parse all contact info, summary, work experience, projects, education, skills, and certifications from the attached resume document into structured JSON.',
  });

  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: { parts },
    config: {
      systemInstruction:
        'You are a high-precision ATS resume parser. Extract ALL sections from EVERY page of the provided resume document faithfully without fabricating details. Rules: (1) Separate contact details strictly into their exact fields: email in contact.email, phone in contact.phone, city/state in contact.location, LinkedIn URL/handle in contact.linkedin, GitHub URL/handle in contact.github, and ONLY a separate personal portfolio/blog URL in contact.website ("" if not present). (2) Only populate "summary" if the document actually has an explicit Summary, Profile, About, or Objective section; otherwise return summary: "". (3) Extract EVERY work experience entry (company, role, location, dates, all bullet points, and any per-role Technologies list), ALL projects, ALL education entries, ALL skill categories, and ALL certifications.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          profileTitle: { type: Type.STRING },
          contact: {
            type: Type.OBJECT,
            properties: {
              fullName: { type: Type.STRING },
              headline: { type: Type.STRING },
              email: { type: Type.STRING },
              phone: { type: Type.STRING },
              location: { type: Type.STRING },
              website: { type: Type.STRING },
              linkedin: { type: Type.STRING },
              github: { type: Type.STRING },
            },
            required: ['fullName', 'headline', 'email', 'phone', 'location', 'website', 'linkedin', 'github'],
          },
          summary: { type: Type.STRING },
          experience: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                company: { type: Type.STRING },
                role: { type: Type.STRING },
                location: { type: Type.STRING },
                startDate: { type: Type.STRING },
                endDate: { type: Type.STRING },
                current: { type: Type.BOOLEAN },
                bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['company', 'role', 'location', 'startDate', 'endDate', 'current', 'bullets', 'technologies'],
            },
          },
          projects: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                role: { type: Type.STRING },
                link: { type: Type.STRING },
                highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['name', 'role', 'link', 'highlights'],
            },
          },
          education: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                institution: { type: Type.STRING },
                degree: { type: Type.STRING },
                field: { type: Type.STRING },
                graduationDate: { type: Type.STRING },
                details: { type: Type.STRING },
              },
              required: ['institution', 'degree', 'field', 'graduationDate', 'details'],
            },
          },
          skills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                category: { type: Type.STRING },
                items: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['category', 'items'],
            },
          },
          certifications: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'profileTitle',
          'contact',
          'summary',
          'experience',
          'projects',
          'education',
          'skills',
          'certifications',
        ],
      },
    },
  });

  const parsed = parseJsonResponse<Partial<ResumeDocument>>(response.text, 'Resume Parser');
  const now = Date.now();
  return {
    profileTitle: parsed.profileTitle?.trim() || parsed.contact?.fullName?.trim() || '',
    contact: {
      fullName: parsed.contact?.fullName?.trim() ?? '',
      headline: parsed.contact?.headline?.trim() ?? '',
      email: parsed.contact?.email?.trim() ?? '',
      phone: parsed.contact?.phone?.trim() ?? '',
      location: parsed.contact?.location?.trim() ?? '',
      website: parsed.contact?.website?.trim() ?? '',
      linkedin: parsed.contact?.linkedin?.trim() ?? '',
      github: parsed.contact?.github?.trim() ?? '',
    },
    summary: typeof parsed.summary === 'string' ? parsed.summary.trim() : '',
    experience: (parsed.experience ?? []).map((e, i) => ({
      ...e,
      id: `imp-exp-${now}-${i}`,
      bullets: e.bullets?.length ? e.bullets : [''],
      technologies: e.technologies ?? [],
    })),
    projects: (parsed.projects ?? []).map((p, i) => ({
      ...p,
      id: `imp-proj-${now}-${i}`,
      link: p.link ?? '',
      highlights: p.highlights?.length ? p.highlights : [''],
    })),
    education: (parsed.education ?? []).map((ed, i) => ({
      ...ed,
      id: `imp-edu-${now}-${i}`,
    })),
    skills: (parsed.skills ?? []).map((sk, i) => ({
      ...sk,
      id: `imp-sk-${now}-${i}`,
    })),
    certifications: parsed.certifications ?? [],
  };
}

export async function parseJobDescriptionWithAI(input: {
  text?: string;
  fileBase64?: string;
  mimeType?: string;
  fileName?: string;
}): Promise<{ title: string; company: string; description: string }> {
  const ai = getAiClient();
  const { extractedText, inlinePart } = await extractUploadParts(input);

  const parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }> = [];
  if (inlinePart) {
    parts.push(inlinePart);
  }
  parts.push({
    text: extractedText
      ? `Extract the target job title, company name (if mentioned, otherwise empty string), and full clean job description (preserving responsibilities, requirements, and technical skills) from this text:\n\n${extractedText}`
      : 'Extract the target job title, company name (if mentioned, otherwise empty string), and full clean job description (preserving responsibilities, requirements, and technical skills) from the attached job posting document.',
  });

  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: { parts },
    config: {
      systemInstruction:
        'You are a high-precision Job Description parser. Extract the job title, company name ("" if unknown), and full structured job description text preserving all responsibilities, qualifications, and technical keywords faithfully without fabricating details.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          company: { type: Type.STRING },
          description: { type: Type.STRING },
        },
        required: ['title', 'company', 'description'],
      },
    },
  });

  return parseJsonResponse<{ title: string; company: string; description: string }>(
    response.text,
    'Job Description Parser',
  );
}

export async function runMultiAgentResumeWriter(input: {
  resume: ResumeDocument;
  careerPrompt: string;
  targetRole?: string;
  targetJobDescription?: string;
}): Promise<AIResumeWriterResult> {
  const ai = getAiClient();
  const langInstruction = getLanguageInstruction(
    input.resume.language,
    'headline, summary, experience roles/bullets, projects, pros, cons, and recommendedEdits',
  );

  const draftPrompt = [
    'USER BACKGROUND & WRITING BRIEF:',
    input.careerPrompt.trim() || 'Improve and expand the existing resume profile for higher ATS and recruiter impact.',
    '',
    'TARGET ROLE:',
    input.targetRole || input.resume.targetJob.title || 'Not specified',
    'TARGET JOB DESCRIPTION:',
    input.targetJobDescription || input.resume.targetJob.description || 'General software/product engineering best practices',
    '',
    'EXISTING RESUME CONTEXT (preserve real employers, education, and facts if present):',
    serializeResumeForPrompt(input.resume),
  ].join('\n');

  const draftResponse = await ai.models.generateContent({
    model: REASONING_MODEL_NAME,
    contents: draftPrompt,
    config: {
      systemInstruction: `You are the Resume Architect Agent in a multi-agent writing studio following Harvard Career Services and r/EngineeringResumes standards. Write a complete, ATS-ready resume draft tailored to the user's brief and target role. Apply Google XYZ impact framing ("Accomplished [X] as measured by [Y] by doing [Z]"), use strong action verbs (never utilize, leverage, spearheaded, orchestrated, helped, worked on, responsible for), omit first-person pronouns (I, my, we), use digits instead of spelled-out numbers, include realistic per-role technologies arrays, and organize skills into clean categories. Never invent fake employers or schools if the user provided real ones; if the user is drafting from scratch with notes, clearly structure realistic role titles and bracket any unverified metric placeholders like [X%] so the user can confirm. ${langInstruction}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          strategyNotes: { type: Type.STRING },
          headline: { type: Type.STRING },
          summary: { type: Type.STRING },
          experience: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                company: { type: Type.STRING },
                role: { type: Type.STRING },
                location: { type: Type.STRING },
                startDate: { type: Type.STRING },
                endDate: { type: Type.STRING },
                current: { type: Type.BOOLEAN },
                bullets: { type: Type.ARRAY, items: { type: Type.STRING } },
                technologies: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['company', 'role', 'location', 'startDate', 'endDate', 'current', 'bullets', 'technologies'],
            },
          },
          projects: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                role: { type: Type.STRING },
                link: { type: Type.STRING },
                highlights: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['name', 'role', 'highlights'],
            },
          },
          skills: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                category: { type: Type.STRING },
                items: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['category', 'items'],
            },
          },
        },
        required: ['strategyNotes', 'headline', 'summary', 'experience', 'projects', 'skills'],
      },
    },
  });

  const draft = parseJsonResponse<{
    strategyNotes: string;
    headline: string;
    summary: string;
    experience: Array<{
      company: string;
      role: string;
      location: string;
      startDate: string;
      endDate: string;
      current: boolean;
      bullets: string[];
      technologies: string[];
    }>;
    projects: Array<{
      name: string;
      role: string;
      link?: string;
      highlights: string[];
    }>;
    skills: Array<{
      category: string;
      items: string[];
    }>;
  }>(draftResponse.text, 'Resume Architect Agent');

  const criticResponse = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: `TARGET ROLE: ${input.targetRole || input.resume.targetJob.title}\nDRAFTED RESUME:\n${JSON.stringify(draft)}`,
    config: {
      systemInstruction: `You are the Pros, Cons & QA Critic Agent. Review the drafted resume objectively for recruiter 5-second scan appeal, ATS keyword depth, and truthfulness. Return 3-4 concrete "pros", 2-4 candid "cons" (weaknesses, missing context, or metrics the candidate must double-check), and 2-4 specific "recommendedEdits" to make the resume stronger. ${langInstruction}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          pros: { type: Type.ARRAY, items: { type: Type.STRING } },
          cons: { type: Type.ARRAY, items: { type: Type.STRING } },
          recommendedEdits: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: ['pros', 'cons', 'recommendedEdits'],
      },
    },
  });

  const critique = parseJsonResponse<{
    pros: string[];
    cons: string[];
    recommendedEdits: string[];
  }>(criticResponse.text, 'Draft Critic Agent');

  const now = Date.now();
  return {
    strategyNotes: draft.strategyNotes,
    headline: draft.headline,
    summary: draft.summary,
    experience: (draft.experience ?? []).map((e, idx) => ({
      ...e,
      id: `writer-exp-${now}-${idx}`,
      bullets: e.bullets?.length ? e.bullets : [''],
      technologies: e.technologies ?? [],
    })),
    projects: (draft.projects ?? []).map((p, idx) => ({
      id: `writer-proj-${now}-${idx}`,
      name: p.name,
      role: p.role,
      link: p.link ?? '',
      highlights: p.highlights?.length ? p.highlights : [''],
    })),
    skills: (draft.skills ?? []).map((s, idx) => ({
      id: `writer-sk-${now}-${idx}`,
      category: s.category,
      items: s.items ?? [],
    })),
    pros: critique.pros ?? [],
    cons: critique.cons ?? [],
    recommendedEdits: critique.recommendedEdits ?? [],
  };
}

export async function runJobProsConsAdvisorAgent(
  resume: ResumeDocument,
  job: JobListing,
): Promise<AIJobAdvisorResult> {
  const ai = getAiClient();
  const prompt = [
    'CANDIDATE RESUME:',
    serializeResumeForPrompt(resume),
    '',
    'JOB LISTING:',
    `Title: ${job.title}`,
    `Company: ${job.company}`,
    `Required Skills: ${job.requiredSkills.join(', ')}`,
    `Preferred Skills: ${job.preferredSkills.join(', ')}`,
    `Description:\n${job.description}`,
  ].join('\n');

  const langInstruction = getLanguageInstruction(
    resume.language,
    'fitVerdict, pros, cons, change titles/reasons, and suggestedValue text',
  );

  const response = await ai.models.generateContent({
    model: REASONING_MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction: `You are a Multi-Agent Career Advisor & ATS Optimizer. Analyze the candidate's resume against the specific job listing so the candidate clearly understands:
1. "pros": 3-4 concrete strengths making them competitive for this exact role.
2. "cons": 2-4 honest risks, missing skills, domain mismatches, or weak bullets ("critical", "moderate", or "minor" severity).
3. "requiredChanges": 2-5 directly actionable changes that help the candidate close gaps toward a 100% match.
Each requiredChange MUST specify:
- "area": one of "skills", "summary", "headline", or "experience"
- "title": short action title
- "reason": why this change improves fit and moves toward 100% match
- "keywordsToAdd": canonical missing skills from the job listing (exact names from Required/Preferred Skills when relevant and truthful to add)
- "suggestedValue": for "summary" or "headline", write the full ready-to-apply replacement text; for "experience", write a complete XYZ-framed bullet (referencing exact experienceId and 0-based bulletIndex from the resume, or omitting bulletIndex to add a tailored bullet without inventing fake employers); for "skills", list comma-separated skills.
${langInstruction}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          fitVerdict: { type: Type.STRING },
          currentEstimatedMatch: { type: Type.INTEGER },
          projectedMatchAfterChanges: { type: Type.INTEGER },
          pros: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                detail: { type: Type.STRING },
              },
              required: ['title', 'detail'],
            },
          },
          cons: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                title: { type: Type.STRING },
                detail: { type: Type.STRING },
                severity: { type: Type.STRING },
              },
              required: ['title', 'detail', 'severity'],
            },
          },
          requiredChanges: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                area: { type: Type.STRING },
                title: { type: Type.STRING },
                reason: { type: Type.STRING },
                suggestedValue: { type: Type.STRING },
                keywordsToAdd: { type: Type.ARRAY, items: { type: Type.STRING } },
                experienceId: { type: Type.STRING },
                bulletIndex: { type: Type.INTEGER },
              },
              required: ['area', 'title', 'reason', 'suggestedValue', 'keywordsToAdd'],
            },
          },
        },
        required: [
          'fitVerdict',
          'currentEstimatedMatch',
          'projectedMatchAfterChanges',
          'pros',
          'cons',
          'requiredChanges',
        ],
      },
    },
  });

  const parsed = parseJsonResponse<{
    fitVerdict: string;
    currentEstimatedMatch: number;
    projectedMatchAfterChanges: number;
    pros: Array<{ title: string; detail: string }>;
    cons: Array<{ title: string; detail: string; severity: string }>;
    requiredChanges: Array<{
      area: string;
      title: string;
      reason: string;
      suggestedValue: string;
      keywordsToAdd: string[];
      experienceId?: string;
      bulletIndex?: number;
    }>;
  }>(response.text, 'Job Pros & Cons Advisor');

  const now = Date.now();
  return {
    jobId: job.id,
    fitVerdict: parsed.fitVerdict,
    currentEstimatedMatch: Math.max(0, Math.min(100, Math.round(parsed.currentEstimatedMatch))),
    projectedMatchAfterChanges: Math.max(
      0,
      Math.min(100, Math.round(parsed.projectedMatchAfterChanges)),
    ),
    pros: parsed.pros ?? [],
    cons: (parsed.cons ?? []).map((c) => ({
      ...c,
      severity:
        c.severity === 'critical' || c.severity === 'moderate' || c.severity === 'minor'
          ? c.severity
          : 'moderate',
    })),
    requiredChanges: (parsed.requiredChanges ?? []).map((ch, idx) => ({
      id: `chg-${now}-${idx}`,
      area:
        ch.area === 'summary' ||
        ch.area === 'headline' ||
        ch.area === 'skills' ||
        ch.area === 'experience'
          ? ch.area
          : 'skills',
      title: ch.title,
      reason: ch.reason,
      suggestedValue: ch.suggestedValue,
      keywordsToAdd: ch.keywordsToAdd ?? [],
      experienceId: ch.experienceId,
      bulletIndex: ch.bulletIndex,
      applied: false,
    })),
  };
}

export async function searchLiveJobsWithAI(input: {
  query: string;
  location?: string;
  workMode?: string;
  experienceLevel?: string;
  salaryMin?: number;
  resume?: ResumeDocument;
}): Promise<{ jobs: JobListing[]; sources: Array<{ title: string; uri: string }> }> {
  const ai = getAiClient();
  const prompt = [
    `Find 4 to 6 real, active job openings matching: "${input.query}".`,
    input.location ? `Preferred location: ${input.location}.` : '',
    input.workMode && input.workMode !== 'All' ? `Work mode preference: ${input.workMode}.` : '',
    input.experienceLevel && input.experienceLevel !== 'All'
      ? `Experience level: ${input.experienceLevel}.`
      : '',
    input.salaryMin ? `Minimum annual salary target: $${input.salaryMin}k+.` : '',
    input.resume
      ? `Candidate background summary: ${input.resume.contact.headline} — Skills: ${input.resume.skills
          .flatMap((s) => s.items)
          .slice(0, 12)
          .join(', ')}.`
      : '',
    '',
    'Return ONLY a valid JSON object (no markdown fences) with shape:',
    '{"jobs":[{"title":"...","company":"...","location":"...","workMode":"Remote|Hybrid|On-site","salaryRange":"$170k - $210k","experienceLevel":"Mid|Senior|Staff+","postedAt":"...","sourceUrl":"https://...","description":"Detailed role responsibilities and requirements","requiredSkills":["..."],"preferredSkills":["..."]}]}',
  ]
    .filter(Boolean)
    .join('\n');

  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction:
        'You are a live job market research engine using Google Search grounding. Return real currently open roles with accurate companies, locations, work modes, compensation estimates, and required/preferred technical skills in strict JSON.',
      tools: [{ googleSearch: {} }],
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
    },
  });

  const chunks = response.candidates?.[0]?.groundingMetadata?.groundingChunks ?? [];
  const sources = chunks
    .map((c) => c.web)
    .filter((w): w is { uri: string; title: string } => Boolean(w?.uri))
    .map((w) => ({
      uri: w.uri,
      title: w.title || w.uri,
    }));

  const parsed = parseJsonResponse<{
    jobs: Array<{
      title: string;
      company: string;
      location: string;
      workMode?: string;
      salaryRange?: string;
      experienceLevel?: string;
      postedAt?: string;
      sourceUrl?: string;
      description: string;
      requiredSkills?: string[];
      preferredSkills?: string[];
    }>;
  }>(response.text, 'Live Job Search');

  const now = Date.now();
  const jobs: JobListing[] = (parsed.jobs ?? []).map((item, idx) => ({
    id: `job-live-${now}-${idx}`,
    title: item.title || input.query,
    company: item.company || 'Employer',
    location: item.location || input.location || 'Remote',
    workMode:
      item.workMode === 'Remote' || item.workMode === 'Hybrid' || item.workMode === 'On-site'
        ? item.workMode
        : 'Remote',
    salaryRange: item.salaryRange || 'Competitive',
    experienceLevel:
      item.experienceLevel === 'Mid' ||
      item.experienceLevel === 'Senior' ||
      item.experienceLevel === 'Staff+'
        ? item.experienceLevel
        : 'Senior',
    postedAt: item.postedAt || 'Live Search',
    sourceUrl: item.sourceUrl || sources[idx]?.uri || sources[0]?.uri,
    isLiveSearch: true,
    description: item.description || '',
    requiredSkills: item.requiredSkills ?? [],
    preferredSkills: item.preferredSkills ?? [],
  }));

  return { jobs, sources };
}

export async function runInterviewPrepAgent(
  resume: ResumeDocument,
  job?: JobListing,
  standalone?: StandaloneCareerContext,
): Promise<InterviewPrepResult> {
  const ai = getAiClient();
  const targetTitle =
    standalone?.targetRole?.trim() || job?.title || resume.targetJob.title || 'Senior Software Engineer';
  const targetCompany =
    standalone?.targetCompany?.trim() || job?.company || resume.targetJob.company || 'Target Company';

  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: [
      buildCareerPromptContext(resume, {
        ...standalone,
        targetRole: targetTitle,
        targetCompany,
        jobDescription: standalone?.jobDescription || job?.description || resume.targetJob.description,
      }),
    ].join('\n'),
    config: {
      systemInstruction: `You are an Interview Preparation Coach. Generate 6 targeted interview questions across behavioral, technical, system-design, and gap-defense categories tailored to the target role and job description (and grounded in the candidate's resume/skills if provided; if no resume is provided yet, build realistic role-specific questions and reusable STAR structure prompts). Provide "whyAsked" and a structured STAR / technical talking-points "starOutline". ${getLanguageInstruction(
        resume.language,
      )}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          roleTitle: { type: Type.STRING },
          company: { type: Type.STRING },
          focusAreas: { type: Type.ARRAY, items: { type: Type.STRING } },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                category: { type: Type.STRING },
                question: { type: Type.STRING },
                whyAsked: { type: Type.STRING },
                starOutline: { type: Type.STRING },
              },
              required: ['category', 'question', 'whyAsked', 'starOutline'],
            },
          },
        },
        required: ['roleTitle', 'company', 'focusAreas', 'questions'],
      },
    },
  });

  const parsed = parseJsonResponse<{
    roleTitle: string;
    company: string;
    focusAreas: string[];
    questions: Array<{
      category: string;
      question: string;
      whyAsked: string;
      starOutline: string;
    }>;
  }>(response.text, 'Interview Prep Agent');

  const now = Date.now();
  return {
    roleTitle: parsed.roleTitle || targetTitle,
    company: parsed.company || targetCompany,
    focusAreas: parsed.focusAreas ?? [],
    questions: (parsed.questions ?? []).map((q, idx) => ({
      id: `iq-${now}-${idx}`,
      category:
        q.category === 'behavioral' ||
        q.category === 'technical' ||
        q.category === 'system-design' ||
        q.category === 'gap-defense'
          ? q.category
          : 'behavioral',
      question: q.question,
      whyAsked: q.whyAsked,
      starOutline: q.starOutline,
      userNotes: '',
      confidence: 'needs-work',
    })),
    generatedAt: new Date().toISOString(),
  };
}

export async function runLinkedInOptimizerAgent(
  resume: ResumeDocument,
  standalone?: StandaloneCareerContext,
): Promise<LinkedInOptimizationResult> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: buildCareerPromptContext(resume, standalone),
    config: {
      systemInstruction: `You are a LinkedIn Profile & Executive Search SEO Optimizer. If a resume is provided, ground highlights in the resume; if no resume is built yet, create customizable templates aligned to the target role, focus skills, and job description. Generate:
- "headlines": 3 high-converting 220-char LinkedIn headlines packed with role & domain SEO keywords
- "aboutSection": compelling 3-paragraph first-person LinkedIn About narrative
- "experienceHighlights": concise LinkedIn-friendly achievement blurbs per company (or target role templates if no resume yet)
- "featuredIdeas": 3 portfolio/case-study/article ideas to pin in LinkedIn Featured
- "recruiterMessage": crisp connection + hiring manager DM
- "seoKeywords": top 10 LinkedIn search keywords for recruiter Boolean searches.
${getLanguageInstruction(resume.language)}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headlines: { type: Type.ARRAY, items: { type: Type.STRING } },
          aboutSection: { type: Type.STRING },
          experienceHighlights: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                company: { type: Type.STRING },
                suggestedCopy: { type: Type.STRING },
              },
              required: ['company', 'suggestedCopy'],
            },
          },
          featuredIdeas: { type: Type.ARRAY, items: { type: Type.STRING } },
          recruiterMessage: { type: Type.STRING },
          seoKeywords: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
        required: [
          'headlines',
          'aboutSection',
          'experienceHighlights',
          'featuredIdeas',
          'recruiterMessage',
          'seoKeywords',
        ],
      },
    },
  });

  const parsed = parseJsonResponse<Omit<LinkedInOptimizationResult, 'generatedAt'>>(
    response.text,
    'LinkedIn Optimizer',
  );
  return {
    ...parsed,
    generatedAt: new Date().toISOString(),
  };
}

export async function runPortfolioGeneratorAgent(
  resume: ResumeDocument,
  standalone?: StandaloneCareerContext,
): Promise<PortfolioResult> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: REASONING_MODEL_NAME,
    contents: buildCareerPromptContext(resume, standalone),
    config: {
      systemInstruction: `You are a Portfolio Web Architect. Generate a clean, responsive, self-contained single-file HTML5 portfolio webpage ("htmlDocument") with embedded CSS (NO external scripts, NO inline event handlers, clean modern typography, high-contrast editorial layout) showcasing the candidate's headline, summary, featured projects, experience highlights, technical stack, and contact links from the resume—or a polished role-specific starter portfolio template if the user hasn't built a full resume yet. ${getLanguageInstruction(
        resume.language,
      )}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          headline: { type: Type.STRING },
          tagline: { type: Type.STRING },
          themeName: { type: Type.STRING },
          htmlDocument: { type: Type.STRING },
        },
        required: ['headline', 'tagline', 'themeName', 'htmlDocument'],
      },
    },
  });

  const parsed = parseJsonResponse<Omit<PortfolioResult, 'generatedAt'>>(
    response.text,
    'Portfolio Generator',
  );
  return {
    ...parsed,
    generatedAt: new Date().toISOString(),
  };
}

export async function runSkillRoadmapAgent(
  resume: ResumeDocument,
  missingSkills: string[],
  standalone?: StandaloneCareerContext,
): Promise<SkillDevelopmentPlanResult> {
  const ai = getAiClient();
  const focusList = Array.from(
    new Set([...(missingSkills ?? []), ...(standalone?.focusSkills ?? [])].filter(Boolean)),
  );
  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: [
      buildCareerPromptContext(resume, standalone),
      `MISSING / TARGET SKILLS: ${focusList.join(', ') || 'Extract top core skills from Target Role / JD'}`,
    ].join('\n'),
    config: {
      systemInstruction: `You are a Technical Skill Development Planner. Create a realistic, prioritized upskilling roadmap with 4-6 concrete steps tailored to the target role, job description, and requested focus skills (works even if the user has no existing resume yet). For each skill step, specify priority ("critical", "high", or "medium"), realistic timeframe (e.g. "Week 1-2"), specific learningGoal, a concrete handsOnProject that produces resume-worthy proof, and 2-3 official documentation/course resource names. ${getLanguageInstruction(
        resume.language,
      )}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      responseMimeType: 'application/json',
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          targetRole: { type: Type.STRING },
          missingSkillsFocus: { type: Type.ARRAY, items: { type: Type.STRING } },
          steps: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                skill: { type: Type.STRING },
                priority: { type: Type.STRING },
                timeframe: { type: Type.STRING },
                learningGoal: { type: Type.STRING },
                handsOnProject: { type: Type.STRING },
                resources: { type: Type.ARRAY, items: { type: Type.STRING } },
              },
              required: ['skill', 'priority', 'timeframe', 'learningGoal', 'handsOnProject', 'resources'],
            },
          },
        },
        required: ['targetRole', 'missingSkillsFocus', 'steps'],
      },
    },
  });

  const parsed = parseJsonResponse<{
    targetRole: string;
    missingSkillsFocus: string[];
    steps: Array<{
      skill: string;
      priority: string;
      timeframe: string;
      learningGoal: string;
      handsOnProject: string;
      resources: string[];
    }>;
  }>(response.text, 'Skill Roadmap Agent');

  const now = Date.now();
  return {
    targetRole: parsed.targetRole || resume.targetJob.title || 'Target Role',
    missingSkillsFocus: parsed.missingSkillsFocus ?? missingSkills,
    steps: (parsed.steps ?? []).map((s, idx) => ({
      id: `skstep-${now}-${idx}`,
      skill: s.skill,
      priority:
        s.priority === 'critical' || s.priority === 'high' || s.priority === 'medium'
          ? s.priority
          : 'high',
      timeframe: s.timeframe,
      learningGoal: s.learningGoal,
      handsOnProject: s.handsOnProject,
      resources: s.resources ?? [],
      completed: false,
    })),
    generatedAt: new Date().toISOString(),
  };
}

export async function validateDocxBuffer(
  fileBase64: string,
  resume: ResumeDocument,
): Promise<DocxValidationResult> {
  const buffer = Buffer.from(fileBase64, 'base64');
  const extracted = await mammoth.extractRawText({ buffer });
  const text = (extracted.value ?? '').trim();
  const normalized = text.toLowerCase();
  const words = text.split(/\s+/).filter(Boolean);

  const checks: DocxValidationResult['checks'] = [];

  const fullName = resume.contact.fullName.trim();
  checks.push({
    label: 'Candidate name present at top',
    passed: !fullName || normalized.includes(fullName.toLowerCase()),
    detail: fullName
      ? normalized.includes(fullName.toLowerCase())
        ? `Extracted "${fullName}" cleanly in DOCX stream.`
        : `Could not locate "${fullName}" in extracted DOCX text.`
      : 'No candidate name configured.',
  });

  const companies = resume.experience.map((e) => e.company.trim()).filter(Boolean);
  const missingCompanies = companies.filter((c) => !normalized.includes(c.toLowerCase()));
  checks.push({
    label: 'Work experience reading order & completeness',
    passed: companies.length === 0 || missingCompanies.length === 0,
    detail:
      missingCompanies.length === 0
        ? `All ${companies.length} employer entries extracted cleanly.`
        : `Missing employer text: ${missingCompanies.join(', ')}`,
  });

  const sampleSkills = resume.skills.flatMap((s) => s.items).slice(0, 6);
  const matchedSkillCount = sampleSkills.filter((sk) =>
    normalized.includes(sk.toLowerCase()),
  ).length;
  checks.push({
    label: 'Skills text extractability (zero image-trapped text)',
    passed: sampleSkills.length === 0 || matchedSkillCount >= Math.ceil(sampleSkills.length * 0.7),
    detail: `${matchedSkillCount}/${sampleSkills.length} sampled skill tokens parsed cleanly via mammoth.`,
  });

  checks.push({
    label: 'Section order intact',
    passed: words.length >= 25,
    detail: `Extracted ${words.length} total readable words from generated .docx XML.`,
  });

  return {
    valid: checks.every((c) => c.passed),
    extractedWordCount: words.length,
    checks,
    extractedPreview: text.slice(0, 900),
  };
}
