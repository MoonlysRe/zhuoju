import type { Form } from "@zhuoju/poetry-core";

import type { ProjectSummary } from "../../lib/db/projectRepository.js";

export const formLabels: Record<Form, string> = {
  wujue: "五言绝句",
  qijue: "七言绝句",
  wulv: "五言律诗",
  qilv: "七言律诗"
};

export type DraftBodyFilter = "all" | "with_text" | "without_text";
export type DraftSort = "updated_desc" | "title_asc";
export type DraftFormFilter = "all" | "none" | Form;

export function formatUpdatedAt(value: string): string {
  return new Intl.DateTimeFormat("zh-CN", {
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(new Date(value));
}

export function matchingDraftExcerpt(draft: ProjectSummary, search: string): string | undefined {
  const query = search.trim().toLocaleLowerCase("zh-CN");
  if (!query || draft.title.toLocaleLowerCase("zh-CN").includes(query)) {
    return draft.excerpt;
  }
  return (draft.searchTexts ?? [draft.excerpt]).find((text) =>
    text.toLocaleLowerCase("zh-CN").includes(query)
  );
}

export function visibleDrafts(
  drafts: ProjectSummary[],
  search: string,
  bodyFilter: DraftBodyFilter,
  formFilter: DraftFormFilter,
  sort: DraftSort
): ProjectSummary[] {
  return drafts
    .filter((draft) => matchingDraftExcerpt(draft, search) !== undefined)
    .filter((draft) =>
      formFilter === "all"
        ? true
        : formFilter === "none"
          ? draft.formType === null
          : draft.formType === formFilter
    )
    .filter((draft) =>
      bodyFilter === "all"
        ? true
        : bodyFilter === "with_text"
          ? draft.hasBody
          : !draft.hasBody
    )
    .sort((left, right) =>
      sort === "title_asc"
        ? left.title.localeCompare(right.title, "zh-CN")
        : right.updatedAt.localeCompare(left.updatedAt)
    );
}
