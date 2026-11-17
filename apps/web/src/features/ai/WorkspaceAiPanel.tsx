import { useState } from "react";

import type { PoemProject } from "@zhuoju/poetry-core";

import { LineSourceInspector } from "../editor/LineSourceInspector.js";
import { CandidatePanel } from "./CandidatePanel.js";
import type {
  CandidateItem,
  CandidateValidationRequest
} from "./candidateValidation.js";
import { CritiquePanel, type CritiqueReport } from "./CritiquePanel.js";
import {
  DraftComparePanel,
  type DraftLineAdoption,
  type DraftVariant
} from "./DraftComparePanel.js";
import { projectSessionPreferences } from "./sessionPreference.js";

export interface AiAdoptionRequest {
  lineIndex: number;
  text: string;
  mode: "adopt" | "rewrite";
  provider: string;
  model: string;
}

interface WorkspaceAiPanelProps {
  project: PoemProject;
  onAdopt: (request: AiAdoptionRequest) => void;
  fetchImpl?: typeof fetch;
}

interface CandidateResponse {
  candidates: CandidateItem[];
}

interface DraftResponse {
  variants: DraftVariant[];
}

export function WorkspaceAiPanel({
  project,
  onAdopt,
  fetchImpl = fetch
}: WorkspaceAiPanelProps) {
  const [apiKey, setApiKey] = useState("");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [candidates, setCandidates] = useState<CandidateItem[]>([]);
  const [drafts, setDrafts] = useState<DraftVariant[]>([]);
  const [critique, setCritique] = useState<CritiqueReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const targetLineIndex = 0;
  const targetLine = project.lines[targetLineIndex];
  const expectedLength = targetLine?.tonePattern.length ?? 7;
  const validationRequest: CandidateValidationRequest = {
    level: "line",
    expectedLength,
    currentText: targetLine?.text ?? "",
    locks: targetLine?.locks ?? [],
    mustInclude: project.brief.mustInclude,
    forbidden: project.brief.forbidden
  };

  async function request<T>(
    path: string,
    body: Record<string, unknown>
  ): Promise<T> {
    const response = await fetchImpl(path, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Model-Key": apiKey
      },
      body: JSON.stringify({
        ...body,
        providerName: "custom",
        baseUrl,
        model
      })
    });
    if (!response.ok) {
      let message = `AI 请求失败（${response.status}）。`;
      try {
        const payload = (await response.json()) as {
          error?: {
            message?: string;
          };
        };
        if (payload.error?.message?.trim()) {
          message = payload.error.message;
        }
      } catch {
        // Non-JSON errors keep the status-only fallback.
      }
      throw new Error(message);
    }
    const payload = (await response.json()) as { data: T };
    return payload.data;
  }

  async function runAction(action: () => Promise<void>): Promise<void> {
    if (!apiKey || !project.form || !targetLine) {
      setError("请填写当前页面的模型 Key，并确认诗体。");
      return;
    }
    if (!baseUrl.trim() || !model.trim()) {
      setError("请填写真实的 Base URL 和模型名称。");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      await action();
    } catch (requestError) {
      setError(requestError instanceof Error ? requestError.message : "AI 请求失败。");
    } finally {
      setApiKey("");
      setLoading(false);
    }
  }

  async function requestCandidates(): Promise<void> {
    await runAction(async () => {
      const data = await request<CandidateResponse>("/v1/assist/candidates", {
        level: "line",
        form: project.form!.type,
        lineIndex: targetLineIndex,
        currentText: targetLine!.text,
        neighboringLines: project.lines
          .filter((_, index) => index !== targetLineIndex)
          .map((line) => line.text),
        locks: targetLine!.locks,
        mustInclude: project.brief.mustInclude,
        forbidden: project.brief.forbidden,
        selectedEvidenceIds: project.sourcesUsed.map((source) => source.id),
        allowMaterialExpansion: false
      });
      setCandidates(data.candidates);
    });
  }

  function rejectDirection(candidate: CandidateItem): void {
    projectSessionPreferences.reject(project.id, candidate.route);
    setCandidates((current) => [...current]);
  }

  async function requestDrafts(): Promise<void> {
    await runAction(async () => {
      const data = await request<DraftResponse>("/v1/assist/drafts", {
        form: project.form!.type,
        currentLines: project.lines.map((line) => line.text),
        locks: project.lines.flatMap((line, lineIndex) =>
          line.locks.map((lock) => ({ ...lock, lineIndex }))
        ),
        mustInclude: project.brief.mustInclude,
        forbidden: project.brief.forbidden,
        selectedEvidenceIds: project.sourcesUsed.map((source) => source.id),
        allowMaterialExpansion: false
      });
      setDrafts(data.variants);
    });
  }

  async function requestCritique(): Promise<void> {
    await runAction(async () => {
      const data = await request<CritiqueReport>("/v1/assist/critique", {
        lines: project.lines.map((line) => line.text),
        selectedEvidenceIds: project.sourcesUsed.map((source) => source.id)
      });
      setCritique(data);
    });
  }

  function adoptDraft(adoption: DraftLineAdoption): void {
    onAdopt({
      lineIndex: adoption.lineIndex,
      text: adoption.text,
      mode: "adopt",
      provider: "custom",
      model
    });
  }

  return (
    <aside className="workspace-ai-panel" aria-label="AI 辅助">
      <h2>材料与 AI</h2>
      <p>所有 AI 动作只在点击后发送，失败不会改变诗稿。</p>
      <div className="ai-config">
        <label>
          Base URL
          <input
            placeholder="https://api.deepseek.com"
            value={baseUrl}
            onChange={(event) => setBaseUrl(event.target.value)}
          />
        </label>
        <label>
          模型
          <input
            placeholder="例如 deepseek-flash"
            value={model}
            onChange={(event) => setModel(event.target.value)}
          />
        </label>
        <label>
          AI API Key
          <input
            autoComplete="off"
            type="password"
            value={apiKey}
            onChange={(event) => setApiKey(event.target.value)}
          />
        </label>
      </div>
      <div className="ai-actions">
        <button
          className="secondary-action button-reset"
          disabled={loading}
          onClick={() => void requestCandidates()}
          type="button"
        >
          请求局部候选
        </button>
        <button
          className="secondary-action button-reset"
          disabled={loading}
          onClick={() => void requestDrafts()}
          type="button"
        >
          生成三份初稿
        </button>
        <button
          className="secondary-action button-reset"
          disabled={loading}
          onClick={() => void requestCritique()}
          type="button"
        >
          整体鉴赏
        </button>
      </div>
      {error ? <p role="alert">{error}</p> : null}

      <LineSourceInspector project={project} lineIndex={targetLineIndex} />
      {candidates.length > 0 ? (
        <CandidatePanel
          request={validationRequest}
          candidates={projectSessionPreferences
            .rank(
              project.id,
              candidates.map((candidate) => ({
                ...candidate,
                tags: [candidate.route]
              }))
            )
            .map((candidate) => ({
              text: candidate.text,
              route: candidate.route,
              reason: candidate.reason,
              constraintState: candidate.constraintState,
              evidenceIds: candidate.evidenceIds,
              isAiAssociation: candidate.isAiAssociation
            }))}
          onRejectDirection={rejectDirection}
          onAdopt={(candidate) =>
            onAdopt({
              lineIndex: targetLineIndex,
              text: candidate.text,
              mode: "adopt",
              provider: "custom",
              model
            })
          }
        />
      ) : null}
      {drafts.length > 0 ? (
        <DraftComparePanel variants={drafts} onAdoptLine={adoptDraft} />
      ) : null}
      {critique ? <CritiquePanel report={critique} /> : null}
    </aside>
  );
}
