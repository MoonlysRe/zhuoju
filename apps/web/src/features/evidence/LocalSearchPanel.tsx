import { useEffect, useRef, useState } from "react";

import type { SearchMaterial, SearchWorkerResponse } from "../../workers/search.types.js";
import { MaterialCard } from "./MaterialCard.js";
import { poetrySearchSuggestions } from "./libraryNavigation.js";

interface LocalSearchPanelProps {
  materials: SearchMaterial[];
  currentProject?: { id: string; title: string } | null | undefined;
  onAddMaterial?: ((material: SearchMaterial) => void) | undefined;
}

const PAGE_SIZE = 20;
const NO_RESULTS = "没有找到符合当前条件的材料。";

function hasSearchCriteria(
  query: string,
  dynasty: string,
  author: string,
  lineLength: string
): boolean {
  return Boolean(
    query.trim() || dynasty.trim() || author.trim() || lineLength
  );
}

export function LocalSearchPanel({
  materials,
  currentProject,
  onAddMaterial
}: LocalSearchPanelProps) {
  const workerRef = useRef<Worker | null>(null);
  const requestId = useRef(0);
  const resultsRef = useRef<SearchMaterial[]>([]);
  const requestOffsetRef = useRef(0);
  const [q, setQ] = useState("");
  const [dynasty, setDynasty] = useState("");
  const [author, setAuthor] = useState("");
  const [lineLength, setLineLength] = useState<"" | "5" | "7">("");
  const [browseSamples, setBrowseSamples] = useState(0);
  const [results, setResults] = useState<SearchMaterial[]>([]);
  const [total, setTotal] = useState(0);
  const [loadMore, setLoadMore] = useState(0);
  const [state, setState] = useState("正在准备本地索引…");
  const hasCriteriaRef = useRef(false);
  const browseRequestRef = useRef(false);
  hasCriteriaRef.current = hasSearchCriteria(q, dynasty, author, lineLength);

  useEffect(() => {
    if (typeof Worker === "undefined") {
      setState("当前测试环境没有 Web Worker；正式浏览器会启用本地索引。");
      return;
    }
    const worker = new Worker(new URL("../../workers/search.worker.ts", import.meta.url), {
      type: "module"
    });
    workerRef.current = worker;
    worker.onmessage = (event: MessageEvent<SearchWorkerResponse>) => {
      if (event.data.type === "LOADED") {
        setState(
          !hasCriteriaRef.current && !browseRequestRef.current
            ? "本地索引已加载，等待检索。"
            : event.data.count > 0
              ? `已加载 ${event.data.count} 条本地材料。`
              : "正式离线数据包尚未导入。"
        );
      } else if (
        event.data.type === "RESULTS" &&
        event.data.requestId === requestId.current
      ) {
        const nextResults =
          requestOffsetRef.current === 0
            ? event.data.results
            : [
                ...resultsRef.current,
                ...event.data.results.filter(
                  (result) =>
                    !resultsRef.current.some(
                      (existingResult) => existingResult.id === result.id
                    )
                )
              ];
        resultsRef.current = nextResults;
        setResults(nextResults);
        setTotal(event.data.total);
        setState(
          browseRequestRef.current
            ? `固定顺序样例 ${nextResults.length} 条。`
            : event.data.total > 0
              ? `显示 ${nextResults.length} / 共 ${event.data.total} 条`
              : NO_RESULTS
        );
      } else if (event.data.type === "ERROR") {
        setState(event.data.message);
      }
    };

    return () => {
      worker.postMessage({ type: "CLEAR" });
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  useEffect(() => {
    workerRef.current?.postMessage({ type: "LOAD_PACK", materials });
  }, [materials]);

  useEffect(() => {
    const worker = workerRef.current;
    if (!worker) {
      return;
    }
    const hasCriteria = hasSearchCriteria(q, dynasty, author, lineLength);
    if (!hasCriteria && browseSamples === 0) {
      requestId.current += 1;
      browseRequestRef.current = false;
      resultsRef.current = [];
      setResults([]);
      setTotal(0);
      setState("本地索引已加载，等待检索。");
      return;
    }
    browseRequestRef.current = !hasCriteria;
    const id = requestId.current + 1;
    requestId.current = id;
    requestOffsetRef.current = loadMore;
    worker.postMessage({
      type: "SEARCH",
      requestId: id,
      query: {
        q,
        filters: {
          dynasty: dynasty || undefined,
          author: author || undefined,
          lineLength: lineLength ? (Number(lineLength) as 5 | 7) : undefined
        },
        limit: PAGE_SIZE,
        offset: loadMore
      }
    });
  }, [q, dynasty, author, lineLength, materials, browseSamples, loadMore]);

  const suggestions = state === NO_RESULTS ? poetrySearchSuggestions(q) : [];
  return (
    <section className="local-search-panel" aria-labelledby="local-search-title">
      <div className="local-search-heading">
          <h2 id="local-search-title">检索本地材料</h2>
        <p role="status">{state}</p>
      </div>

      <div className="search-fields">
        <label>
          关键词
          <input
            value={q}
            onChange={(event) => {
              setLoadMore(0);
              setQ(event.target.value);
            }}
          />
        </label>
        <label>
          朝代
          <input
            value={dynasty}
            onChange={(event) => {
              setLoadMore(0);
              setDynasty(event.target.value);
            }}
          />
        </label>
        <label>
          作者
          <input
            value={author}
            onChange={(event) => {
              setLoadMore(0);
              setAuthor(event.target.value);
            }}
          />
        </label>
        <label>
          字长
          <select
            value={lineLength}
            onChange={(event) => {
              setLoadMore(0);
              setLineLength(event.target.value as "" | "5" | "7");
            }}
          >
            <option value="">全部</option>
            <option value="5">五言</option>
            <option value="7">七言</option>
          </select>
        </label>
      </div>

      {state === NO_RESULTS && q.trim() && (
        <div className="search-retry">
          <p>试着只搜一个景物或关键词。</p>
          {suggestions.map((term) => (
            <button type="button" className="secondary-action button-reset" key={term}
              onClick={() => {
                setLoadMore(0);
                setState("正在检索…");
                setQ(term);
              }}>试搜“{term}”</button>
          ))}
        </div>
      )}
      <div className="material-grid">
        {results.map((result) => (
          <MaterialCard
            key={result.id}
            material={result}
            targetProjectTitle={currentProject?.title}
            onAdd={onAddMaterial}
          />
        ))}
      </div>
      {!browseRequestRef.current && results.length < total ? (
        <button
          className="secondary-action button-reset"
          onClick={() => setLoadMore(results.length)}
          type="button"
        >
          继续加载 {PAGE_SIZE} 条
        </button>
      ) : null}
      {results.length === 0 &&
      !hasSearchCriteria(q, dynasty, author, lineLength) ? (
        <div className="search-idle">
          <p>输入关键词，或点击“浏览样例”查看已安装的本地语句。</p>
          <button
            className="secondary-action button-reset"
            onClick={() => {
              setLoadMore(0);
              setBrowseSamples((value) => value + 1);
            }}
            type="button"
          >
            浏览样例
          </button>
        </div>
      ) : null}
    </section>
  );
}
