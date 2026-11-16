import { useEffect, useRef, useState } from "react";

import type { SearchMaterial, SearchWorkerResponse } from "../../workers/search.types.js";
import { MaterialCard } from "./MaterialCard.js";

interface LocalSearchPanelProps {
  materials: SearchMaterial[];
  currentProjectId?: string | undefined;
  onAddMaterial?: ((material: SearchMaterial) => void) | undefined;
}

export function LocalSearchPanel({
  materials,
  currentProjectId,
  onAddMaterial
}: LocalSearchPanelProps) {
  const workerRef = useRef<Worker | null>(null);
  const requestId = useRef(0);
  const [q, setQ] = useState("");
  const [dynasty, setDynasty] = useState("");
  const [author, setAuthor] = useState("");
  const [lineLength, setLineLength] = useState<"" | "5" | "7">("");
  const [results, setResults] = useState<SearchMaterial[]>([]);
  const [state, setState] = useState("正在准备本地索引…");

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
          event.data.count > 0
            ? `已加载 ${event.data.count} 条本地材料。`
            : "正式离线数据包尚未导入。"
        );
      } else if (
        event.data.type === "RESULTS" &&
        event.data.requestId === requestId.current
      ) {
        setResults(event.data.results);
        setState(
          event.data.results.length > 0
            ? `找到 ${event.data.results.length} 条材料。`
            : "没有找到符合当前条件的材料。"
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
    const id = requestId.current + 1;
    requestId.current = id;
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
        limit: 20
      }
    });
  }, [q, dynasty, author, lineLength, materials]);

  return (
    <section className="local-search-panel" aria-labelledby="local-search-title">
      <div className="local-search-heading">
        <div>
          <p className="eyebrow">Web Worker 离线搜索</p>
          <h2 id="local-search-title">检索本地材料</h2>
        </div>
        <p role="status">{state}</p>
      </div>

      <div className="search-fields">
        <label>
          关键词
          <input value={q} onChange={(event) => setQ(event.target.value)} />
        </label>
        <label>
          朝代
          <input value={dynasty} onChange={(event) => setDynasty(event.target.value)} />
        </label>
        <label>
          作者
          <input value={author} onChange={(event) => setAuthor(event.target.value)} />
        </label>
        <label>
          字长
          <select
            value={lineLength}
            onChange={(event) => setLineLength(event.target.value as "" | "5" | "7")}
          >
            <option value="">全部</option>
            <option value="5">五言</option>
            <option value="7">七言</option>
          </select>
        </label>
      </div>

      <div className="material-grid">
        {results.map((result) => (
          <MaterialCard
            key={result.id}
            material={result}
            currentProjectId={currentProjectId}
            onAdd={onAddMaterial}
          />
        ))}
      </div>
    </section>
  );
}
