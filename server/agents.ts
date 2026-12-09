import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import mammoth from 'mammoth';
import WordExtractor from 'word-extractor';
import type {
  AIAtsAuditResult,
  AIJobAdvisorResult,
  AIResumeWriterResult,
  CoverLetterData,
  JDStrategyResult,
  JobListing,
  ResumeDocument,
  RewriteProposal,
} from '../src/types/resume.ts';

const FAST_MODEL_NAME = 'gemini-3.1-flash-lite';
const REASONING_MODEL_NAME = 'gemini-3.1-flash-lite';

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

function serializeResumeForPrompt(resume: ResumeDocument): string {
  const lines: string[] = [
    `Name: ${resume.contact.fullName || 'Not provided'}`,
    `Headline: ${resume.contact.headline || 'Not provided'}`,
    `Location: ${resume.contact.location || 'Not provided'}`,
    `Summary: ${resume.summary || 'Not provided'}`,
    '',
    'WORK EXPERIENCE:',
  ];

  for (const exp of resume.experience) {
    lines.push(`[ID:${exp.id}] ${exp.role} at ${exp.company} (${exp.startDate} - ${exp.current ? 'Present' : exp.endDate})`);
    exp.bullets.forEach((b, idx) => {
      lines.push(`  - [BulletIndex:${idx}] ${b}`);
    });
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

  return lines.join('\n');
}

function parseJsonResponse<T>(rawText: string | undefined, fallbackMsg: string): T {
  if (!rawText) {
    throw new Error(`Empty response from AI model (${fallbackMsg}).`);
  }
  try {
    return JSON.parse(rawText.trim()) as T;
  } catch {
    throw new Error(`Model returned malformed JSON (${fallbackMsg}).`);
  }
}

export async function runJDStrategistAgent(resume: ResumeDocument): Promise<JDStrategyResult> {
  const ai = getAiClient();
  const userGoalsSection = resume.targetJob.userGoals?.trim()
    ? `\n\nUSER PRIORITIES & ADDITIONAL CONTEXT:\n${resume.targetJob.userGoals.trim()}`
    : '';
  const jdContent = `Target Role: ${resume.targetJob.title}\nCompany: ${resume.targetJob.company}\nDescription:\n${resume.targetJob.description}${userGoalsSection}`;

  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: jdContent,
    config: {
      systemInstruction:
        'You are Agent 1 (JD Deconstructor & Keyword Strategist) in a multi-agent ATS pipeline. Extract exact canonical technical skills, preferred tools, domain competencies, high-signal action verbs, and core must-have requirements from the target job description. Keep keyword strings concise (1-4 words) so they match cleanly inside an ATS scanner.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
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
      systemInstruction:
        'You are Agent 2 (ATS Audit & Recruiter Evaluation Engine) trained on Harvard Career Services, r/EngineeringResumes, and modern hiring pipelines (5-20 second human recruiter scan). Evaluate semantic alignment, domain context (industry, system type, data sensitivity), quantified impact, and flag weak/superfluous verbs (responsible for, helped, utilized, leveraged, spearheaded) or missing domain context. Provide a calibrated 0-100 semanticScore, a crisp 1-sentence verdict, a candid 1-sentence 5-second recruiter scan impression, 3-4 concrete strengths, and 3-5 prioritized gaps with severity ("critical", "recommended", or "optional") and actionable fix hints.',
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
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

  const langInstruction =
    resume.language === 'es'
      ? 'Write all proposedText values in natural, professional Spanish using strong Spanish past-tense action verbs (Arquitecté, Desarrollé, Implementé, Optimicé, Reduje, Lideré), keeping canonical tech terms (React, Node.js, DDD, CI/CD, AWS) in English.'
      : 'Write in active US English.';

  const response = await ai.models.generateContent({
    model: REASONING_MODEL_NAME,
    contents: prompt,
    config: {
      systemInstruction: `You are Agent 3 (Experience & Impact Refiner) following Harvard Career Services and r/EngineeringResumes standards. Generate up to 5 high-leverage rewrite proposals: 1 for the professional summary (targetType="summary") and up to 4 for weak or under-quantified work experience bullets (targetType="bullet"). For bullets, match exact experienceId and 0-based bulletIndex from the prompt. Apply Google XYZ impact framing ("Accomplished [X] as measured by [Y] by doing [Z]"), inject concrete industry/domain context (e.g. fintech compliance, healthcare PHI, high-throughput telemetry), omit first-person pronouns (I/my/we), avoid superfluous/weak verbs (utilized, leveraged, spearheaded, orchestrated, helped, worked on, responsible for), use digits instead of spelled-out numbers, and NEVER invent fake employers, degrees, or fabricated metrics. ${langInstruction}`,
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
          },
          required: [
            'targetType',
            'contextLabel',
            'originalText',
            'proposedText',
            'rationale',
            'keywordsAdded',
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
    status: 'pending' as const,
  }));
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
      systemInstruction: `You are Agent 4 (Cover Letter & Recruiter Pitch Architect). Write a tailored, authentic 3-paragraph cover letter grounded strictly in facts from the resume, plus a crisp 2-sentence LinkedIn/email recruiter outreach note. Avoid generic fluff ("I am writing to express my keen interest"). Lead with concrete domain achievements aligned to the target role. ${
        resume.language === 'es'
          ? 'Write the cover letter and recruiter note in natural professional Spanish (keeping canonical English technical stack terms).'
          : ''
      }`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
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

export async function refineSingleBulletWithAI(
  bullet: string,
  roleContext: string,
  targetJobDescription: string,
  language: 'en' | 'es' = 'en',
): Promise<{ refined: string; rationale: string }> {
  const ai = getAiClient();
  const response = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: `Role: ${roleContext}\nOriginal bullet: ${bullet}\nTarget job context:\n${targetJobDescription || 'General industry best practices'}`,
    config: {
      systemInstruction: `Refine this single resume bullet using Google XYZ impact framing and Harvard/r-EngineeringResumes standards: start with a strong action verb (avoid utilized, leveraged, spearheaded, helped, worked on), include domain context, use digits for numbers, omit personal pronouns (I/my/we), keep it 1-2 lines, and preserve truthful facts. ${
        language === 'es'
          ? 'Write the refined bullet in natural professional Spanish keeping technical stack terms in English.'
          : ''
      } Return JSON with "refined" and "rationale".`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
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
      // Fallback: some .doc files are actually OOXML (.docx) or plain text
      try {
        const mammothFallback = await mammoth.extractRawText({ buffer });
        if (mammothFallback.value?.trim()) {
          extractedText = [extractedText, mammothFallback.value.trim()].filter(Boolean).join('\n\n');
          return { extractedText };
        }
      } catch {
        // continue to UTF-8 text check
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
  const langInstruction =
    input.resume.language === 'es'
      ? 'Write headline, summary, experience roles/bullets, projects, pros, cons, and recommendedEdits in natural professional Spanish while keeping canonical technical stack names (React, TypeScript, Node.js, AWS, Docker, PostgreSQL) in English.'
      : 'Write in active, concise US English.';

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

  // Agent A: Career Positioning & XYZ Resume Architect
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

  // Agent B: Pros, Cons & QA Critic Agent
  const criticResponse = await ai.models.generateContent({
    model: FAST_MODEL_NAME,
    contents: `TARGET ROLE: ${input.targetRole || input.resume.targetJob.title}\nDRAFTED RESUME:\n${JSON.stringify(draft)}`,
    config: {
      systemInstruction: `You are the Pros, Cons & QA Critic Agent. Review the drafted resume objectively for recruiter 5-second scan appeal, ATS keyword depth, and truthfulness. Return 3-4 concrete "pros", 2-4 candid "cons" (weaknesses, missing context, or metrics the candidate must double-check), and 2-4 specific "recommendedEdits" to make the resume stronger. ${langInstruction}`,
      thinkingConfig: { thinkingLevel: ThinkingLevel.MINIMAL },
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

  const langInstruction =
    resume.language === 'es'
      ? 'Write fitVerdict, pros, cons, change titles/reasons, and suggestedValue text in natural professional Spanish while keeping canonical English tech skill tokens unchanged.'
      : 'Write in crisp US English.';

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
