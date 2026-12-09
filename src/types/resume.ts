export type ResumeTemplate = 'executive' | 'modern' | 'compact' | 'harvard' | 'academic';
export type AccentTheme = 'cobalt' | 'slate' | 'emerald';
export type ResumeLanguage = 'en' | 'es' | 'fr' | 'de' | 'pt';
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

export interface AcademicExtras {
  researchInterests: string;
  publications: string[];
  teachingExperience: string[];
  grantsAwards: string[];
}

export interface SourceFileMeta {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  uploadedAt: string;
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
  provenanceSource?: string;
  provenanceVerified?: boolean;
  editedManually?: boolean;
}

export interface RecruiterSimulationResult {
  persona: string;
  scanDurationSeconds: number;
  verdict: 'Strong Yes' | 'Phone Screen' | 'Borderline' | 'Pass';
  callbackLikelihood: number;
  firstImpression: string;
  attentionHotspots: string[];
  redFlags: string[];
  interviewQuestions: string[];
}

export interface TechnicalReviewResult {
  depthScore: number;
  stackCoherence: string;
  architectureSignals: string[];
  buzzwordWarnings: string[];
  differentiationTips: string[];
}

export interface CareerAdvisorResult {
  seniorityCalibration: string;
  trajectoryNarrative: string;
  positioningStrengths: string[];
  strategicRecommendations: string[];
}

export interface QualityAuditResult {
  exportReady: boolean;
  consistencyScore: number;
  contradictions: string[];
  unverifiedClaims: string[];
  formattingWarnings: string[];
  summary: string;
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
  recruiterSimulation?: RecruiterSimulationResult;
  technicalReview?: TechnicalReviewResult;
  careerAdvisor?: CareerAdvisorResult;
  qualityAudit?: QualityAuditResult;
  rewriteProposals: RewriteProposal[];
}

export interface ResumeDocument {
  id: string;
  profileTitle: string;
  updatedAt: string;
  createdAt?: string;
  isMaster?: boolean;
  derivedFromMasterId?: string;
  syncedAt?: string;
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
  academicExtras?: AcademicExtras;
  sourceFileMeta?: SourceFileMeta;
  targetJob: TargetJob;
  agentReport?: MultiAgentReport;
  coverLetter?: CoverLetterData;
}

export interface ResumeVersionSnapshot {
  id: string;
  resumeId: string;
  label: string;
  trigger: 'manual' | 'ai-rewrite' | 'master-sync' | 'pre-restore' | 'import';
  atsScore: number;
  snapshot: ResumeDocument;
  createdAt: string;
}

export interface VersionDiffEntry {
  section: string;
  fieldLabel: string;
  changeType: 'added' | 'removed' | 'modified';
  before?: string;
  after?: string;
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
  experienceLevel?: 'Mid' | 'Senior' | 'Staff+';
  postedAt: string;
  sourceUrl?: string;
  isLiveSearch?: boolean;
  description: string;
  requiredSkills: string[];
  preferredSkills: string[];
  isCustom?: boolean;
}

export interface JobCategoryScore {
  category: 'skills' | 'experience' | 'responsibilities' | 'education' | 'certifications' | 'tools';
  label: string;
  weight: number;
  score: number;
  weightedContribution: number;
  evidence: string[];
}

export interface JobRequirementEvidence {
  requirement: string;
  category: 'skills' | 'tools' | 'experience' | 'responsibilities' | 'education' | 'certifications';
  matched: boolean;
  snippet?: string;
  location?: string;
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
  categoryBreakdown: JobCategoryScore[];
  evidenceSnippets: JobRequirementEvidence[];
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

export type ApplicationStatus =
  | 'Saved'
  | 'Applied'
  | 'Shortlisted'
  | 'Interview'
  | 'Offered'
  | 'Rejected';

export interface JobApplication {
  id: string;
  jobId?: string;
  jobTitle: string;
  company: string;
  location?: string;
  salaryRange?: string;
  status: ApplicationStatus;
  matchScore: number;
  appliedDate?: string;
  followUpDate?: string;
  reminderNote?: string;
  reminderCompleted?: boolean;
  recruiterName?: string;
  recruiterEmail?: string;
  recruiterLinkedin?: string;
  attachedResumeId?: string;
  attachedResumeTitle?: string;
  attachedVersionId?: string;
  attachedVersionLabel?: string;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface InterviewQuestionItem {
  id: string;
  category: 'behavioral' | 'technical' | 'system-design' | 'gap-defense';
  question: string;
  whyAsked: string;
  starOutline: string;
  userNotes?: string;
  confidence?: 'needs-work' | 'ready';
}

export interface InterviewPrepResult {
  roleTitle: string;
  company: string;
  focusAreas: string[];
  questions: InterviewQuestionItem[];
  generatedAt: string;
}

export interface LinkedInOptimizationResult {
  headlines: string[];
  aboutSection: string;
  experienceHighlights: Array<{ company: string; suggestedCopy: string }>;
  featuredIdeas: string[];
  recruiterMessage: string;
  seoKeywords: string[];
  generatedAt: string;
}

export interface PortfolioResult {
  headline: string;
  tagline: string;
  themeName: string;
  htmlDocument: string;
  generatedAt: string;
}

export interface SkillRoadmapStep {
  id: string;
  skill: string;
  priority: 'critical' | 'high' | 'medium';
  timeframe: string;
  learningGoal: string;
  handsOnProject: string;
  resources: string[];
  completed?: boolean;
}

export interface SkillDevelopmentPlanResult {
  targetRole: string;
  missingSkillsFocus: string[];
  steps: SkillRoadmapStep[];
  generatedAt: string;
}

export interface CareerDevelopmentState {
  id: string;
  resumeId?: string;
  interviewPrep?: InterviewPrepResult;
  linkedinOptimization?: LinkedInOptimizationResult;
  portfolio?: PortfolioResult;
  skillRoadmap?: SkillDevelopmentPlanResult;
  updatedAt: string;
}

export interface DocxValidationResult {
  valid: boolean;
  extractedWordCount: number;
  checks: Array<{ label: string; passed: boolean; detail: string }>;
  extractedPreview: string;
}
