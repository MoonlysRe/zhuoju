import { LocalSearchPanel } from "../features/evidence/LocalSearchPanel";
import { WebEvidenceDialog } from "../features/evidence/WebEvidenceDialog";

export function LibraryPage() {
  return (
    <section className="page-stack" aria-labelledby="library-title">
      <p className="eyebrow">本地材料与出处</p>
      <h1 id="library-title">资料库</h1>
      <p>诗库、韵书与典故材料将在离线数据包接入后显示。</p>
      <LocalSearchPanel materials={[]} />
      <WebEvidenceDialog />
      <p className="notice">
        正式离线数据包仍被数据来源与核验任务阻塞。搜索组件已可用，不用占位典故冒充正式材料。
      </p>
    </section>
  );
}
