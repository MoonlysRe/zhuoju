export function LibraryPage() {
  return (
    <section className="page-stack" aria-labelledby="library-title">
      <p className="eyebrow">本地材料与出处</p>
      <h1 id="library-title">资料库</h1>
      <p>诗库、韵书与典故材料将在离线数据包接入后显示。</p>
      <div className="empty-state">
        <h2>暂未加载资料</h2>
        <p>资料状态始终以文字标签显示，颜色只作辅助。</p>
      </div>
    </section>
  );
}
