import { useEffect, useState } from "react";
import { useParams } from "react-router-dom";

import type { PoemProject } from "@zhuoju/poetry-core";

import { ReadOnlyPoem } from "../features/editor/ReadOnlyPoem";
import { useProjectRepository } from "../lib/db/ProjectRepositoryContext";

export function ReadOnlyPage() {
  const { id = "" } = useParams();
  const repository = useProjectRepository();
  const [project, setProject] = useState<PoemProject | null>(null);
  const [state, setState] = useState<"loading" | "ready" | "missing" | "error">(
    "loading"
  );

  useEffect(() => {
    let active = true;
    setState("loading");
    repository
      .getProject(id)
      .then((loaded) => {
        if (!active) {
          return;
        }
        setProject(loaded);
        setState(loaded ? "ready" : "missing");
      })
      .catch(() => {
        if (active) {
          setState("error");
        }
      });
    return () => {
      active = false;
    };
  }, [id, repository]);

  return (
    <section className="page-stack readonly-page" aria-labelledby="readonly-title">
      <p className="eyebrow">浏览模式</p>
      <h1 id="readonly-title">只读查看</h1>
      <div className="notice" role="status">
        低于 960 像素时不能在此宽度编辑。请使用桌面浏览器完成写作。
      </div>
      {state === "loading" ? <p role="status">正在读取本地草稿…</p> : null}
      {state === "missing" ? (
        <p role="alert">本地没有找到这份草稿。当前存储没有被清空。</p>
      ) : null}
      {state === "error" ? (
        <p role="alert">草稿读取失败。请稍后重试。</p>
      ) : null}
      {state === "ready" && project ? <ReadOnlyPoem project={project} /> : null}
    </section>
  );
}
