import { Link } from "react-router-dom";

export function HomePage() {
  return (
    <section className="page-stack" aria-labelledby="home-title">
      <p className="eyebrow">中国古典诗词创作工作台</p>
      <h1 id="home-title">琢句</h1>
      <p className="lead">
        先写下题意、场景、情绪或已经想到的一句。系统会帮你整理约束，但所有有文学意义的取舍都由你完成。
      </p>
      <div className="home-actions">
        <Link className="primary-action" to="/workspace/demo">
          开始一首草稿
        </Link>
        <Link className="secondary-action" to="/library">
          浏览本地资料
        </Link>
      </div>
      <section className="empty-state" aria-labelledby="continue-title">
        <h2 id="continue-title">继续本地草稿</h2>
        <p>尚无草稿。首次写作无需账号，内容只保存在当前浏览器。</p>
      </section>
    </section>
  );
}
