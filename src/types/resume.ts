export type ResumeTemplate = 'executive' | 'modern' | 'compact' | 'harvard';
export type AccentTheme = 'cobalt' | 'slate' | 'emerald';
export type ResumeLanguage = 'en' | 'es';
export type SectionOrder = 'skills-first' | 'experience-first' | 'education-first';

export interface ContactInfo {
  fullName: string;
  headline: string;
  email: string;
  phone: string;
  location: string;
  website: string;
  linkedin: string;
  github: string;
}

export interface ExperienceItem {
  id: string;
  company: string;
  role: string;
  location: string;
  startDate: string;
  endDate: string;
  current: boolean;
  bullets: string[];
  technologies?: string[];
}

export interface ProjectItem {
  id: string;
  name: string;
  role: string;
  link: string;
  highlights: string[];
}

export interface EducationItem {
  id: string;
  institution: string;
  degree: string;
  field: string;
  graduationDate: string;
  details: string;
}

export interface SkillGroup {
  id: string;
  category: string;
  items: string[];
}

export interface TargetJob {
  title: string;
  company: string;
  description: string;
  userGoals?: string;
}

export interface JDStrategyResult {
  roleTitle: string;
  seniorityLevel: string;
  coreSkills: string[];
  preferredSkills: string[];
  domainCompetencies: string[];
  keyActionVerbs: string[];
  mustHaveRequirements: string[];
}

export interface AuditGap {
  issue: string;
  severity: 'critical' | 'recommended' | 'optional';
  fixHint: string;
}

export interface AIAtsAuditResult {
  semanticScore: number;
  verdict: string;
  recruiterFirstImpression: string;
  strengths: string[];
  gaps: AuditGap[];
}

export interface RewriteProposal {
  id: string;
  targetType: 'summary' | 'bullet';
  experienceId?: string;
  bulletIndex?: number;
  contextLabel: string;
  originalText: string;
  proposedText: string;
  rationale: string;
  keywordsAdded: string[];
  status: 'pending' | 'accepted' | 'dismissed';
}

export interface CoverLetterData {
  subjectLine: string;
  salutation: string;
  paragraphs: string[];
  closing: string;
  recruiterOutreachNote: string;
  tone: 'executive' | 'concise' | 'technical';
}

export interface MultiAgentReport {
  runAt: string;
  jdStrategy?: JDStrategyResult;
  atsAudit?: AIAtsAuditResult;
  rewriteProposals: RewriteProposal[];
}

export interface ResumeDocument {
  id: string;
  profileTitle: string;
  updatedAt: string;
  template: ResumeTemplate;
  accentColor: AccentTheme;
  language?: ResumeLanguage;
  sectionOrder?: SectionOrder;
  contact: ContactInfo;
  summary: string;
  experience: ExperienceItem[];
  projects: ProjectItem[];
  education: EducationItem[];
  skills: SkillGroup[];
  certifications: string[];
  targetJob: TargetJob;
  agentReport?: MultiAgentReport;
  coverLetter?: CoverLetterData;
}

export interface KeywordMatchItem {
  term: string;
  tier: 'core' | 'preferred';
  matched: boolean;
  matchCount: number;
  locations: string[];
}

export interface HygieneCheckItem {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  detail: string;
}

export interface DeterministicATSReport {
  overallScore: number;
  breakdown: {
    keywordScore: number;
    impactScore: number;
    completenessScore: number;
    formattingScore: number;
  };
  keywords: KeywordMatchItem[];
  hygieneChecks: HygieneCheckItem[];
  stats: {
    wordCount: number;
    bulletCount: number;
    quantifiedBulletCount: number;
    quantificationRate: number;
    matchedKeywordCount: number;
    totalKeywordCount: number;
  };
}

export interface JobListing {
  id: string;
  title: string;
  company: string;
  location: string;
  workMode: 'Remote' | 'Hybrid' | 'On-site';
  salaryRange: string;
  postedAt: string;
  description: string;
  requiredSkills: string[];
  preferredSkills: string[];
  isCustom?: boolean;
}

export interface JobMatchEvaluation {
  jobId: string;
  matchPercent: number;
  keywordMatchPercent: number;
  bucket: 'perfect' | 'strong' | 'needs-work';
  matchedSkills: string[];
  missingCoreSkills: string[];
  missingPreferredSkills: string[];
  deterministicPros: string[];
  deterministicCons: string[];
}

export interface AIJobProConItem {
  title: string;
  detail: string;
  severity?: 'critical' | 'moderate' | 'minor';
}

export interface AIRequiredChange {
  id: string;
  area: 'summary' | 'headline' | 'skills' | 'experience';
  title: string;
  reason: string;
  suggestedValue: string;
  keywordsToAdd: string[];
  experienceId?: string;
  bulletIndex?: number;
  applied?: boolean;
}

export interface AIJobAdvisorResult {
  jobId: string;
  fitVerdict: string;
  currentEstimatedMatch: number;
  projectedMatchAfterChanges: number;
  pros: AIJobProConItem[];
  cons: AIJobProConItem[];
  requiredChanges: AIRequiredChange[];
}

export interface AIResumeWriterResult {
  strategyNotes: string;
  headline: string;
  summary: string;
  experience: ExperienceItem[];
  projects: ProjectItem[];
  skills: SkillGroup[];
  pros: string[];
  cons: string[];
  recommendedEdits: string[];
}
