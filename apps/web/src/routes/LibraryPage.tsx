import { useEffect, useState } from "react";

import type { PoemProject } from "@zhuoju/poetry-core";

import { LocalSearchPanel } from "../features/evidence/LocalSearchPanel";
import {
  addLibraryMaterialToProject,
  LAST_PROJECT_ID_KEY
} from "../features/evidence/libraryReference";
import { WebEvidenceDialog } from "../features/evidence/WebEvidenceDialog";
import {
  loadBundledMaterials,
  type RuntimeAvailability
} from "../lib/data/materialPack";
import type { SearchMaterial } from "../workers/search.types";
import { useProjectRepository } from "../lib/db/ProjectRepositoryContext";

function clearLastProjectId(): void {
  try {
    localStorage.removeItem(LAST_PROJECT_ID_KEY);
  } catch {
    // A blocked storage API must not prevent the library from loading.
  }
}

export function LibraryPage() {
  const repository = useProjectRepository();
  const [materials, setMaterials] = useState<SearchMaterial[]>([]);
  const [version, setVersion] = useState<string | null>(null);
  const [availability, setAvailability] = useState<RuntimeAvailability | null>(
    null
  );
  const [state, setState] = useState("正在加载本地诗词资料库…");
  const [currentProject, setCurrentProject] = useState<{
    id: string;
    title: string;
    dataVersion: string;
  } | null>(null);
  const [referenceNotice, setReferenceNotice] = useState<string | null>(null);
  const [dataVersionNotice, setDataVersionNotice] = useState<string | null>(
    null
  );

  useEffect(() => {
    let active = true;
    void (async () => {
      setState("正在确认当前草稿的数据版本…");
      let project: PoemProject | null = null;
      let lastProjectId: string | null = null;
      try {
        lastProjectId = localStorage.getItem(LAST_PROJECT_ID_KEY);
      } catch {
        // Continue with the site's current material version.
      }

      if (lastProjectId) {
        try {
          project = await repository.getProject(lastProjectId);
          if (!active) {
            return;
          }
          if (!project) {
            clearLastProjectId();
            setReferenceNotice(
              "上次打开的草稿已不存在，请重新打开一份草稿。"
            );
          }
        } catch (error) {
          if (!active) {
            return;
          }
          setReferenceNotice(
            error instanceof Error
              ? error.message
              : "无法验证上次打开的草稿，请重新打开一份草稿。"
          );
        }
      }

      setCurrentProject(
        project
          ? {
              id: project.id,
              title: project.title,
              dataVersion: project.dataVersion
            }
          : null
      );
      const pack = await loadBundledMaterials({
        preferredVersion: project?.dataVersion
      });
      if (!active) {
        return;
      }
      setMaterials(pack.materials);
      setVersion(pack.version);
      setAvailability(pack.availability);
      setDataVersionNotice(pack.fallbackReason ?? null);
      setState(
        `已加载 ${pack.materials.length.toLocaleString("zh-CN")} 条诗词材料。`
      );
    })().catch((error) => {
      if (active) {
        setState(
          error instanceof Error ? error.message : "本地诗词资料库加载失败。"
        );
      }
    });

    return () => {
      active = false;
    };
  }, [repository]);

  async function addMaterial(material: SearchMaterial): Promise<void> {
    if (!currentProject) {
      setReferenceNotice("请先打开一份草稿，再从资料库加入材料。");
      return;
    }
    try {
      const project = await repository.getProject(currentProject.id);
      if (!project) {
        clearLastProjectId();
        setCurrentProject(null);
        setReferenceNotice("上次打开的草稿已不存在，请重新打开一份草稿。");
        return;
      }
      const updated = addLibraryMaterialToProject(
        project,
        material,
        new Date().toISOString()
      );
      if (updated === project) {
        setReferenceNotice("这条材料已经在当前草稿的参考中。");
        return;
      }
      await repository.saveProject(updated);
      setCurrentProject({
        id: project.id,
        title: project.title,
        dataVersion: project.dataVersion
      });
      setReferenceNotice(
        `已将“${material.lineText}”加入《${project.title}》的参考资料。`
      );
    } catch (error) {
      setReferenceNotice(
        error instanceof Error ? error.message : "材料未能加入当前草稿。"
      );
    }
  }

  return (
    <section className="page-stack" aria-labelledby="library-title">
      <p className="eyebrow">本地材料与出处</p>
      <h1 id="library-title">资料库</h1>
      <p role="status">{state}</p>
      {version ? <p className="field-readout">数据版本：{version}</p> : null}
      {currentProject ? (
        <p className="field-readout">
          当前草稿建档版本：{currentProject.dataVersion}
        </p>
      ) : null}
      {dataVersionNotice ? (
        <p className="notice" role="status">
          {dataVersionNotice}
        </p>
      ) : null}
      {availability?.kind === "bundled" ? (
        <p className="notice">
          当前使用随站点发布的本地语料索引，可以离线查询已加载内容；
          但尚未安装到浏览器缓存。请在设置页手动下载并启用离线数据包。
        </p>
      ) : availability?.kind === "installed" ? (
        <p className="notice">已安装离线数据包，断网后仍可使用。</p>
      ) : null}
      {referenceNotice ? <p role="status">{referenceNotice}</p> : null}
      <LocalSearchPanel
        materials={materials}
        currentProject={currentProject}
        onAddMaterial={(material) => void addMaterial(material)}
      />
      <WebEvidenceDialog />
      <p className="notice">
        当前资料来自固定 commit 的公版诗词语料，统一标为“二手材料”。
        其中不包含人工核验典故，也不会把 AI 联想冒充古籍原文。
      </p>
    </section>
  );
}
