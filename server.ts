import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath, pathToFileURL } from 'url';
import {
  parseJobDescriptionWithAI,
  parseRawResumeWithAI,
  refineSingleBulletWithAI,
  runATSAuditorAgent,
  runCareerAdvisorAgent,
  runFinalQualityAuditorAgent,
  runImpactRefinerAgent,
  runInterviewPrepAgent,
  runJDStrategistAgent,
  runJobProsConsAdvisorAgent,
  runLinkedInOptimizerAgent,
  runMultiAgentResumeWriter,
  runPitchArchitectAgent,
  runPortfolioGeneratorAgent,
  runRecruiterSimulatorAgent,
  runSkillRoadmapAgent,
  runTechnicalReviewerAgent,
  searchLiveJobsWithAI,
  type StandaloneCareerContext,
  validateDocxBuffer,
} from './server/agents.ts';
import type { JobListing, ResumeDocument, ResumeLanguage } from './src/types/resume.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type PipelineAgentId =
  | 'jd_strategist'
  | 'ats_auditor'
  | 'recruiter_simulator'
  | 'technical_reviewer'
  | 'impact_writer'
  | 'career_advisor'
  | 'pitch_architect'
  | 'quality_auditor';

function formatApiError(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  if (message.includes('GEMINI_API_KEY')) {
    return {
      status: 503,
      message: 'AI service key is missing. Add GEMINI_API_KEY in Settings > Secrets.',
    };
  }
  if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
    return {
      status: 403,
      message: 'Gemini API key was rejected. Please verify your key in Settings > Secrets.',
    };
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return { status: 429, message: 'AI rate limit reached. Please wait a moment and try again.' };
  }
  return { status: 500, message };
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
  });

  app.post('/api/agents/pipeline', async (req, res) => {
    const { resume, masterResume, tone } = req.body as {
      resume?: ResumeDocument;
      masterResume?: ResumeDocument;
      tone?: 'executive' | 'concise' | 'technical';
    };

    if (!resume || !resume.targetJob?.description?.trim()) {
      res
        .status(400)
        .json({ error: 'Please provide both resume content and a target job description.' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.flushHeaders();
    res.write(': connected\n\n');

    const sendEvent = (event: string, data: unknown) => {
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      // Agent 1: JD Deconstructor
      sendEvent('agent_start', {
        agent: 'jd_strategist',
        label: 'Deconstructing Target Job Description',
      });
      const t1 = Date.now();
      const jdStrategy = await runJDStrategistAgent(resume);
      sendEvent('agent_complete', {
        agent: 'jd_strategist',
        durationMs: Date.now() - t1,
        payload: jdStrategy,
      });

      // Agent 2, 3, 4 run concurrently on extracted JD Strategy
      sendEvent('agent_start', { agent: 'ats_auditor', label: 'Auditing Resume Against JD Criteria' });
      sendEvent('agent_start', {
        agent: 'recruiter_simulator',
        label: 'Simulating 8-Second Recruiter Scan',
      });
      sendEvent('agent_start', {
        agent: 'technical_reviewer',
        label: 'Reviewing Technical & Architecture Depth',
      });

      const t2 = Date.now();
      const t3 = Date.now();
      const t4 = Date.now();

      const [atsAudit, recruiterSimulation, technicalReview] = await Promise.all([
        runATSAuditorAgent(resume, jdStrategy).then((payload) => {
          sendEvent('agent_complete', {
            agent: 'ats_auditor',
            durationMs: Date.now() - t2,
            payload,
          });
          return payload;
        }),
        runRecruiterSimulatorAgent(resume, jdStrategy).then((payload) => {
          sendEvent('agent_complete', {
            agent: 'recruiter_simulator',
            durationMs: Date.now() - t3,
            payload,
          });
          return payload;
        }),
        runTechnicalReviewerAgent(resume, jdStrategy).then((payload) => {
          sendEvent('agent_complete', {
            agent: 'technical_reviewer',
            durationMs: Date.now() - t4,
            payload,
          });
          return payload;
        }),
      ]);

      // Agent 5, 6, 7 run concurrently once Audit + Strategy are ready
      sendEvent('agent_start', {
        agent: 'impact_writer',
        label: 'Drafting Evidence-Based XYZ Rewrites',
      });
      sendEvent('agent_start', {
        agent: 'career_advisor',
        label: 'Calibrating Seniority & Career Positioning',
      });
      sendEvent('agent_start', {
        agent: 'pitch_architect',
        label: 'Synthesizing Tailored Cover Letter',
      });

      const t5 = Date.now();
      const t6 = Date.now();
      const t7 = Date.now();

      const [rewriteProposals, careerAdvisor, coverLetter] = await Promise.all([
        runImpactRefinerAgent(resume, jdStrategy, atsAudit).then((proposals) => {
          sendEvent('agent_complete', {
            agent: 'impact_writer',
            durationMs: Date.now() - t5,
            payload: proposals,
          });
          return proposals;
        }),
        runCareerAdvisorAgent(resume, jdStrategy, atsAudit).then((advisor) => {
          sendEvent('agent_complete', {
            agent: 'career_advisor',
            durationMs: Date.now() - t6,
            payload: advisor,
          });
          return advisor;
        }),
        runPitchArchitectAgent(resume, tone ?? 'executive', jdStrategy).then((cl) => {
          sendEvent('agent_complete', {
            agent: 'pitch_architect',
            durationMs: Date.now() - t7,
            payload: cl,
          });
          return cl;
        }),
      ]);

      // Agent 8: Final Quality Auditor
      sendEvent('agent_start', {
        agent: 'quality_auditor',
        label: 'Verifying Consistency & Pre-Export Truthfulness',
      });
      const t8 = Date.now();
      const qualityAudit = await runFinalQualityAuditorAgent(
        {
          ...resume,
          agentReport: {
            ...(resume.agentReport ?? { runAt: new Date().toISOString(), rewriteProposals: [] }),
            jdStrategy,
            atsAudit,
            recruiterSimulation,
            technicalReview,
            careerAdvisor,
            rewriteProposals,
          },
        },
        masterResume,
      );
      sendEvent('agent_complete', {
        agent: 'quality_auditor',
        durationMs: Date.now() - t8,
        payload: qualityAudit,
      });

      sendEvent('pipeline_complete', {
        runAt: new Date().toISOString(),
        jdStrategy,
        atsAudit,
        recruiterSimulation,
        technicalReview,
        careerAdvisor,
        rewriteProposals,
        coverLetter,
        qualityAudit,
      });
      res.end();
    } catch (err) {
      const formatted = formatApiError(err);
      sendEvent('pipeline_error', { status: formatted.status, error: formatted.message });
      res.end();
    }
  });

  app.post('/api/agents/run-single', async (req, res) => {
    const { agent, resume, masterResume, tone } = req.body as {
      agent?: PipelineAgentId;
      resume?: ResumeDocument;
      masterResume?: ResumeDocument;
      tone?: 'executive' | 'concise' | 'technical';
    };

    if (!agent || !resume) {
      res.status(400).json({ error: 'Missing agent identifier or resume payload.' });
      return;
    }

    try {
      const started = Date.now();
      if (agent === 'jd_strategist') {
        if (!resume.targetJob?.description?.trim()) {
          res.status(400).json({ error: 'Target job description is required for JD Strategist.' });
          return;
        }
        const payload = await runJDStrategistAgent(resume);
        res.json({ agent, durationMs: Date.now() - started, payload });
        return;
      }

      if (agent === 'ats_auditor') {
        const payload = await runATSAuditorAgent(resume, resume.agentReport?.jdStrategy);
        res.json({ agent, durationMs: Date.now() - started, payload });
        return;
      }

      if (agent === 'recruiter_simulator') {
        const payload = await runRecruiterSimulatorAgent(resume, resume.agentReport?.jdStrategy);
        res.json({ agent, durationMs: Date.now() - started, payload });
        return;
      }

      if (agent === 'technical_reviewer') {
        const payload = await runTechnicalReviewerAgent(resume, resume.agentReport?.jdStrategy);
        res.json({ agent, durationMs: Date.now() - started, payload });
        return;
      }

      if (agent === 'impact_writer') {
        const payload = await runImpactRefinerAgent(
          resume,
          resume.agentReport?.jdStrategy,
          resume.agentReport?.atsAudit,
        );
        res.json({ agent, durationMs: Date.now() - started, payload });
        return;
      }

      if (agent === 'career_advisor') {
        const payload = await runCareerAdvisorAgent(
          resume,
          resume.agentReport?.jdStrategy,
          resume.agentReport?.atsAudit,
        );
        res.json({ agent, durationMs: Date.now() - started, payload });
        return;
      }

      if (agent === 'pitch_architect') {
        const payload = await runPitchArchitectAgent(
          resume,
          tone ?? resume.coverLetter?.tone ?? 'executive',
          resume.agentReport?.jdStrategy,
        );
        res.json({ agent, durationMs: Date.now() - started, payload });
        return;
      }

      if (agent === 'quality_auditor') {
        const payload = await runFinalQualityAuditorAgent(resume, masterResume);
        res.json({ agent, durationMs: Date.now() - started, payload });
        return;
      }

      res.status(400).json({ error: `Unknown agent: ${agent}` });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/agents/decode-jd', async (req, res) => {
    const { title, company, description, userGoals } = req.body as {
      title?: string;
      company?: string;
      description?: string;
      userGoals?: string;
    };
    if (!description?.trim()) {
      res.status(400).json({ error: 'Job description text is required to decode a JD.' });
      return;
    }
    try {
      const started = Date.now();
      const payload = await runJDStrategistAgent({
        title,
        company,
        description: description.trim(),
        userGoals,
      });
      res.json({ agent: 'jd_strategist', durationMs: Date.now() - started, payload });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/agents/refine-bullet', async (req, res) => {
    const { bullet, roleContext, targetJobDescription, language } = req.body as {
      bullet?: string;
      roleContext?: string;
      targetJobDescription?: string;
      language?: ResumeLanguage;
    };
    if (!bullet?.trim()) {
      res.status(400).json({ error: 'Bullet text is required.' });
      return;
    }

    try {
      const allowedLang: ResumeLanguage =
        language === 'es' || language === 'fr' || language === 'de' || language === 'pt'
          ? language
          : 'en';
      const result = await refineSingleBulletWithAI(
        bullet,
        roleContext ?? '',
        targetJobDescription ?? '',
        allowedLang,
      );
      res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/agents/parse-resume', async (req, res) => {
    const { text, fileBase64, mimeType, fileName } = req.body as {
      text?: string;
      fileBase64?: string;
      mimeType?: string;
      fileName?: string;
    };
    if (!text?.trim() && !fileBase64) {
      res.status(400).json({ error: 'Provide resume text or upload a file to parse.' });
      return;
    }

    try {
      const parsed = await parseRawResumeWithAI({ text, fileBase64, mimeType, fileName });
      res.json({ parsed });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/agents/parse-jd', async (req, res) => {
    const { text, fileBase64, mimeType, fileName } = req.body as {
      text?: string;
      fileBase64?: string;
      mimeType?: string;
      fileName?: string;
    };
    if (!text?.trim() && !fileBase64) {
      res.status(400).json({ error: 'Provide job description text or upload a PDF/DOC/TXT file.' });
      return;
    }

    try {
      const parsed = await parseJobDescriptionWithAI({ text, fileBase64, mimeType, fileName });
      res.json({ parsed });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/agents/write-resume', async (req, res) => {
    const { resume, careerPrompt, targetRole, targetJobDescription } = req.body as {
      resume?: ResumeDocument;
      careerPrompt?: string;
      targetRole?: string;
      targetJobDescription?: string;
    };

    if (!resume) {
      res.status(400).json({ error: 'Resume workspace payload is required.' });
      return;
    }

    try {
      const draft = await runMultiAgentResumeWriter({
        resume,
        careerPrompt: careerPrompt ?? '',
        targetRole,
        targetJobDescription,
      });
      res.json({ draft });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/agents/job-advisor', async (req, res) => {
    const { resume, job } = req.body as {
      resume?: ResumeDocument;
      job?: JobListing;
    };

    if (!resume || !job) {
      res.status(400).json({ error: 'Both resume and job listing payloads are required.' });
      return;
    }

    try {
      const advice = await runJobProsConsAdvisorAgent(resume, job);
      res.json({ advice });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/jobs/search', async (req, res) => {
    const { query, location, workMode, experienceLevel, salaryMin, resume } = req.body as {
      query?: string;
      location?: string;
      workMode?: string;
      experienceLevel?: string;
      salaryMin?: number;
      resume?: ResumeDocument;
    };

    if (!query?.trim()) {
      res.status(400).json({ error: 'Search query is required for live job discovery.' });
      return;
    }

    try {
      const result = await searchLiveJobsWithAI({
        query: query.trim(),
        location,
        workMode,
        experienceLevel,
        salaryMin,
        resume,
      });
      res.json(result);
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/career/interview-prep', async (req, res) => {
    const { resume, job, standalone } = req.body as {
      resume?: ResumeDocument;
      job?: JobListing;
      standalone?: StandaloneCareerContext;
    };
    if (!resume) {
      res.status(400).json({ error: 'Resume payload is required.' });
      return;
    }
    try {
      const result = await runInterviewPrepAgent(resume, job, standalone);
      res.json({ result });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/career/linkedin', async (req, res) => {
    const { resume, standalone } = req.body as {
      resume?: ResumeDocument;
      standalone?: StandaloneCareerContext;
    };
    if (!resume) {
      res.status(400).json({ error: 'Resume payload is required.' });
      return;
    }
    try {
      const result = await runLinkedInOptimizerAgent(resume, standalone);
      res.json({ result });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/career/portfolio', async (req, res) => {
    const { resume, standalone } = req.body as {
      resume?: ResumeDocument;
      standalone?: StandaloneCareerContext;
    };
    if (!resume) {
      res.status(400).json({ error: 'Resume payload is required.' });
      return;
    }
    try {
      const result = await runPortfolioGeneratorAgent(resume, standalone);
      res.json({ result });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/career/skill-roadmap', async (req, res) => {
    const { resume, missingSkills, standalone } = req.body as {
      resume?: ResumeDocument;
      missingSkills?: string[];
      standalone?: StandaloneCareerContext;
    };
    if (!resume) {
      res.status(400).json({ error: 'Resume payload is required.' });
      return;
    }
    try {
      const result = await runSkillRoadmapAgent(resume, missingSkills ?? [], standalone);
      res.json({ result });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  app.post('/api/export/validate-docx', async (req, res) => {
    const { fileBase64, resume } = req.body as {
      fileBase64?: string;
      resume?: ResumeDocument;
    };
    if (!fileBase64 || !resume) {
      res.status(400).json({ error: 'Provide both generated DOCX base64 and resume payload.' });
      return;
    }
    try {
      const validation = await validateDocxBuffer(fileBase64, resume);
      res.json({ validation });
    } catch (err) {
      const formatted = formatApiError(err);
      res.status(formatted.status).json({ error: formatted.message });
    }
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const port = Number(process.env.PORT) || 3000;

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(port, '0.0.0.0', () => {
    console.log(`Meridian CV server listening on http://0.0.0.0:${port}`);
  });
}

const isEntryPoint =
  typeof process.argv[1] === 'string' &&
  import.meta.url === pathToFileURL(process.argv[1]).href;

if (isEntryPoint && process.env.MERIDIAN_TEST !== '1') {
  startServer();
}
