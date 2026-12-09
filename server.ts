import 'dotenv/config';
import express from 'express';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  parseJobDescriptionWithAI,
  parseRawResumeWithAI,
  refineSingleBulletWithAI,
  runATSAuditorAgent,
  runImpactRefinerAgent,
  runJDStrategistAgent,
  runJobProsConsAdvisorAgent,
  runMultiAgentResumeWriter,
  runPitchArchitectAgent,
} from './server/agents.ts';
import type { JobListing, ResumeDocument } from './src/types/resume.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
app.use(express.json({ limit: '10mb' }));

function formatApiError(err: unknown): { status: number; message: string } {
  const message = err instanceof Error ? err.message : 'Unexpected server error';
  if (message.includes('GEMINI_API_KEY')) {
    return { status: 503, message: 'AI service key is missing. Add GEMINI_API_KEY in Settings > Secrets.' };
  }
  if (message.includes('PERMISSION_DENIED') || message.includes('API_KEY_INVALID')) {
    return { status: 403, message: 'Gemini API key was rejected. Please verify your key in Settings > Secrets.' };
  }
  if (message.includes('RESOURCE_EXHAUSTED') || message.includes('429')) {
    return { status: 429, message: 'AI rate limit reached. Please wait a moment and try again.' };
  }
  return { status: 500, message };
}

app.get('/api/health', (_req, res) => {
  res.json({ ok: true, aiConfigured: Boolean(process.env.GEMINI_API_KEY) });
});

app.post('/api/agents/pipeline', async (req, res) => {
  const { resume, tone } = req.body as {
    resume?: ResumeDocument;
    tone?: 'executive' | 'concise' | 'technical';
  };

  if (!resume || !resume.targetJob?.description?.trim()) {
    res.status(400).json({ error: 'Please provide both resume content and a target job description.' });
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
    // Agent 1: JD Deconstructor & Keyword Strategist
    sendEvent('agent_start', { agent: 'jd_strategist', label: 'Deconstructing Target Job Description' });
    const t1 = Date.now();
    const jdStrategy = await runJDStrategistAgent(resume);
    sendEvent('agent_complete', {
      agent: 'jd_strategist',
      durationMs: Date.now() - t1,
      payload: jdStrategy,
    });

    // Agent 2: ATS Audit & Recruiter Evaluation
    sendEvent('agent_start', { agent: 'ats_auditor', label: 'Auditing Resume Against JD Criteria' });
    const t2 = Date.now();
    const atsAudit = await runATSAuditorAgent(resume, jdStrategy);
    sendEvent('agent_complete', {
      agent: 'ats_auditor',
      durationMs: Date.now() - t2,
      payload: atsAudit,
    });

    // Agent 3 & Agent 4 can run in parallel once JD Strategy & Audit are ready
    sendEvent('agent_start', { agent: 'impact_writer', label: 'Drafting XYZ Bullet & Summary Rewrites' });
    sendEvent('agent_start', { agent: 'pitch_architect', label: 'Synthesizing Tailored Cover Letter' });

    const t3 = Date.now();
    const t4 = Date.now();

    const [rewriteProposals, coverLetter] = await Promise.all([
      runImpactRefinerAgent(resume, jdStrategy, atsAudit).then((proposals) => {
        sendEvent('agent_complete', {
          agent: 'impact_writer',
          durationMs: Date.now() - t3,
          payload: proposals,
        });
        return proposals;
      }),
      runPitchArchitectAgent(resume, tone ?? 'executive', jdStrategy).then((cl) => {
        sendEvent('agent_complete', {
          agent: 'pitch_architect',
          durationMs: Date.now() - t4,
          payload: cl,
        });
        return cl;
      }),
    ]);

    sendEvent('pipeline_complete', {
      runAt: new Date().toISOString(),
      jdStrategy,
      atsAudit,
      rewriteProposals,
      coverLetter,
    });
    res.end();
  } catch (err) {
    const formatted = formatApiError(err);
    sendEvent('pipeline_error', { status: formatted.status, error: formatted.message });
    res.end();
  }
});

app.post('/api/agents/run-single', async (req, res) => {
  const { agent, resume, tone } = req.body as {
    agent?: 'jd_strategist' | 'ats_auditor' | 'impact_writer' | 'pitch_architect';
    resume?: ResumeDocument;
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

    if (agent === 'impact_writer') {
      const payload = await runImpactRefinerAgent(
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

    res.status(400).json({ error: `Unknown agent: ${agent}` });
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
    language?: 'en' | 'es';
  };
  if (!bullet?.trim()) {
    res.status(400).json({ error: 'Bullet text is required.' });
    return;
  }

  try {
    const result = await refineSingleBulletWithAI(
      bullet,
      roleContext ?? '',
      targetJobDescription ?? '',
      language === 'es' ? 'es' : 'en',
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

async function startServer() {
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

startServer();
