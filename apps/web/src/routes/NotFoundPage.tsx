import { Link } from "react-router-dom";

export function NotFoundPage() {
  return (
    <section className="page-stack" aria-labelledby="not-found-title">
      <p className="eyebrow">404</p>
      <h1 id="not-found-title">页面未找到</h1>
      <p>这个地址不存在，或对应草稿已被删除。</p>
      <Link className="secondary-action" to="/">
        返回创作首页
      </Link>
    </section>
  );
}
