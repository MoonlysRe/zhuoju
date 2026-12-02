import type { CreationInterpretation } from "@zhuoju/poetry-core";

const statusLabels: Record<CreationInterpretation["status"], string> = {
  saved: "仅保存",
  pending: "更新中",
  applied: "已应用",
  failed: "更新失败",
  cancelled: "已取消"
};

const targetLabels = {
  directions: "方向路线",
  questions: "递进问题",
  skeleton: "写作骨架"
} as const;

export function InterpretationHistory({
  interpretations = []
}: {
  interpretations?: CreationInterpretation[] | undefined;
}) {
  if (interpretations.length === 0) {
    return null;
  }
  return (
    <details className="context-interpretation-history">
      <summary>
        补充理解记录
        <small>{interpretations.length} 条</small>
      </summary>
      <ol>
        {[...interpretations].reverse().map((interpretation) => (
          <li key={interpretation.id}>
            <p>{interpretation.text}</p>
            <div>
              <time dateTime={interpretation.createdAt}>
                {new Date(interpretation.createdAt).toLocaleString("zh-CN")}
              </time>
              <span>{statusLabels[interpretation.status]}</span>
            </div>
            {interpretation.updateTargets.length > 0 ? (
              <small>
                请求更新：
                {interpretation.updateTargets
                  .map((target) => targetLabels[target])
                  .join("、")}
              </small>
            ) : null}
            {interpretation.error ? (
              <p className="context-interpretation-error">
                {interpretation.error}
              </p>
            ) : null}
          </li>
        ))}
      </ol>
    </details>
  );
}
