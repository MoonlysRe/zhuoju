export type Form = "wujue" | "qijue" | "wulv" | "qilv";
export type RhymeBook = "pingshui" | "xinyun" | "tongyun";
export type SkillLevel = "beginner" | "intermediate" | "advanced";
export type SourceTier = "primary" | "secondary" | "web" | "ai_association";
export type LineOrigin = "user" | "exact_quote" | "adaptation" | "ai" | "ai_edited";
export type SnapshotReason = "form_change" | "rhyme_change" | "ai_adoption" | "finalize";
export type IssueState = "ok" | "warning" | "uncertain";
export type LockLevel = "character" | "word" | "line" | "couplet";
export type CreationStage = "seed" | "intent" | "skeleton" | "partial" | "full";

export interface TextRange {
  start: number;
  end: number;
}

export interface LockTarget extends TextRange {
  level: LockLevel;
}

export interface LineSpan extends TextRange {
  origin: LineOrigin;
  sourceId?: string | undefined;
  aiRecordId?: string | undefined;
  originalText?: string | undefined;
}

export interface PoemLine {
  id: string;
  text: string;
  locks: LockTarget[];
  spans: LineSpan[];
  tonePattern: Array<"ping" | "ze" | "free">;
  rhymeMark: boolean;
}

export interface CreationBrief {
  rawInputs: string[];
  theme?: string | undefined;
  scene?: string | undefined;
  emotion?: string | undefined;
  audience?: string | undefined;
  season?: string | undefined;
  mustInclude: string[];
  forbidden: string[];
  notes: string;
}

export interface CreationQuestion {
  id: string;
  prompt: string;
  options: string[];
  whyItMatters: string;
  status: "pending" | "answered" | "skipped";
  answer?: string | undefined;
  origin: "local" | "ai" | "user";
  basisRevision: number;
}

export interface CreationDirection {
  id: string;
  title: string;
  structure: string;
  materialDirections: string[];
  risk: string;
  status: "suggested" | "selected" | "rejected";
  origin: "local" | "ai" | "user";
  basisRevision: number;
}

export interface CreationReference {
  id: string;
  kind: "corpus_line" | "allusion_candidate" | "web_evidence" | "ai_association";
  text: string;
  sourceName: string;
  sourceUrl?: string | undefined;
  sourceTier: "primary" | "secondary" | "web" | "ai_association";
  status: "suggested" | "pinned" | "rejected";
}

export interface CreationSkeletonSlot {
  id: string;
  role: string;
  purpose: string;
  materialDirection?: string | undefined;
  selected: boolean;
}

export type GlobalAnalysisKind = "drafts" | "critique";

export interface CreationGlobalAnalysis {
  basisBodyRevision: number;
  syncedAt: string;
  kinds: GlobalAnalysisKind[];
}

export interface CreationContext {
  schemaVersion: 1;
  stage: CreationStage;
  seed: string;
  questions: CreationQuestion[];
  directions: CreationDirection[];
  skeleton: CreationSkeletonSlot[];
  references: CreationReference[];
  revision: number;
  updatedAt: string;
  bodyRevision?: number | undefined;
  bodyFingerprint?: string | undefined;
  globalAnalysis?: CreationGlobalAnalysis | undefined;
}

export interface FormConfig {
  type: Form;
  rhymeBook: RhymeBook;
  rhymeGroup?: string | undefined;
  firstLineRhymes: boolean;
}

export interface EvidenceItem {
  id: string;
  originalText: string;
  sourceName: string;
  sourceUrl?: string | undefined;
  sourceTier: SourceTier;
  retrievedAt?: string | undefined;
  isAiSummary: boolean;
  variants?: string[] | undefined;
  explanation?: string | undefined;
}

export interface AiPromptSnapshot {
  schemaVersion: 1;
  revision: number;
  seedHash: string;
  briefTheme: string;
}

export interface AiGenerationRecord {
  id: string;
  provider: string;
  model: string;
  promptSnapshot: string | AiPromptSnapshot;
  evidenceIds?: string[] | undefined;
  generatedAt: string;
  adoptedText: string;
  adoptedLineId: string;
  adoptedRange: LineSpan;
}

export interface ProjectSnapshot {
  id: string;
  reason: SnapshotReason;
  createdAt: string;
  projectHash: string;
  project: PoemProject;
}

export interface PoemProject {
  schemaVersion: 1;
  id: string;
  title: string;
  status: "scratch" | "draft" | "final";
  skillLevel: SkillLevel;
  brief: CreationBrief;
  form: FormConfig | null;
  lines: PoemLine[];
  sourcesUsed: EvidenceItem[];
  snapshots: ProjectSnapshot[];
  adoptedAiRecords: AiGenerationRecord[];
  creationContext?: CreationContext | undefined;
  dataVersion: string;
  coreVersion: string;
  createdAt: string;
  updatedAt: string;
}
