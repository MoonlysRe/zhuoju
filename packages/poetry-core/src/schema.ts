import { z } from "zod";

import { FORM_LAYOUTS } from "./forms.js";
import type {
  AiGenerationRecord,
  LineAlternative,
  AiPromptSnapshot,
  CreationContext,
  CreationDirection,
  CreationGlobalAnalysis,
  CreationInterpretation,
  CreationQuestion,
  CreationReference,
  CreationSkeletonSlot,
  EvidenceItem,
  LineSpan,
  LockTarget,
  PoemLine,
  PoemProject,
  ProjectSnapshot
} from "./types.js";

const IsoDateTimeSchema = z
  .string()
  .regex(
    /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?(?:Z|[+-]\d{2}:\d{2})$/,
    "Expected an ISO 8601 date-time with a timezone."
  );

const IdSchema = z.string().min(1);
const HttpUrlSchema = z.url().refine(
  (value) => /^https?:\/\//i.test(value),
  "Evidence URLs must use HTTP or HTTPS."
);
const SourceTierSchema = z.enum(["primary", "secondary", "web", "ai_association"]);
const LineOriginSchema = z.enum(["user", "exact_quote", "adaptation", "ai", "ai_edited"]);
const SnapshotReasonSchema = z.enum([
  "form_change",
  "rhyme_change",
  "ai_adoption",
  "finalize"
]);
const ToneSchema = z.enum(["ping", "ze", "free"]);
const FormSchema = z.enum(["wujue", "qijue", "wulv", "qilv"]);
const RhymeBookSchema = z.enum(["pingshui", "xinyun", "tongyun"]);
const SkillLevelSchema = z.enum(["beginner", "intermediate", "advanced"]);
const CreationStageSchema = z.enum(["seed", "intent", "skeleton", "partial", "full"]);
const GlobalAnalysisKindSchema = z.enum(["drafts", "critique"]);

const TextRangeSchema = z
  .object({
    start: z.number().int().nonnegative(),
    end: z.number().int().nonnegative()
  })
  .strict()
  .superRefine((range, context) => {
    if (range.end <= range.start) {
      context.addIssue({
        code: "custom",
        message: "TextRange.end must be greater than TextRange.start.",
        path: ["end"]
      });
    }
  });

export const CreationBriefSchema = z
  .object({
    rawInputs: z.array(z.string()),
    theme: z.string().optional(),
    scene: z.string().optional(),
    emotion: z.string().optional(),
    audience: z.string().optional(),
    season: z.string().optional(),
    mustInclude: z.array(z.string()),
    forbidden: z.array(z.string()),
    notes: z.string()
  })
  .strict();

export const CreationQuestionSchema: z.ZodType<CreationQuestion> = z
  .object({
    id: IdSchema,
    prompt: z.string().min(1),
    options: z.array(z.string().min(1)),
    whyItMatters: z.string().min(1),
    status: z.enum(["pending", "answered", "skipped"]),
    answer: z.string().min(1).optional(),
      origin: z.enum(["local", "ai", "user"]),
    basisRevision: z.number().int().nonnegative(),
    round: z.number().int().positive().optional()
  })
  .strict();

const ContextUpdateTargetSchema = z.enum([
  "directions",
  "questions",
  "skeleton"
]);

export const CreationInterpretationSchema: z.ZodType<CreationInterpretation> =
  z
    .object({
      id: IdSchema,
      text: z.string().min(1),
      createdAt: IsoDateTimeSchema,
      updateTargets: z.array(ContextUpdateTargetSchema),
      requestId: IdSchema.optional(),
      status: z.enum(["saved", "pending", "applied", "failed", "cancelled"]),
      appliedTargets: z.array(ContextUpdateTargetSchema),
      error: z.string().optional()
    })
    .strict();

export const CreationDirectionSchema: z.ZodType<CreationDirection> = z
  .object({
    id: IdSchema,
    title: z.string().min(1),
    structure: z.string().min(1),
    materialDirections: z.array(z.string().min(1)),
    risk: z.string().min(1),
    status: z.enum(["suggested", "selected", "rejected"]),
      origin: z.enum(["local", "ai", "user"]),
    basisRevision: z.number().int().nonnegative()
  })
  .strict();

export const CreationSkeletonSlotSchema: z.ZodType<CreationSkeletonSlot> = z
  .object({
    id: IdSchema,
    role: z.string().min(1),
    purpose: z.string().min(1),
    materialDirection: z.string().min(1).optional(),
    selected: z.boolean()
  })
  .strict();

