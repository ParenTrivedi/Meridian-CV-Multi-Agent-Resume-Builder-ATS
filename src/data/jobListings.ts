import type { JobListing } from '../types/resume';

export const SEED_JOB_LISTINGS: JobListing[] = [
  {
    id: 'job-northstar-fullstack-100',
    title: 'Senior Full-Stack Engineer, Core Ledger & Web Apps',
    company: 'Veridian Ledger',
    location: 'San Francisco, CA',
    workMode: 'Hybrid',
    salaryRange: '$185k – $225k',
    postedAt: '2d ago',
    requiredSkills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Redis', 'Docker', 'AWS', 'REST APIs'],
    preferredSkills: ['Next.js', 'Python', 'GitHub Actions', 'WebSockets'],
    description: `Lead customer-facing financial dashboard engineering and distributed settlement APIs.

Requirements:
- 5+ years production experience with TypeScript, React, Node.js, and PostgreSQL.
- Proven optimization of Redis caching, Docker workflows, AWS infrastructure, and REST APIs.
- Experience with Next.js, Python, GitHub Actions, and WebSockets is preferred.`,
  },
  {
    id: 'job-meridian-backend-100',
    title: 'Senior Backend & Microservices Engineer (HealthTech)',
    company: 'CuraStream Health',
    location: 'New York, NY',
    workMode: 'Remote',
    salaryRange: '$190k – $230k',
    postedAt: '1d ago',
    requiredSkills: ['TypeScript', 'Node.js', 'NestJS', 'PostgreSQL', 'Redis', 'Kafka', 'AWS', 'Microservices', 'HIPAA'],
    preferredSkills: ['React', 'Docker', 'Terraform', 'Datadog', 'PCI-DSS'],
    description: `Architect HIPAA-compliant patient telemetry pipelines and event-driven healthcare APIs.

Requirements:
- Strong Node.js, TypeScript, NestJS, PostgreSQL, Redis, and Kafka expertise.
- Production experience running Microservices on AWS with HIPAA data compliance.
- Familiarity with React, Docker, Terraform, Datadog, and PCI-DSS is a strong plus.`,
  },
  {
    id: 'job-linearity-staff-platform',
    title: 'Staff Product Engineer, Platform & AI Workflows',
    company: 'Linearity Cloud',
    location: 'San Francisco, CA',
    workMode: 'Remote',
    salaryRange: '$210k – $255k',
    postedAt: '3d ago',
    requiredSkills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Redis', 'GraphQL', 'Kubernetes', 'Terraform', 'AWS'],
    preferredSkills: ['OpenTelemetry', 'Datadog', 'Playwright', 'CI/CD', 'LLM'],
    description: `Own end-to-end architecture across low-latency React/TypeScript workspaces, GraphQL APIs, Kubernetes microservices, and Terraform infrastructure on AWS.

Requirements:
- 6+ years full-stack experience in TypeScript, React, Node.js, PostgreSQL, and Redis.
- Production experience with GraphQL, Kubernetes, Terraform, and AWS.
- Observability (OpenTelemetry, Datadog), Playwright, CI/CD, and LLM integration preferred.`,
  },
  {
    id: 'job-stripehealth-staff-backend',
    title: 'Staff Backend & Platform Engineer',
    company: 'StripeHealth',
    location: 'San Francisco, CA',
    workMode: 'Remote',
    salaryRange: '$205k – $250k',
    postedAt: '4d ago',
    requiredSkills: ['TypeScript', 'Node.js', 'PostgreSQL', 'Redis', 'Docker', 'Kubernetes', 'Terraform', 'AWS', 'CI/CD', 'Microservices', 'Kafka', 'HIPAA'],
    preferredSkills: ['Datadog', 'Observability', 'Hexagonal Architecture', 'DDD', 'CQRS', 'PCI-DSS'],
    description: `Build event-driven payment and clinical data platforms handling millions of daily HIPAA and PCI-DSS compliant events.

Requirements:
- Deep experience in TypeScript, Node.js, PostgreSQL, Redis, Kafka, Microservices, Docker, Kubernetes, Terraform, AWS, and CI/CD.
- Experience with HIPAA, PCI-DSS, Datadog, Observability, Hexagonal Architecture, DDD, and CQRS.`,
  },
  {
    id: 'job-apex-ai-pm-100',
    title: 'Senior Product Manager, Applied AI & Enterprise Platforms',
    company: 'Apex Enterprise',
    location: 'New York, NY',
    workMode: 'Hybrid',
    salaryRange: '$180k – $220k',
    postedAt: '1d ago',
    requiredSkills: ['Product Strategy', 'SQL', 'AI', 'LLM', 'RBAC', 'SSO', 'A/B Testing', 'Roadmap'],
    preferredSkills: ['PLG', 'ARR', 'Amplitude', 'Figma', 'SOC2'],
    description: `Lead product strategy and GTM execution for our enterprise AI assistant and analytics suite.

Requirements:
- Proven track record shipping AI and LLM B2B workflows with enterprise RBAC and SSO.
- Fluent in SQL analytics, Product Strategy, Roadmap execution, and A/B Testing.
- Experience driving PLG, ARR growth, Amplitude instrumentation, Figma workflows, and SOC2 readiness.`,
  },
  {
    id: 'job-atlas-fintech-payments',
    title: 'Senior Full-Stack Fintech Engineer (Payments & Risk)',
    company: 'Atlas Financial Services',
    location: 'San Francisco, CA',
    workMode: 'Remote',
    salaryRange: '$175k – $215k',
    postedAt: '5d ago',
    requiredSkills: ['TypeScript', 'React', 'Node.js', 'PostgreSQL', 'Kafka', 'Elasticsearch', 'Stripe', 'PCI-DSS', 'Docker'],
    preferredSkills: ['GraphQL', 'MongoDB', 'AWS', 'Express.js'],
    description: `Scale real-time fraud detection streams, payment gateway integrations, and internal risk dashboards.

Requirements:
- Experience with TypeScript, React, Node.js, PostgreSQL, Kafka, Elasticsearch, Stripe, PCI-DSS, and Docker.
- Preferred: GraphQL, MongoDB, AWS, Express.js.`,
  },
  {
    id: 'job-cloudscale-sre-go',
    title: 'Principal Infrastructure & Rust/Go Distributed Systems Engineer',
    company: 'CloudScale Core',
    location: 'Seattle, WA',
    workMode: 'On-site',
    salaryRange: '$220k – $270k',
    postedAt: '6d ago',
    requiredSkills: ['Rust', 'Go', 'Kubernetes', 'Terraform', 'gRPC', 'OpenTelemetry', 'CI/CD', 'Distributed Systems'],
    preferredSkills: ['GCP', 'Datadog', 'Spring Boot', 'RabbitMQ'],
    description: `Design low-level storage engines, multi-region service meshes, and kernel telemetry collectors in Rust and Go.

Requirements:
- Production expertise in Rust, Go, Kubernetes, Terraform, gRPC, OpenTelemetry, CI/CD, and Distributed Systems.`,
  },
];
