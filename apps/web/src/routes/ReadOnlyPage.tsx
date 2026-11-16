import { useParams } from "react-router-dom";

export function ReadOnlyPage() {
  const { id = "" } = useParams();

  return (
    <section className="page-stack readonly-page" aria-labelledby="readonly-title">
      <p className="eyebrow">浏览模式</p>
      <h1 id="readonly-title">只读查看</h1>
      <p>项目 ID：{id}</p>
      <div className="notice" role="status">
        低于 960 像素时不能在此宽度编辑。请使用桌面浏览器完成写作。
      </div>
    </section>
  );
}