export const CreationGlobalAnalysisSchema: z.ZodType<CreationGlobalAnalysis> =
  z
    .object({
      basisBodyRevision: z.number().int().nonnegative(),
      basisContextRevision: z.number().int().nonnegative().optional(),
      syncedAt: IsoDateTimeSchema,
      kinds: z.array(GlobalAnalysisKindSchema).min(1)
    })
    .strict();

export const CreationReferenceSchema: z.ZodType<CreationReference> = z
  .object({
    id: IdSchema,
    kind: z.enum([
      "corpus_line",
      "verified_allusion",
      "allusion_candidate",
      "web_evidence",
      "ai_association"
    ]),
    text: z.string().min(1),
    sourceName: z.string().min(1),
    sourceUrl: HttpUrlSchema.optional(),
    sourceTier: SourceTierSchema,
    status: z.enum(["suggested", "pinned", "rejected"]),
    referenceId: IdSchema.optional(),
    excerpt: z.string().min(1).optional(),
    dataVersion: z.string().min(1).optional(),
    matchReason: z.string().min(1).optional()
  })
  .strict()
  .superRefine((reference, context) => {
    if (reference.kind === "verified_allusion") {
      if (
        reference.sourceTier !== "primary" &&
        reference.sourceTier !== "secondary"
      ) {
        context.addIssue({
          code: "custom",
          message: "Verified allusions require a primary or secondary source.",
          path: ["sourceTier"]
        });
      }
      if (!reference.referenceId) {
        context.addIssue({
          code: "custom",
          message: "Verified allusions require a stable referenceId.",
          path: ["referenceId"]
        });
      }
      if (!reference.sourceUrl) {
        context.addIssue({
          code: "custom",
          message: "Verified allusions require a source URL.",
          path: ["sourceUrl"]
        });
      }
      if (!reference.dataVersion) {
        context.addIssue({
          code: "custom",
          message: "Verified allusions require a data version.",
          path: ["dataVersion"]
        });
      }
    }
  });

export const CreationContextSchema: z.ZodType<CreationContext> = z
  .object({
    schemaVersion: z.literal(1),
    stage: CreationStageSchema,
    seed: z.string().min(1),
    questions: z.array(CreationQuestionSchema),
    directions: z.array(CreationDirectionSchema),
    skeleton: z.array(CreationSkeletonSlotSchema),
    references: z.array(CreationReferenceSchema),
    interpretations: z.array(CreationInterpretationSchema).optional(),
    revision: z.number().int().nonnegative(),
    updatedAt: IsoDateTimeSchema,
    derivedStale: z.boolean().optional(),
    bodyRevision: z.number().int().nonnegative().optional(),
    bodyFingerprint: z.string().min(1).optional(),
    globalAnalysis: CreationGlobalAnalysisSchema.optional()
  })
  .strict()
  .superRefine((creation, context) => {
    reportDuplicateIds(creation.questions, "questions", context);
    reportDuplicateIds(creation.directions, "directions", context);
    reportDuplicateIds(creation.skeleton, "skeleton", context);
    reportDuplicateIds(creation.references, "references", context);

    if (
      creation.directions.filter((direction) => direction.status === "selected")
        .length > 1
    ) {
      context.addIssue({
        code: "custom",
        message: "At most one creation direction may be selected.",
        path: ["directions"]
      });
    }

    for (const [index, reference] of creation.references.entries()) {
      if (
        reference.kind === "ai_association" &&
        reference.sourceTier !== "ai_association"
      ) {
        context.addIssue({
          code: "custom",
          message: "AI associations must remain AI associations.",
          path: ["references", index, "sourceTier"]
        });
      }
      if (
        reference.kind === "web_evidence" &&
        reference.sourceTier !== "web"
      ) {
        context.addIssue({
          code: "custom",
          message: "Web evidence must use the web source tier.",
          path: ["references", index, "sourceTier"]
        });
      }
      if (
        (reference.kind === "corpus_line" ||
          reference.kind === "allusion_candidate") &&
        reference.sourceTier === "ai_association"
      ) {
        context.addIssue({
          code: "custom",
          message: "Historical references cannot use the AI-association tier.",
          path: ["references", index, "sourceTier"]
        });
      }
    }
  });

export const FormConfigSchema = z
  .object({
    type: FormSchema,
    rhymeBook: RhymeBookSchema,
    rhymeGroup: z.string().optional(),
    firstLineRhymes: z.boolean()
  })
  .strict();

