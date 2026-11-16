import { useParams } from "react-router-dom";

export function WorkspacePage() {
  const { id = "" } = useParams();

  return (
    <section className="page-stack" aria-labelledby="workspace-title">
      <p className="eyebrow">桌面创作工作台</p>
      <h1 id="workspace-title">创作工作台</h1>
      <p>项目 ID：{id}</p>
      <div className="editor-placeholder" aria-label="诗句编辑区">
        <p>诗句网格将在后续任务接入。</p>
      </div>
    </section>
  );
}
