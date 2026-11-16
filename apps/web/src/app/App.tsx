import { POETRY_CORE_VERSION } from "@zhuoju/poetry-core";

export function App() {
  return (
    <main>
      <h1>琢句</h1>
      <p>本地优先的中国古典诗词创作工作台。</p>
      <p>创作核心版本：{POETRY_CORE_VERSION}</p>
    </main>
  );
}