export const LockTargetSchema: z.ZodType<LockTarget> = TextRangeSchema.extend({
  level: z.enum(["character", "word", "line", "couplet"])
})
  .strict()
  .superRefine((lock, context) => {
    if (lock.level === "character" && lock.end - lock.start !== 1) {
      context.addIssue({
        code: "custom",
        message: "A character lock must cover exactly one character.",
        path: ["end"]
      });
    }
  });

export const LineSpanSchema: z.ZodType<LineSpan> = TextRangeSchema.extend({
  origin: LineOriginSchema,
  sourceId: IdSchema.optional(),
  aiRecordId: IdSchema.optional(),
  originalText: z.string().optional()
})
  .strict()
  .superRefine((span, context) => {
    if ((span.origin === "exact_quote" || span.origin === "adaptation") && !span.sourceId) {
      context.addIssue({
        code: "custom",
        message: "Quoted and adapted spans require sourceId.",
        path: ["sourceId"]
      });
    }

    if (span.origin === "adaptation" && !span.originalText) {
      context.addIssue({
        code: "custom",
        message: "Adapted spans must preserve the original text.",
        path: ["originalText"]
      });
    }

    if ((span.origin === "ai" || span.origin === "ai_edited") && !span.aiRecordId) {
      context.addIssue({
        code: "custom",
        message: "AI-origin spans require aiRecordId.",
        path: ["aiRecordId"]
      });
    }
  });

function issuesForOverlaps(
  ranges: Array<{ start: number; end: number }>,
  pathPrefix: Array<string | number>,
  context: z.RefinementCtx,
  label: string
): void {
  const sorted = ranges
    .map((range, index) => ({ ...range, index }))
    .sort((left, right) => left.start - right.start || left.end - right.end);

  for (let index = 1; index < sorted.length; index += 1) {
    const previous = sorted[index - 1]!;
    const current = sorted[index]!;

    if (previous.end > current.start) {
      context.addIssue({
        code: "custom",
        message: `${label} ranges must not overlap.`,
        path: [...pathPrefix, current.index, "start"]
      });
    }
  }
}

export const PoemLineSchema: z.ZodType<PoemLine> = z
  .object({
    id: IdSchema,
    text: z.string(),
    locks: z.array(LockTargetSchema),
    spans: z.array(LineSpanSchema),
    tonePattern: z.array(ToneSchema),
    rhymeMark: z.boolean()
  })
  .strict()
  .superRefine((line, context) => {
    for (const [collectionName, ranges] of [
      ["locks", line.locks],
      ["spans", line.spans]
    ] as const) {
      for (const [index, range] of ranges.entries()) {
        if (range.end > line.text.length) {
          context.addIssue({
            code: "custom",
            message: `${collectionName} range must end within the line text.`,
            path: [collectionName, index, "end"]
          });
        }
      }

      issuesForOverlaps(ranges, [collectionName], context, collectionName);
    }
  });

export const EvidenceItemSchema: z.ZodType<EvidenceItem> = z
  .object({
    id: IdSchema,
    originalText: z.string().min(1),
    sourceName: z.string().min(1),
    sourceUrl: HttpUrlSchema.optional(),
    sourceTier: SourceTierSchema,
    retrievedAt: IsoDateTimeSchema.optional(),
    isAiSummary: z.boolean(),
    variants: z.array(z.string()).optional(),
    explanation: z.string().optional()
  })
  .strict();

export const AiPromptSnapshotSchema: z.ZodType<AiPromptSnapshot> = z
  .object({
    schemaVersion: z.literal(1),
    revision: z.number().int().nonnegative(),
    seedHash: z.string().min(1),
    briefTheme: z.string()
  })
  .strict();

export const AiGenerationRecordSchema: z.ZodType<AiGenerationRecord> = z
  .object({
    id: IdSchema,
    provider: z.string().min(1),
    model: z.string().min(1),
    promptSnapshot: z.union([z.string(), AiPromptSnapshotSchema]),
    evidenceIds: z.array(IdSchema).optional(),
    generatedAt: IsoDateTimeSchema,
    adoptedText: z.string().min(1),
    adoptedLineId: IdSchema,
    adoptedRange: LineSpanSchema
  })
  .strict();

export const LineAlternativeSchema: z.ZodType<LineAlternative> = z.object({
  id: IdSchema, lineId: IdSchema, lineIndex: z.number().int().nonnegative(),
  baseText: z.string(), text: z.string(), origin: z.enum(["user", "ai", "ai_edited", "original"]),
  range: TextRangeSchema.optional(), spans: z.array(LineSpanSchema).optional(),
  ai: z.object({ provider: IdSchema, model: IdSchema, promptSnapshot: AiPromptSnapshotSchema,
    evidenceIds: z.array(IdSchema) }).strict().optional(),
  createdAt: IsoDateTimeSchema, updatedAt: IsoDateTimeSchema
}).strict();

