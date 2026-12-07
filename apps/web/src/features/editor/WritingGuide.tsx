import { useState } from "react";
import type { PoemProject } from "@zhuoju/poetry-core";
import { openingQuestion } from "../brief/creationContext";
import { DraftPaste } from "./DraftPaste";
import type { LineTextChange } from "./PoemGrid";
import { guideSteps, openingModes, type GuideProgress } from "./writingGuideState";

interface WritingGuideProps {
  project: PoemProject;
  progress: GuideProgress;
  loading: boolean;
  error?: string | null;
  onProgress: (progress: GuideProgress) => void;
  onAsk: (questionId: string, text: string) => Promise<boolean>;
  onSaveThought: (questionId: string, text: string) => void;
  onAnswer: (questionId: string, answer: string | null) => void;
  onImport: (changes: LineTextChange[]) => void;
  onTrial: (index: number) => void;
  onRead: () => void;
  onAi: () => void;
}

export function WritingGuide({
  project, progress, loading, error, onProgress, onAsk, onSaveThought, onAnswer, onImport, onTrial, onRead, onAi
}: WritingGuideProps) {
  const starter = project.creationContext?.questions.find((item) => item.prompt === openingQuestion);
  const pending = project.creationContext?.questions.find((item) => item.origin === "ai" && item.status === "pending");
  const [thought, setThought] = useState(starter?.answer ?? "");
  const [answer, setAnswer] = useState("");
  const mode = openingModes.find((item) => item.id === progress.mode)!;
  const lastWritten = project.lines.reduce((last, line, index) => line.text.trim() ? index : last, -1);
  const { step, collapsed } = progress;

  function move(next: number): void {
    onProgress({ ...progress, step: next });
  }

  function saveThought(): void {
    if (starter && thought.trim() && thought.trim() !== starter.answer) onSaveThought(starter.id, thought);
  }

  function answerFollowUp(value: string | null): void {
    if (pending) onAnswer(pending.id, value);
    setAnswer("");
  }

  return (
    <section className="writing-guide" aria-label="创作引导">
      <header className="writing-guide-header">
        <strong>创作引导 <span>· {mode.label}</span></strong>
        <button type="button" className="text-action" aria-controls="writing-guide-body" aria-expanded={!collapsed}
          onClick={() => {
            if (!collapsed && step === 0) saveThought();
            onProgress({ ...progress, collapsed: !collapsed });
          }}>{collapsed ? "继续引导" : "收起引导"}</button>
      </header>
      <div id="writing-guide-body" hidden={collapsed}>
        <ol className="writing-guide-steps" aria-label="创作步骤">
          {guideSteps.map((label, index) => <li key={label} aria-current={index === step ? "step" : undefined}>{label}</li>)}
        </ol>
        {step === 0 && (
          <>
            {progress.mode === "draft" && <DraftPaste initiallyOpen project={project} onImport={onImport} />}
            <label>
              {mode.question}
              <textarea rows={2} placeholder="写几个字就可以" value={thought}
                onChange={(event) => setThought(event.target.value)} />
            </label>
            <div className="writing-guide-actions">
              <button type="button" className="primary-action button-reset" disabled={!starter || !thought.trim() || loading}
                onClick={() => {
                  if (!starter || !thought.trim()) return;
                  void onAsk(starter.id, thought);
                  move(1);
                }}>下一步</button>
              <button type="button" className="text-action" onClick={() => { saveThought(); move(1); }}>跳过这一步</button>
            </div>
          </>
        )}
        {step === 1 && (
          <>
            {loading ? <p role="status">正在想一个贴着题意的问题。你可以先写诗句。</p> : pending ? (
              <>
                <h2>{pending.prompt}</h2>
                <div className="writing-guide-actions">
                  {pending.options.map((option) => <button key={option} type="button" className="secondary-action button-reset"
                    onClick={() => answerFollowUp(option)}>{option}</button>)}
                </div>
                <label>自己的回答<input value={answer} onChange={(event) => setAnswer(event.target.value)} /></label>
                {answer.trim() && <button type="button" className="text-action" onClick={() => answerFollowUp(answer)}>保存回答</button>}
              </>
            ) : <h2>{lastWritten < 0 ? "先写一个你能看见或听见的细节。" : "下一句想接着写眼前的细节，还是换到另一个时刻？"}</h2>}
            {error && !pending && <p role="status">AI 暂时无法追问。可以按眼前的提示继续写。</p>}
            <div className="writing-guide-actions">
              <button type="button" className="secondary-action button-reset" onClick={() => move(0)}>上一步</button>
              <button type="button" className="primary-action button-reset" onClick={() => move(2)}>下一步</button>
              <button type="button" className="text-action" onClick={() => { answerFollowUp(null); move(2); }}>跳过这一步</button>
            </div>
          </>
        )}
        {step === 2 && (
          <>
            <h2>回看你想写的意思，哪一句还值得再试一种写法？</h2>
            <div className="writing-guide-actions">
              <button type="button" className="secondary-action button-reset" onClick={() => move(1)}>上一步</button>
              <button type="button" className="secondary-action button-reset" onClick={onAi}>AI 助手</button>
              {lastWritten >= 0 && <button type="button" className="secondary-action button-reset"
                onClick={() => onTrial(lastWritten)}>试写第 {lastWritten + 1} 句</button>}
              <button type="button" className="secondary-action button-reset" onClick={onRead}>回读诗稿</button>
            </div>
          </>
        )}
      </div>
    </section>
  );
}
