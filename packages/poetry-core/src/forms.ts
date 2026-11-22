import type {
  CreationBrief,
  CreationContext,
  Form,
  FormConfig,
  PoemLine,
  PoemProject,
  SkillLevel
} from "./types.js";
import { POETRY_CORE_VERSION } from "./version.js";

export interface FormLayout {
  lineCount: number;
  charactersPerLine: number;
}

export const FORM_LAYOUTS = {
  wujue: { lineCount: 4, charactersPerLine: 5 },
  qijue: { lineCount: 4, charactersPerLine: 7 },
  wulv: { lineCount: 8, charactersPerLine: 5 },
  qilv: { lineCount: 8, charactersPerLine: 7 }
} as const satisfies Record<Form, FormLayout>;

export interface CreateBlankProjectInput {
  id?: string;
  title?: string;
  skillLevel?: SkillLevel;
  brief?: CreationBrief;
  form?: Form | FormConfig | null;
  creationContext?: CreationContext;
  now?: string;
  dataVersion?: string;
}

function resolveFormConfig(form: CreateBlankProjectInput["form"]): FormConfig | null {
  if (!form) {
    return null;
  }

  if (typeof form === "string") {
    return {
      type: form,
      rhymeBook: "pingshui",
      firstLineRhymes: true
    };
  }

  return { ...form };
}

function copyBrief(brief?: CreationBrief): CreationBrief {
  return {
    rawInputs: [...(brief?.rawInputs ?? [])],
    theme: brief?.theme,
    scene: brief?.scene,
    emotion: brief?.emotion,
    audience: brief?.audience,
    season: brief?.season,
    mustInclude: [...(brief?.mustInclude ?? [])],
    forbidden: [...(brief?.forbidden ?? [])],
    notes: brief?.notes ?? ""
  };
}

function copyCreationContext(context?: CreationContext): CreationContext | undefined {
  if (!context) {
    return undefined;
  }

  return {
    ...context,
    questions: context.questions.map((question) => ({
      ...question,
      options: [...question.options]
    })),
    directions: context.directions.map((direction) => ({
      ...direction,
      materialDirections: [...direction.materialDirections]
    })),
    skeleton: context.skeleton.map((slot) => ({ ...slot })),
    references: context.references.map((reference) => ({ ...reference }))
  };
}

function createBlankLine(
  projectId: string,
  index: number,
  charactersPerLine: number
): PoemLine {
  return {
    id: `${projectId}-line-${index + 1}`,
    text: "",
    locks: [],
    spans: [],
    tonePattern: Array<"ping" | "ze" | "free">(charactersPerLine).fill("free"),
    rhymeMark: false
  };
}

export function createBlankProject(input: CreateBlankProjectInput = {}): PoemProject {
  const id = input.id ?? crypto.randomUUID();
  const now = input.now ?? new Date().toISOString();
  const form = resolveFormConfig(input.form);
  const layout = form ? FORM_LAYOUTS[form.type] : null;

  const project: PoemProject = {
    schemaVersion: 1,
    id,
    title: input.title?.trim() || "未命名诗稿",
    status: "scratch",
    skillLevel: input.skillLevel ?? "beginner",
    brief: copyBrief(input.brief),
    form,
    lines: layout
      ? Array.from({ length: layout.lineCount }, (_, index) =>
          createBlankLine(id, index, layout.charactersPerLine)
        )
      : [],
    sourcesUsed: [],
    snapshots: [],
    adoptedAiRecords: [],
    dataVersion: input.dataVersion ?? "none",
    coreVersion: POETRY_CORE_VERSION,
    createdAt: now,
    updatedAt: now
  };

  const creationContext = copyCreationContext(input.creationContext);
  return creationContext ? { ...project, creationContext } : project;
}
