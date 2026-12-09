import { ResumeDocument } from '../types/resume';

export const SEED_RESUMES: ResumeDocument[] = [
  {
    id: 'res-elena-fullstack',
    profileTitle: 'Master Career Profile (Elena Vance)',
    isMaster: true,
    updatedAt: '2026-12-08T14:20:00.000Z',
    template: 'modern',
    accentColor: 'cobalt',
    contact: {
      fullName: 'Elena Vance',
      headline: 'Senior Full-Stack Software Engineer',
      email: 'elena.vance@example.com',
      phone: '+1 (415) 555-0148',
      location: 'San Francisco, CA',
      website: 'elenavance.dev',
      linkedin: 'linkedin.com/in/elenavance',
      github: 'github.com/evance-dev',
    },
    summary:
      'Full-stack software engineer with 7 years of experience building high-throughput web applications and distributed APIs using TypeScript, React, Node.js, and PostgreSQL. Proven track record modernizing legacy monoliths, reducing cloud latency, and mentoring cross-functional product teams.',
    experience: [
      {
        id: 'exp-1',
        company: 'Northstar Financial Systems',
        role: 'Senior Software Engineer',
        location: 'San Francisco, CA',
        startDate: 'Mar 2023',
        endDate: 'Present',
        current: true,
        bullets: [
          'Architected a real-time ledger reconciliation dashboard in React and TypeScript serving 120,000+ monthly active enterprise users.',
          'Migrated 14 core billing endpoints from Python monolith to Node.js microservices, cutting p95 API latency from 420ms to 115ms.',
          'Implemented Redis caching and PostgreSQL composite indexing, reducing database CPU utilization by 38% during peak settlement windows.',
          'Led code reviews and technical design RFCs for a squad of 6 engineers across frontend and backend platforms.',
        ],
      },
      {
        id: 'exp-2',
        company: 'Harbor Logistics Tech',
        role: 'Software Engineer II',
        location: 'Seattle, WA',
        startDate: 'Jun 2020',
        endDate: 'Feb 2023',
        current: false,
        bullets: [
          'Built fleet dispatch tracking interfaces with WebSockets and Mapbox, improving dispatcher triage speed by 27%.',
          'Automated CI/CD deployment pipelines with GitHub Actions and Docker, shrinking release cycles from weekly to 4 deployments per day.',
          'Helped maintain GraphQL federation gateway and worked with product managers on sprint planning.',
        ],
      },
    ],
    projects: [
      {
        id: 'proj-1',
        name: 'PulseTrace OpenTelemetry Viewer',
        role: 'Creator & Maintainer',
        link: 'github.com/evance-dev/pulsetrace',
        highlights: [
          'Open-source flamegraph inspector built with React 19 and Web Workers, processing 250k trace spans at 60fps.',
        ],
      },
    ],
    education: [
      {
        id: 'edu-1',
        institution: 'University of Washington',
        degree: 'B.S.',
        field: 'Computer Science',
        graduationDate: '2019',
        details: 'Magna Cum Laude · Distributed Systems Capstone',
      },
    ],
    skills: [
      {
        id: 'sk-1',
        category: 'Languages & Frameworks',
        items: ['TypeScript', 'JavaScript', 'React', 'Node.js', 'Next.js', 'SQL', 'Python'],
      },
      {
        id: 'sk-2',
        category: 'Infrastructure & Data',
        items: ['PostgreSQL', 'Redis', 'Docker', 'AWS', 'GitHub Actions', 'REST APIs'],
      },
    ],
    certifications: ['AWS Certified Solutions Architect – Associate'],
    targetJob: {
      title: 'Staff Product Engineer, Platform & AI Workflows',
      company: 'Linearity Cloud',
      description: `We are seeking a Staff Product Engineer to lead our core workflow platform and customer-facing workspace.

Responsibilities:
- Design and ship resilient, low-latency React and TypeScript applications backed by Node.js, PostgreSQL, and Redis.
- Own end-to-end architecture across GraphQL/REST APIs, Kubernetes-deployed microservices, and Terraform infrastructure on AWS.
- Instrument observability using OpenTelemetry and Datadog to uphold 99.99% SLA reliability.
- Partner with Design and Product to build accessible, keyboard-first enterprise interfaces and AI-assisted automation workflows.
- Mentor senior engineers through architecture RFCs, system design reviews, and rigorous automated testing (Playwright, Vitest).

Requirements:
- 6+ years of production full-stack experience with TypeScript, React, Node.js, and PostgreSQL.
- Deep expertise in performance optimization, distributed caching, CI/CD, and observability.
- Experience with Kubernetes, Terraform, GraphQL, Playwright, and LLM/AI API integration is strongly preferred.`,
    },
    coverLetter: {
      subjectLine: 'Application: Staff Product Engineer, Platform & AI Workflows — Elena Vance',
      salutation: 'Dear Linearity Cloud Engineering Hiring Team,',
      paragraphs: [
        'Over the past seven years building customer-facing financial and logistics platforms, I have specialized in bridging high-craft React and TypeScript interfaces with resilient Node.js and PostgreSQL backends. Linearity Cloud’s focus on low-latency, keyboard-first enterprise workflows aligns directly with the architecture work I lead today at Northstar Financial Systems.',
        'In my current role, I architected a real-time ledger reconciliation workspace serving over 120,000 monthly active users while migrating 14 legacy billing endpoints to Node.js microservices—cutting p95 latency from 420ms to 115ms and reducing PostgreSQL CPU utilization by 38% via composite indexing and Redis caching. Previously at Harbor Logistics, I shipped WebSocket dispatch tooling and automated CI/CD pipelines that moved our team to four production releases daily.',
        'I would welcome the chance to bring this end-to-end ownership, RFC leadership, and performance discipline to Linearity Cloud as a Staff Product Engineer. Thank you for your time and consideration.',
      ],
      closing: 'Sincerely,\nElena Vance',
      recruiterOutreachNote:
        'Hi! I just applied for the Staff Product Engineer role at Linearity Cloud. Having scaled TypeScript/React + Node/PostgreSQL platforms to 120k+ MAU and cut p95 API latency by 72%, I’d love to connect about the workflow platform team.',
      tone: 'executive',
    },
  },
  {
    id: 'res-marcus-pm',
    profileTitle: 'Senior Product Manager, AI',
    updatedAt: '2026-12-07T09:15:00.000Z',
    template: 'executive',
    accentColor: 'slate',
    contact: {
      fullName: 'Marcus Chen',
      headline: 'Senior Product Manager · Developer & AI Platforms',
      email: 'marcus.chen@example.com',
      phone: '+1 (212) 555-0192',
      location: 'New York, NY',
      website: 'marcuschen.io',
      linkedin: 'linkedin.com/in/marcuschenpm',
      github: '',
    },
    summary:
      'Product leader with 6+ years scaling B2B SaaS workflows, API platforms, and applied machine learning products from 0-to-1 through enterprise adoption. Skilled in product strategy, SQL analytics, pricing experiments, and cross-functional GTM execution.',
    experience: [
      {
        id: 'm-exp-1',
        company: 'Vantage Dataworks',
        role: 'Senior Product Manager',
        location: 'New York, NY',
        startDate: 'Jan 2023',
        endDate: 'Present',
        current: true,
        bullets: [
          'Launched AI-assisted SQL query copilot across 450 enterprise accounts, increasing weekly active analyst retention by 31% within two quarters.',
          'Defined enterprise RBAC, audit logging, and SSO roadmap that unlocked $4.2M in net-new ARR across regulated financial customers.',
          'Partnered with engineering and design to run 18 A/B onboarding experiments, lifting self-serve trial-to-paid conversion from 8.4% to 13.1%.',
        ],
      },
      {
        id: 'm-exp-2',
        company: 'Relay Commerce',
        role: 'Product Manager',
        location: 'New York, NY',
        startDate: 'Aug 2020',
        endDate: 'Dec 2022',
        current: false,
        bullets: [
          'Owned merchant checkout API and webhook developer portal handling $600M in annualized GMV.',
          'Reduced merchant integration time from 14 days to 3 days by shipping interactive API sandboxes and SDK templates.',
        ],
      },
    ],
    projects: [],
    education: [
      {
        id: 'm-edu-1',
        institution: 'Cornell University',
        degree: 'B.S.',
        field: 'Information Science',
        graduationDate: '2018',
        details: 'Minor in Economics',
      },
    ],
    skills: [
      {
        id: 'm-sk-1',
        category: 'Product & Strategy',
        items: ['Product Strategy', 'Roadmap Prioritization', 'B2B SaaS', 'PLG & Pricing', 'Enterprise Security'],
      },
      {
        id: 'm-sk-2',
        category: 'Technical & Analytics',
        items: ['SQL', 'A/B Testing', 'LLM Evaluation', 'REST APIs', 'Amplitude', 'Figma'],
      },
    ],
    certifications: [],
    targetJob: {
      title: 'Principal Product Manager, AI Automation',
      company: 'Apex Enterprise',
      description: `Apex Enterprise is hiring a Principal Product Manager to lead our AI Automation & Agent Orchestration suite.
Responsibilities:
- Own product vision, multi-quarter roadmap, and ARR growth for enterprise AI workflow automation.
- Define LLM evaluation benchmarks, human-in-the-loop guardrails, and SOC2/RBAC governance features.
- Drive product-led growth (PLG), self-serve activation, and enterprise GTM alignment with Sales and Customer Success.
- Analyze funnel telemetry using SQL, Amplitude, and cohort experimentation to prioritize high-ROI bets.`,
    },
  },
  {
    id: 'res-alex-harvard-example',
    profileTitle: 'Harvard SWE Benchmark (Alex Rivera)',
    updatedAt: '2026-12-09T09:00:00.000Z',
    template: 'harvard',
    accentColor: 'slate',
    language: 'en',
    sectionOrder: 'skills-first',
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
        location: 'New York, NY (Remote)',
        startDate: 'Jun 2023',
        endDate: 'Present',
        current: true,
        bullets: [
          'Architected and developed a real-time patient data pipeline processing 2M+ daily events from IoT medical devices, enabling clinicians to monitor patient vitals with sub-second latency using Kafka, Node.js, and PostgreSQL',
          'Designed and implemented a HIPAA-compliant microservices architecture handling sensitive patient health records (PHI), integrating electronic health record (EHR) systems via HL7 FHIR APIs with end-to-end encryption',
          'Reduced API response times by 40% by implementing Redis caching layers and optimizing PostgreSQL query execution plans across 15+ high-traffic endpoints serving 200K+ monthly active users',
          'Led the migration from a monolithic Django application to event-driven microservices on AWS ECS, reducing deployment times from 45 minutes to 8 minutes and enabling independent team deployments',
          'Mentored 3 junior engineers through code reviews, pair programming, and architecture design sessions, establishing team coding standards and documentation practices',
        ],
        technologies: [
          'Node.js',
          'NestJS',
          'React',
          'PostgreSQL',
          'Redis',
          'Kafka',
          'AWS',
          'Docker',
          'Terraform',
          'Datadog',
          'GitHub Actions',
        ],
      },
      {
        id: 'alex-exp-2',
        company: 'Atlas Financial Services',
        role: 'Full-Stack Developer',
        location: 'San Francisco, CA (Remote)',
        startDate: 'Mar 2021',
        endDate: 'May 2023',
        current: false,
        bullets: [
          'Developed a credit risk assessment platform processing 500K+ loan applications annually, implementing scoring algorithms that reduced default rates by 12% through integration with third-party credit bureaus and internal financial models',
          'Built a real-time transaction monitoring system using Kafka Streams and Elasticsearch, flagging suspicious activity across 3M+ daily transactions for the fraud detection team, reducing false positives by 25%',
          'Implemented a payment gateway integration layer connecting Stripe, Plaid, and internal banking APIs, processing $50M+ in monthly transactions with 99.97% uptime and PCI-DSS compliance',
          'Designed and developed an internal admin dashboard using React and GraphQL, enabling operations teams to manage customer accounts, review KYC documents, and process refunds 60% faster than the previous workflow',
        ],
        technologies: [
          'React',
          'TypeScript',
          'Node.js',
          'Express.js',
          'PostgreSQL',
          'MongoDB',
          'Kafka',
          'Elasticsearch',
          'AWS',
          'Stripe',
          'Docker',
        ],
      },
      {
        id: 'alex-exp-3',
        company: 'Nexus Logistics Corp',
        role: 'Software Developer',
        location: 'Austin, TX',
        startDate: 'Jan 2019',
        endDate: 'Feb 2021',
        current: false,
        bullets: [
          'Developed a fleet management system tracking 2,000+ vehicles across 15 distribution centers, implementing real-time GPS tracking, route optimization, and driver hour logging to ensure DOT compliance',
          'Built inventory management modules handling warehouse operations for textile and food distribution, processing 10K+ daily SKU movements across reception, storage, picking, and dispatch stages',
          'Integrated SAP ERP modules for purchase order management and financial reporting, reducing manual data entry by 70% and improving month-end closing times from 5 days to 2 days',
        ],
        technologies: ['Angular', 'Python', 'Django', 'PostgreSQL', 'SAP', 'Redis', 'Docker', 'Git'],
      },
    ],
    projects: [
      {
        id: 'alex-proj-1',
        name: 'API Rate Limiter Library',
        role: 'Open Source Maintainer',
        link: 'github.com/alexmorgandev',
        highlights: [
          'Built and maintained an open-source Node.js rate limiting library with sliding window and token bucket algorithms, used by 500+ projects on npm with 2K+ weekly downloads',
        ],
      },
      {
        id: 'alex-proj-2',
        name: 'Real-Time Chat Platform',
        role: 'Creator',
        link: '',
        highlights: [
          'Developed a scalable real-time messaging platform using WebSocket, React, and Redis Pub/Sub, supporting 10K concurrent connections with message persistence in MongoDB',
        ],
      },
    ],
    education: [
      {
        id: 'alex-edu-1',
        institution: 'University of Texas at Austin',
        degree: 'B.S.',
        field: 'Computer Science',
        graduationDate: 'May 2017',
        details: '',
      },
    ],
    skills: [
      {
        id: 'alex-sk-1',
        category: 'Languages',
        items: ['JavaScript (ES6+)', 'TypeScript', 'Python', 'Go', 'SQL'],
      },
      {
        id: 'alex-sk-2',
        category: 'Backend & Frontend',
        items: ['Node.js', 'NestJS', 'Express.js', 'FastAPI', 'Django', 'React', 'Next.js'],
      },
      {
        id: 'alex-sk-3',
        category: 'Data, Cloud & Architecture',
        items: ['PostgreSQL', 'MongoDB', 'Redis', 'Elasticsearch', 'AWS', 'Docker', 'Kubernetes', 'Terraform', 'Kafka', 'Microservices', 'DDD', 'CQRS', 'SOLID'],
      },
    ],
    certifications: [],
    targetJob: {
      title: 'Staff Backend & Platform Engineer',
      company: 'StripeHealth',
      description: `Seeking a Staff Engineer to lead distributed payment and HIPAA-compliant health data pipelines.
Requirements:
- Strong expertise in TypeScript, Node.js, PostgreSQL, Redis, Kafka, and Microservices architecture (DDD, CQRS, Hexagonal Architecture).
- Experience with AWS, Docker, Kubernetes, Terraform, CI/CD, and Datadog observability.
- Proven track record with PCI-DSS or HIPAA compliance, high-throughput event pipelines, and mentoring engineers.`,
    },
  },
];

export function createBlankResume(title = 'Untitled Resume'): ResumeDocument {
  const id = `res-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  return {
    id,
    profileTitle: title,
    updatedAt: new Date().toISOString(),
    template: 'modern',
    accentColor: 'cobalt',
    language: 'en',
    sectionOrder: 'skills-first',
    contact: {
      fullName: '',
      headline: '',
      email: '',
      phone: '',
      location: '',
      website: '',
      linkedin: '',
      github: '',
    },
    summary: '',
    experience: [
      {
        id: `exp-${Date.now()}`,
        company: '',
        role: '',
        location: '',
        startDate: '',
        endDate: '',
        current: false,
        bullets: [''],
      },
    ],
    projects: [],
    education: [],
    skills: [
      {
        id: `sk-${Date.now()}`,
        category: 'Core Skills',
        items: [],
      },
    ],
    certifications: [],
    targetJob: {
      title: '',
      company: '',
      description: '',
    },
  };
}
