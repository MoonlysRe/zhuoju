import { useMemo, useState } from "react";

import { AllusionSearchEngine } from "../../workers/allusionSearchEngine.js";
import { AllusionCard } from "./AllusionCard.js";
import type {
  AllusionCatalogRecord,
  AllusionDetail
} from "./allusionTypes.js";

interface AllusionSearchPanelProps {
  records: AllusionCatalogRecord[];
  initialQuery?: string;
  loadDetails?: (id: string) => Promise<AllusionDetail>;
  onAddAllusion?: (allusion: AllusionCatalogRecord) => void;
}

const PAGE_SIZE = 50;

export function AllusionSearchPanel({
  records,
  initialQuery = "",
  loadDetails,
  onAddAllusion
}: AllusionSearchPanelProps) {
  const [q, setQ] = useState(initialQuery);
  const [limit, setLimit] = useState(PAGE_SIZE);
  const engine = useMemo(() => {
    const next = new AllusionSearchEngine();
    next.load(records);
    return next;
  }, [records]);
  const page = engine.search({
    q,
    filters: {},
    limit,
    offset: 0
  });
  const verified = page.results.filter(
    (record) => record.status === "verified"
  );
  const candidates = page.results.filter(
    (record) => record.status === "candidate"
  );
  const associations = page.results.filter(
    (record) => record.status === "ai_association"
  );

  return (
    <section className="allusion-search-panel" aria-labelledby="allusion-search-title">
      <div className="local-search-heading">
        <div>
          <p className="eyebrow">有出处的创作材料</p>
          <h2 id="allusion-search-title">典故资料</h2>
        </div>
        <p role="status">显示 {page.results.length} / 共 {page.total} 条</p>
      </div>
      <label>
        检索典故
        <input
          value={q}
          onChange={(event) => {
            setQ(event.target.value);
            setLimit(PAGE_SIZE);
          }}
        />
      </label>

      {verified.length > 0 ? (
        <section aria-labelledby="verified-allusions-title">
          <h3 id="verified-allusions-title">正式典故</h3>
          <div className="material-grid">
            {verified.map((record) => (
              <AllusionCard
                allusion={record}
                key={record.id}
                {...(loadDetails ? { loadDetails } : {})}
                {...(onAddAllusion ? { onAdd: onAddAllusion } : {})}
              />
            ))}
          </div>
        </section>
      ) : null}

      {candidates.length > 0 ? (
        <section aria-labelledby="candidate-allusions-title">
          <h3 id="candidate-allusions-title">待核实线索</h3>
          <div className="material-grid">
            {candidates.map((record) => (
              <AllusionCard
                allusion={record}
                key={record.id}
                {...(loadDetails ? { loadDetails } : {})}
                {...(onAddAllusion ? { onAdd: onAddAllusion } : {})}
              />
            ))}
          </div>
        </section>
      ) : null}

      {associations.length > 0 ? (
        <section aria-labelledby="association-allusions-title">
          <h3 id="association-allusions-title">AI 联想</h3>
          <div className="material-grid">
            {associations.map((record) => (
              <AllusionCard allusion={record} key={record.id} />
            ))}
          </div>
        </section>
      ) : null}

      {page.results.length === 0 ? (
        <p className="search-idle">没有找到符合当前条件的典故。</p>
      ) : null}
      {page.results.length < page.total ? (
        <button
          className="secondary-action button-reset"
          onClick={() => setLimit((current) => current + PAGE_SIZE)}
          type="button"
        >
          继续加载
        </button>
      ) : null}
    </section>
  );
}
