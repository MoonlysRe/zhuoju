import { useState } from "react";

import type { CreationContext } from "@zhuoju/poetry-core";

import { openingQuestion } from "../brief/creationContext";

interface StartingPromptProps {
  context: CreationContext;
  empty: boolean;
  hidden?: boolean;
  loading: boolean;
  error?: string | null;
  onAnswer: (questionId: string, answer: string | null) => void;
  onSaveThought: (questionId: string, thought: string) => void;
  onAsk: (questionId: string, thought: string) => Promise<boolean>;
  onCancel: () => void;
  onWrite: () => void;
}

export function StartingPrompt({
  context, empty, hidden, loading, error, onAnswer, onSaveThought, onAsk, onCancel, onWrite
}: StartingPromptProps) {
  const starter = context.questions.find((item) => item.prompt === openingQuestion);
  const aiQuestions = context.questions.filter((item) => item.round !== 1);
  const pending = starter && aiQuestions.find((item) => item.status === "pending");
  const [thought, setThought] = useState(starter?.answer ?? "");
  const [answer, setAnswer] = useState("");

  if (!starter || (!pending && !loading &&
    (!empty || starter.status === "skipped" || aiQuestions.length > 0))) {
    return null;
  }

  function respond(questionId: string, value: string | null): void {
    onAnswer(questionId, value);
    setAnswer("");
  }

  return (
    <section className="starting-prompt" aria-label="起笔提示" hidden={hidden}>
      {pending ? (
        <>
          <h2>{pending.prompt}</h2>
          <div className="starting-options">
            {pending.options.map((option) => (
              <button key={option} type="button" className="secondary-action button-reset"
                onClick={() => respond(pending.id, option)}>{option}</button>
            ))}
          </div>
          <label>
            自己说一句
            <input value={answer} onChange={(event) => setAnswer(event.target.value)} />
          </label>
          <div className="starting-options">
            <button type="button" className="secondary-action button-reset" disabled={!answer.trim()}
              onClick={() => respond(pending.id, answer)}>保存回答</button>
            <button type="button" className="text-action" onClick={() => respond(pending.id, null)}>跳过这一问</button>
            <button type="button" className="text-action" onClick={onWrite}>去写正文</button>
          </div>
        </>
      ) : (
        <>
          <label>
            {openingQuestion}
            <input value={thought} placeholder="可以先记一句白话"
              onChange={(event) => setThought(event.target.value)} />
          </label>
          <div className="starting-options">
            <button type="button" className="secondary-action button-reset" disabled={!thought.trim() || loading}
              onClick={() => void onAsk(starter.id, thought)}>帮我理理思路</button>
            <button type="button" className="text-action" disabled={!thought.trim() || loading || thought.trim() === starter.answer}
              onClick={() => onSaveThought(starter.id, thought)}>保存题意</button>
            <button type="button" className="text-action"
              onClick={() => {
                if (thought.trim()) onSaveThought(starter.id, thought);
                else if (starter.status === "pending") onAnswer(starter.id, null);
                onWrite();
              }}>直接写第一句</button>
            {loading && <button type="button" className="text-action" onClick={onCancel}>取消追问</button>}
          </div>
        </>
      )}
      {loading && <p role="status">正在整理问题，仍可继续写。</p>}
      {error && !pending && empty && (
        <>
          <p role="status">先写你看到或听到的一个细节。</p>
          <details>
            <summary>查看整理失败的原因</summary>
            <p>{error}</p>
          </details>
        </>
      )}
      {error && (pending || !empty) && <p role="status">{error}</p>}
    </section>
  );
}
