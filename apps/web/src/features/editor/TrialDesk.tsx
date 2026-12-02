import { forwardRef, useCallback, useEffect, useImperativeHandle, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { checkPoem, type LineAlternative, type MeterIssue, type PoemProject } from "@zhuoju/poetry-core";
import type { AiAdoptionRequest } from "../ai/aiAssistantTypes.js";
import type { ProjectRepositoryPort } from "../../lib/db/ProjectRepositoryContext.js";
import { adoptAlternative } from "./alternativeAdoption.js";
import { SourceBadge } from "./SourceBadge.js";
import { trialReadVersions, type TrialStart } from "./trialReadVersions.js";

export interface TrialHandle {
  open: (index: number, ai?: AiAdoptionRequest) => void;
  all: () => void;
  read: () => void;
}
interface Props {
  project: PoemProject;
  repository: ProjectRepositoryPort;
  counts: (items: Record<string, number>) => void;
  adopt: (project: PoemProject) => Promise<void>;
  focus: (index: number) => void;
  onRequestAi?: (index: number) => void;
}
const names = { user: "手写", original: "换下的原句", ai: "AI", ai_edited: "AI 后改写" };

function issueKey(issue: MeterIssue): string {
  return JSON.stringify([issue.category, issue.lineIndex, issue.charIndex, issue.state, issue.message]);
}

export const TrialDesk = forwardRef<TrialHandle, Props>(function TrialDesk({ project, repository, counts, adopt, focus, onRequestAi }, ref) {
  const roundStart = useRef<TrialStart | null>(null);
  const dialog = useRef<HTMLDialogElement>(null);
  const [mode, setMode] = useState<"read" | "all" | "trial">("read");
  const [index, setIndex] = useState(0);
  const [items, setItems] = useState<LineAlternative[]>([]);
  const [current, setCurrent] = useState<LineAlternative | null>(null);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [readVersionId, setReadVersionId] = useState("current");
  const composing = useRef(false);
  const queue = useRef(Promise.resolve());
  const pending = useRef(0);
  const inputRevision = useRef(0);
  const editingBase = useRef<LineAlternative | null>(null);
  const persisted = useRef(new Map<string, LineAlternative>());
  const generation = useRef(0);
  const line = project.lines[index];
  const refresh = useCallback(async () => {
    const order = ++generation.current;
    const rows = await repository.listAlternatives?.(project.id) ?? project.alternatives ?? [];
    if (generation.current !== order) return rows;
    persisted.current = new Map(rows.map(row => [row.id, row]));
    setItems(rows);
    counts(rows.reduce<Record<string, number>>((acc, row) => {
      acc[row.lineId] = (acc[row.lineId] ?? 0) + 1;
      return acc;
    }, {}));
    return rows;
  }, [repository, project.id, project.alternatives, counts]);

  useEffect(() => { void refresh().catch(() => setStatus("读取备选失败，请重新打开。")); }, [refresh]);
  useEffect(() => {
    function guard(event: BeforeUnloadEvent) {
      if (pending.current || composing.current || failed) event.preventDefault();
    }
    window.addEventListener("beforeunload", guard);
    return () => window.removeEventListener("beforeunload", guard);
  }, [failed]);
  function save(draft: LineAlternative) {
    const revision = inputRevision.current;
    ++pending.current;
    setBusy(true);
    setFailed(false);
    setStatus("正在保存…");
    queue.current = queue.current.then(async () => {
      try {
        if (!repository.putAlternative) throw new Error("本地存储不可用");
        const old = editingBase.current;
        const saved = await repository.putAlternative(project.id, { ...draft, id: old?.id ?? draft.id }, old ?? null);
        editingBase.current = saved;
        await refresh();
        if (pending.current === 1) {
          if (revision === inputRevision.current) setCurrent(saved);
          setStatus(saved.id === draft.id ? "已存本机" : "另一窗口也有修改，两份备选均已保留。");
        }
      } catch {
        if (pending.current === 1) { setFailed(true); setStatus("备选保存失败，文字仍在此窗口。"); }
      } finally {
        if (--pending.current === 0) setBusy(false);
      }
    });
  }
  function blank(i: number): LineAlternative {
    const target = project.lines[i]!;
    const now = new Date().toISOString();
    return { id: crypto.randomUUID(), lineId: target.id, lineIndex: i, baseText: target.text, text: "",
      origin: "user", createdAt: now, updatedAt: now };
  }
  function choose(row: LineAlternative, i: number) {
    editingBase.current = persisted.current.get(row.id) ?? null;
    setIndex(i); setCurrent(row); setMode("trial"); setConfirmed(false); setShowOriginal(false); setStatus("");
  }
  function show() {
    if (!dialog.current?.open) dialog.current?.showModal();
    setStatus(""); setFailed(false); setConfirmed(false); setShowOriginal(false);
  }
  useImperativeHandle(ref, () => ({
    open(i, ai) {
      if (roundStart.current?.project.id !== project.id) {
        roundStart.current = { project, capturedAt: new Date().toISOString() };
      }
      show(); setBusy(true);
      void refresh().then(rows => {
        setBusy(false);
        const draft = blank(i);
        if (!ai) { choose(rows.find(row => row.lineId === draft.lineId) ?? draft, i); return; }
        const { start, end } = ai;
        const range = start !== undefined && end !== undefined ? { start, end } : undefined;
        const text = range ? draft.baseText.slice(0, range.start) + ai.text + draft.baseText.slice(range.end) : ai.text;
        const next: LineAlternative = { ...draft, origin: "ai", range, text,
          ai: { provider: ai.provider, model: ai.model, promptSnapshot: ai.promptSnapshot, evidenceIds: ai.evidenceIds ?? [] } };
        const existing = rows.find(row => row.lineId === draft.lineId && row.text === text && row.baseText === draft.baseText &&
          JSON.stringify(row.ai) === JSON.stringify(next.ai) && JSON.stringify(row.range) === JSON.stringify(range));
        choose(existing ?? next, i);
        if (!existing) save(next);
      }).catch(() => { setBusy(false); setStatus("备选读取失败。"); });
    },
    all() { show(); setMode("all"); void refresh().catch(() => setStatus("读取失败。")); },
    read() { show(); setReadVersionId("current"); setMode("read"); }
  }));
  function edit(text: string, persist: boolean) {
    if (!current) return;
    ++inputRevision.current;
    const rewritten = current.ai && current.range
      ? current.baseText.slice(0,current.range.start) + text + current.baseText.slice(current.range.end)
      : text;
    const next = { ...current, text: rewritten, updatedAt: new Date().toISOString() };
    setCurrent(next);
    if (persist) save(next);
  }
  const stale = current && line && (current.baseText !== line.text || current.lineId !== line.id);
  const readVersions = mode === "read" ? trialReadVersions(project, roundStart.current, items) : [];
  const readVersion = readVersions.find((version) => version.id === readVersionId) ?? readVersions[0];
  const historicalRead = readVersion && readVersion.id !== "current";
  const materials = project.creationContext?.references.filter((reference) => reference.status === "pinned") ?? [];
  const trialLines = mode === "trial" && line && current?.text
    ? project.lines.map((item, lineIndex) => lineIndex === index ? { ...item, text: current.text } : item)
    : null;
  const preview = readVersion?.lines ?? (!showOriginal && trialLines ? trialLines : project.lines);
  const before = trialLines ? checkPoem(project) : null;
  const after = trialLines ? checkPoem({ ...project, lines: trialLines }) : null;
  const baseline = new Set(before?.issues.map(issueKey));
  const revised = new Set(after?.issues.map(issueKey));
  const newIssues = after?.issues.filter((issue) => !baseline.has(issueKey(issue))) ?? [];
  const resolvedIssues = before?.issues.filter((issue) => !revised.has(issueKey(issue))) ?? [];
  const affectedLines = [...new Set(newIssues.map((issue) => issue.lineIndex))]
    .filter((target): target is number => target !== undefined && target !== index);
  return <dialog ref={dialog} className={`trial-dialog trial-dialog--${mode}`} aria-label="诗稿试读" onCancel={event => {
    if (pending.current || busy || failed) event.preventDefault();
  }}>
    <header><h2>{mode === "read" ? "回读全诗" : mode === "all" ? "全部备选" : `第 ${index + 1} 句 · 试个写法`}</h2>
      <button type="button" className="secondary-action button-reset" disabled={busy || failed}
        onClick={() => {
          if (pending.current) return;
          dialog.current?.close();
          if (mode === "trial") focus(index);
        }}>关闭试读</button></header>
    <div className="trial-layout">
    {mode !== "all" && <div className="trial-preview">
      <div className="trial-poem"><strong>{readVersion?.title ?? project.title}</strong>{preview.map((item,i) =>
        <p key={item.id} className={item.text ? undefined : "trial-empty-line"}>
          {mode === "read" && !historicalRead ? <button type="button" aria-label={item.text ? undefined : `编辑第 ${i + 1} 句空白`}
            onClick={() => { dialog.current?.close(); focus(i); }}>{item.text || "……"}</button> :
            <span className={mode === "trial" && index === i ? "trial-target" : ""}>{item.text || "……"}</span>}
        </p>)}</div>
      {mode === "read" && <div className="trial-reading-actions">
        {readVersions.length > 1 && <label className="trial-version-picker">对读版本
          <select value={readVersion?.id ?? "current"} onChange={(event) => setReadVersionId(event.target.value)}>
            {readVersions.map((version) => <option key={version.id} value={version.id}>{version.label}</option>)}
          </select>
        </label>}
        <Link className="text-action" to={`/read-only/${project.id}`}>
          {historicalRead ? "在阅读页打开当前稿" : "在阅读页打开"}
        </Link>
      </div>}
    </div>}
    {mode !== "read" && <div className="trial-controls">
    <div className="trial-list">{items.filter(row => mode === "all" || row.lineId === line?.id).map(row => {
      const actualIndex = project.lines.findIndex((item) => item.id === row.lineId);
      const position = actualIndex >= 0 ? `第 ${actualIndex + 1} 句` : `原第 ${row.lineIndex + 1} 句`;
      return <button type="button" disabled={busy || failed} key={row.id} aria-pressed={mode === "trial" && current?.id === row.id}
        onClick={() => {
          choose(row, actualIndex >= 0 ? actualIndex : Math.min(row.lineIndex, project.lines.length - 1));
        }}>{mode === "all" && `${position} · `}{names[row.origin]} · {row.text || "（空白备选）"}</button>;
    })}{mode === "all" && items.length === 0 && <p>还没有备选句。</p>}</div>
    {mode === "trial" && current && <>
      {onRequestAi && line && <button type="button" className="secondary-action button-reset"
        disabled={busy || failed || status === "正在保存…"} onClick={() => {
          if (pending.current) return;
          dialog.current?.close();
          onRequestAi(index);
        }}>请求 AI 候选</button>}
      {current.origin === "ai" && <button type="button" disabled={busy || failed} onClick={() => {
        choose({ ...current, id: crypto.randomUUID(), origin: "ai_edited" },index);
      }}>在此候选上改写</button>}
      {(current.origin === "user" || current.origin === "ai_edited") && <label>{current.ai ? "改写 AI 备选" : "手写备选"}<input value={current.range ? current.text.slice(current.range.start, current.text.length - (current.baseText.length - current.range.end)) : current.text} onChange={e => edit(e.target.value,!composing.current)}
        onCompositionStart={() => { composing.current = true; }} onCompositionEnd={e => { composing.current = false; edit(e.currentTarget.value,true); }} /></label>}
      {materials.length > 0 && <details className="trial-materials">
        <summary><span>本诗收藏的材料</span> <small>{materials.length} 条</small></summary>
        <ul>{materials.map((reference) => (
          <li key={reference.id}>
            <p>{reference.text}</p>
            <small>{reference.sourceName}</small>
            <SourceBadge sourceTier={reference.sourceTier} />
            {reference.kind === "allusion_candidate" && <small>待核实典故</small>}
            {reference.sourceUrl && <a href={reference.sourceUrl} rel="noreferrer" target="_blank">查看来源</a>}
          </li>
        ))}</ul>
      </details>}
      <p className="trial-line-comparison"><small>原句</small>{line?.text || "（空句）"}</p>
      {current.text && <><p className="trial-line-comparison"><small>试句</small>{Array.from(current.text).map((char,i) =>
        char === line?.text[i] ? <span key={i}>{char}</span> : <mark key={i}>{char}</mark>)}</p>
        <button type="button" className="text-action" onClick={() => setShowOriginal(value => !value)}>{showOriginal ? "读试句" : "读原句"}</button></>}
      {before && after && <section className="trial-meter" aria-label="对全诗的影响">
        <h3>对全诗的影响</h3>
        {before.inferredRhymeGroup !== after.inferredRhymeGroup && (
          <p>推断韵部由{before.inferredRhymeGroup ?? "未确定"}变为{after.inferredRhymeGroup ?? "未确定"}。</p>
        )}
        {newIssues.length === 0 && resolvedIssues.length === 0 && <p>格律提示没有增减。</p>}
        {newIssues.length > 0 && <ul aria-label="新增格律提示">
          {newIssues.map((issue, issueIndex) => <li key={issueIndex}>
            {issue.lineIndex === undefined ? "新增" : `第 ${issue.lineIndex + 1} 句新增`} · {issue.message}
          </li>)}
        </ul>}
        {affectedLines.map((target) => (
          <button key={target} type="button" className="text-action"
            disabled={busy || failed || status === "正在保存…"}
            onClick={() => {
              if (pending.current) return;
              dialog.current?.close();
              focus(target);
            }}>去第 {target + 1} 句</button>
        ))}
        {resolvedIssues.length > 0 && <details>
          <summary>消除的提示 · {resolvedIssues.length}</summary>
          <ul>{resolvedIssues.map((issue, issueIndex) => <li key={issueIndex}>{issue.message}</li>)}</ul>
        </details>}
      </section>}
      {stale && <label>重新定位到<select value={index} onChange={e => { setIndex(Number(e.target.value)); setConfirmed(false); }}>
        {project.lines.map((l,i) => <option key={l.id} value={i}>第 {i+1} 句 {l.text}</option>)}</select>
        <input type="checkbox" checked={confirmed} onChange={e => setConfirmed(e.target.checked)} />我已核对当前原句</label>}
      <div className="trial-actions"><button type="button" disabled={busy || failed || !line} onClick={() => choose(blank(index),index)}>再试一句</button>
      <button type="button" className="primary-action" disabled={busy || failed || !current.text || (!!stale && !confirmed) || !line} onClick={async () => {
        setBusy(true);
        try {
          const rows = await refresh();
          if (editingBase.current && !rows.some(row => row.id === current.id && JSON.stringify(row) === JSON.stringify(editingBase.current))) {
            setStatus("这条备选已在另一窗口修改或删除，请重新选择。");
            return;
          }
          const next = adoptAlternative(project, current, index, confirmed);
          if (next !== project) await adopt(next);
          await refresh(); dialog.current?.close(); focus(index);
        } catch (e) { setStatus(e instanceof Error ? e.message : "采用失败。"); } finally { setBusy(false); }
      }}>用这一句</button>
      {line && persisted.current.has(current.id) && <button type="button" disabled={busy || failed} onClick={async () => {
        setBusy(true);
        try { await repository.deleteAlternative?.(project.id,current); await refresh(); choose(blank(index),index); }
        catch { setStatus("删除失败，请重新打开查看最新版本。"); } finally { setBusy(false); }
      }}>删除此备选</button>}</div>
    </>}
    {status && <p role="status">{status}</p>}
    {failed && current && <><button type="button" onClick={() => save(current)}>重试保存</button>
    <button type="button" onClick={() => { setFailed(false); dialog.current?.close(); }}>放弃未存修改并关闭</button></>}
    </div>}
    </div>
    {mode === "read" && status && <p role="status">{status}</p>}
  </dialog>;
});
