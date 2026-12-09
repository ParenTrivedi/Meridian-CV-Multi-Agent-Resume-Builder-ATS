import test from 'node:test';
import assert from 'node:assert/strict';
import type { Server } from 'node:http';
import { SEED_RESUMES } from '../src/data/seedResumes.ts';
import { generateResumeDocxBase64 } from '../src/utils/docxExport.ts';

process.env.MERIDIAN_TEST = '1';

const { createApp } = await import('../server.ts');

let server: Server;
let baseUrl = '';

test.before(async () => {
  const app = createApp();
  await new Promise<void>((resolve) => {
    server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (addr && typeof addr === 'object') {
        baseUrl = `http://127.0.0.1:${addr.port}`;
      }
      resolve();
    });
  });
});

test.after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((err) => (err ? reject(err) : resolve()));
  });
});

test('GET /api/health returns service status cleanly', async () => {
  const res = await fetch(`${baseUrl}/api/health`);
  assert.equal(res.status, 200);
  const body = (await res.json()) as { ok: boolean; aiConfigured: boolean };
  assert.equal(body.ok, true);
  assert.equal(typeof body.aiConfigured, 'boolean');
});

test('POST /api/agents/pipeline validates missing target job description with 400', async () => {
  const resume = structuredClone(SEED_RESUMES[0]);
  resume.targetJob.description = '   ';

  const res = await fetch(`${baseUrl}/api/agents/pipeline`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ resume }),
  });

  assert.equal(res.status, 400);
  const body = (await res.json()) as { error: string };
  assert.ok(body.error.includes('target job description'));
});

test('POST /api/jobs/search enforces query parameter and reports missing GEMINI_API_KEY without masking', async () => {
  const badRes = await fetch(`${baseUrl}/api/jobs/search`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ query: '' }),
  });
  assert.equal(badRes.status, 400);

  if (!process.env.GEMINI_API_KEY) {
    const missingKeyRes = await fetch(`${baseUrl}/api/jobs/search`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ query: 'Senior TypeScript Engineer', resume: SEED_RESUMES[0] }),
    });
    assert.equal(missingKeyRes.status, 503);
    const body = (await missingKeyRes.json()) as { error: string };
    assert.ok(body.error.includes('GEMINI_API_KEY'));
  }
});

test('DOCX generation and /api/export/validate-docx perform full mammoth reading-order round-trip check', async () => {
  const resume = structuredClone(SEED_RESUMES[0]);
  const fileBase64 = await generateResumeDocxBase64(resume);
  assert.ok(fileBase64.length > 1000, 'Expected non-empty base64 DOCX output');

  const res = await fetch(`${baseUrl}/api/export/validate-docx`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileBase64, resume }),
  });
  assert.equal(res.status, 200);

  const { validation } = (await res.json()) as {
    validation: {
      valid: boolean;
      extractedWordCount: number;
      checks: Array<{ label: string; passed: boolean; detail: string }>;
      extractedPreview: string;
    };
  };

  assert.equal(validation.valid, true, `DOCX checks failed: ${JSON.stringify(validation.checks)}`);
  assert.ok(validation.extractedWordCount >= 40);
  assert.ok(
    validation.extractedPreview.toLowerCase().includes(resume.contact.fullName.toLowerCase()),
    'Expected candidate full name in extracted DOCX preview',
  );
  assert.ok(validation.checks.every((c) => c.passed));
});

test('POST /api/export/validate-docx handles Academic CV template cleanly', async () => {
  const academic = structuredClone(SEED_RESUMES[0]);
  academic.template = 'academic';
  academic.summary = 'Distributed systems researcher.';
  academic.experience = [academic.experience[0]];
  academic.experience[0].bullets = [academic.experience[0].bullets[0]];
  academic.projects = [];
  academic.academicExtras = {
    researchInterests: 'Distributed Consensus and Fault-Tolerant Streaming',
    publications: ['Vance, E. (2025). Scalable Kafka Partitioning. VLDB.'],
    teachingExperience: ['Graduate TA, Distributed Systems (CS-6400)'],
    grantsAwards: ['NSF Graduate Research Fellowship'],
  };

  const fileBase64 = await generateResumeDocxBase64(academic);
  const res = await fetch(`${baseUrl}/api/export/validate-docx`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileBase64, resume: academic }),
  });
  assert.equal(res.status, 200);
  const { validation } = (await res.json()) as {
    validation: { valid: boolean; extractedPreview: string };
  };
  assert.equal(validation.valid, true);
  assert.ok(validation.extractedPreview.includes('Distributed Consensus'));
});

test('POST /api/agents/decode-jd validates standalone JD input without requiring a resume', async () => {
  const missingRes = await fetch(`${baseUrl}/api/agents/decode-jd`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ title: 'Staff Engineer', description: '   ' }),
  });
  assert.equal(missingRes.status, 400);

  if (!process.env.GEMINI_API_KEY) {
    const keyRes = await fetch(`${baseUrl}/api/agents/decode-jd`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        title: 'Backend Engineer',
        company: 'Acme',
        description: 'Build distributed Node.js and PostgreSQL services on AWS.',
      }),
    });
    assert.equal(keyRes.status, 503);
  }
});
