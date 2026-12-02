import type { LineAlternative, PoemProject, SnapshotReason } from "@zhuoju/poetry-core";

const reasons: Record<SnapshotReason, string> = {
  form_change: "换诗体前",
  rhyme_change: "换韵书前",
  ai_adoption: "采用 AI 前",
  finalize: "定稿快照"
};
const versionTime = new Intl.DateTimeFormat("zh-CN", {
  month: "numeric", day: "numeric", hour: "2-digit", minute: "2-digit", second: "2-digit"
});

export interface TrialReadVersion {
  id: string;
  label: string;
  title: string;
  lines: PoemProject["lines"];
}

export interface TrialStart {
  project: PoemProject;
  capturedAt: string;
}

export function trialReadVersions(
  project: PoemProject,
  roundStart: TrialStart | null,
  alternatives: LineAlternative[]
): TrialReadVersion[] {
  const versions: TrialReadVersion[] = [{ id: "current", label: "当前稿", title: project.title, lines: project.lines }];
  const add = (id: string, label: string, at: string, version: Pick<PoemProject, "title" | "lines">) => {
    if (versions.some((item) => item.title === version.title && item.lines.length === version.lines.length &&
      item.lines.every((line, index) => line.text === version.lines[index]?.text))) return;
    versions.push({ id, label: `${label} · ${versionTime.format(new Date(at))}`, ...version });
  };
  for (const snapshot of [...project.snapshots].reverse()) {
    const { title, lines } = snapshot.project;
    add(`snapshot-${snapshot.id}`, reasons[snapshot.reason], snapshot.createdAt, { title, lines });
  }
  if (roundStart?.project.id === project.id) {
    const { title, lines } = roundStart.project;
    add("trial-start", "本次首次试写前", roundStart.capturedAt, { title, lines });
  }
  const replaced = alternatives.find((row) => row.origin === "original" &&
    row.createdAt === project.updatedAt &&
    project.lines.some((line) => line.id === row.lineId && line.text === row.baseText));
  if (replaced) {
    const index = project.lines.findIndex((line) => line.id === replaced.lineId);
    add(`previous-line-${replaced.id}`, `第 ${index + 1} 句替换前（按原句还原）`, replaced.createdAt, {
      title: project.title,
      lines: project.lines.map((line, position) => position === index ? { ...line, text: replaced.text } : line)
    });
  }
  return versions;
}