const ProjectSnapshotSchema: z.ZodType<ProjectSnapshot> = z.lazy(() =>
  z
    .object({
      id: IdSchema,
      reason: SnapshotReasonSchema,
      createdAt: IsoDateTimeSchema,
      projectHash: z.string().min(1),
      project: PoemProjectSchema
    })
    .strict()
);

function reportDuplicateIds(
  items: Array<{ id: string }>,
  path: string,
  context: z.RefinementCtx
): void {
  const seen = new Set<string>();

  for (const [index, item] of items.entries()) {
    if (seen.has(item.id)) {
      context.addIssue({
        code: "custom",
        message: `Duplicate id '${item.id}'.`,
        path: [path, index, "id"]
      });
    }
    seen.add(item.id);
  }
}

const ProjectObjectSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: IdSchema,
    title: z.string(),
    status: z.enum(["scratch", "draft", "final"]),
    skillLevel: SkillLevelSchema,
    brief: CreationBriefSchema,
    form: FormConfigSchema.nullable(),
    lines: z.array(PoemLineSchema),
    alternatives: z.array(LineAlternativeSchema).optional(),
    sourcesUsed: z.array(EvidenceItemSchema),
    snapshots: z.array(ProjectSnapshotSchema),
    adoptedAiRecords: z.array(AiGenerationRecordSchema),
    creationContext: CreationContextSchema.optional(),
    dataVersion: z.string().min(1),
    coreVersion: z.string().min(1),
    createdAt: IsoDateTimeSchema,
    updatedAt: IsoDateTimeSchema
  })
  .strict()
  .superRefine((project, context) => {
    reportDuplicateIds(project.alternatives ?? [], "alternatives", context);
    reportDuplicateIds(project.lines, "lines", context);
    reportDuplicateIds(project.sourcesUsed, "sourcesUsed", context);
    reportDuplicateIds(project.snapshots, "snapshots", context);
    reportDuplicateIds(project.adoptedAiRecords, "adoptedAiRecords", context);

    if (project.form) {
      const layout = FORM_LAYOUTS[project.form.type];
      if (project.lines.length !== layout.lineCount) {
        context.addIssue({
          code: "custom",
          message: `${project.form.type} requires exactly ${layout.lineCount} lines.`,
          path: ["lines"]
        });
      }

      for (const [index, line] of project.lines.entries()) {
        if (line.text.length > layout.charactersPerLine) {
          context.addIssue({
            code: "custom",
            message: `${project.form.type} lines allow at most ${layout.charactersPerLine} characters.`,
            path: ["lines", index, "text"]
          });
        }

        if (line.tonePattern.length !== layout.charactersPerLine) {
          context.addIssue({
            code: "custom",
            message: `${project.form.type} requires ${layout.charactersPerLine} tone placeholders per line.`,
            path: ["lines", index, "tonePattern"]
          });
        }
      }
    }

    const lineIds = new Set(project.lines.map((line) => line.id));
    for (const [index, record] of project.adoptedAiRecords.entries()) {
      if (!lineIds.has(record.adoptedLineId)) {
        context.addIssue({
          code: "custom",
          message: `Unknown adoptedLineId '${record.adoptedLineId}'.`,
          path: ["adoptedAiRecords", index, "adoptedLineId"]
        });
      }
    }

    const sourceIds = new Set(project.sourcesUsed.map((source) => source.id));
    const aiRecordIds = new Set(project.adoptedAiRecords.map((record) => record.id));

    for (const [lineIndex, line] of project.lines.entries()) {
      for (const [spanIndex, span] of line.spans.entries()) {
        if (span.sourceId && !sourceIds.has(span.sourceId)) {
          context.addIssue({
            code: "custom",
            message: `Unknown sourceId '${span.sourceId}'.`,
            path: ["lines", lineIndex, "spans", spanIndex, "sourceId"]
          });
        }

        if (span.aiRecordId && !aiRecordIds.has(span.aiRecordId)) {
          context.addIssue({
            code: "custom",
            message: `Unknown aiRecordId '${span.aiRecordId}'.`,
            path: ["lines", lineIndex, "spans", spanIndex, "aiRecordId"]
          });
        }
      }
    }
  });

export const PoemProjectSchema: z.ZodType<PoemProject> = z.lazy(() => ProjectObjectSchema);
