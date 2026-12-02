import { useEffect, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";

import type { PoemProject } from "@zhuoju/poetry-core";

import { LocalSearchPanel } from "../features/evidence/LocalSearchPanel";
import { AllusionSearchPanel } from "../features/evidence/AllusionSearchPanel";
import type {
  AllusionCatalogRecord,
  AllusionDetail
} from "../features/evidence/allusionTypes";
import {
  addLibraryMaterialToProject,
  LAST_PROJECT_ID_KEY
} from "../features/evidence/libraryReference";
import {
  addAllusionReference,
  createSeedContext
} from "../features/brief/creationContext";
import { WebEvidenceDialog } from "../features/evidence/WebEvidenceDialog";
import {
  buildLibraryPath,
  librarySourceNotice,
  readLibraryNavigation,
  type LibraryTab
} from "../features/evidence/libraryNavigation";
import {
  loadBundledMaterials,
  type RuntimeAvailability
} from "../lib/data/materialPack";
import { loadBundledAllusions } from "../lib/data/allusionPack";
import { browserPackFileStorage } from "../lib/data/packFileStorage";
import {
  DataPackHashError,
  browserDataPackService
} from "../lib/data/dataPackService";
import type { SearchMaterial } from "../workers/search.types";
import { useProjectRepository } from "../lib/db/ProjectRepositoryContext";
import {
  readStorage,
  removeStorage
} from "../lib/storage/browserStorage";

function clearLastProjectId(): void {
  removeStorage(LAST_PROJECT_ID_KEY);
}

export function LibraryPage() {
  const repository = useProjectRepository();
  const location = useLocation();
  const navigate = useNavigate();
  const requestedNavigation = readLibraryNavigation(location.search);
  const [materials, setMaterials] = useState<SearchMaterial[]>([]);
  const [allusions, setAllusions] = useState<AllusionCatalogRecord[]>([]);
  const [allusionDetails, setAllusionDetails] = useState<
    ((id: string) => Promise<AllusionDetail>) | null
  >(null);
  const [allusionNotice, setAllusionNotice] = useState<string | null>(null);
  const [installingPack, setInstallingPack] = useState(false);
  const [installNotice, setInstallNotice] = useState<string | null>(null);
  const [activeLibrary, setActiveLibrary] = useState<LibraryTab>(
    requestedNavigation.tab
  );
  const [allusionQuery] = useState(requestedNavigation.query);
  const [version, setVersion] = useState<string | null>(null);
  const [allusionVersion, setAllusionVersion] = useState<string | null>(null);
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
      const lastProjectId = readStorage(LAST_PROJECT_ID_KEY);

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
      const pack = await loadBundledMaterials();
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
      try {
        const allusionPack = await loadBundledAllusions({
          storage: browserPackFileStorage
        });
        if (active) {
          setAllusions(allusionPack.records);
          setAllusionVersion(allusionPack.version);
          setAllusionDetails(() => allusionPack.loadDetails);
          setAllusionNotice(
            allusionPack.records.length > 0
              ? null
              : "当前数据版本没有正式典故目录。"
          );
        }
      } catch {
        if (active) {
          setAllusions([]);
          setAllusionDetails(null);
          setAllusionNotice("典故资料暂不可用；诗词检索不受影响。");
        }
      }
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

  async function installOfflinePack(): Promise<void> {
    setInstallingPack(true);
    setInstallNotice("正在检查数据版本…");
    try {
      const result = await browserDataPackService.checkForUpdate();
      await browserDataPackService.downloadUpdate(result.manifest, {
        fullOffline: result.manifest.format === "sharded-v1",
        onProgress: (completed, total) => {
          setInstallNotice(`正在校验并保存 ${completed}/${total} 个文件…`);
        }
      });
      await browserDataPackService.activateVersion(result.manifest.version);
      setInstallNotice(
        `已安装并启用离线数据包 ${result.manifest.version}，断网后仍可使用。`
      );
    } catch (error) {
      setInstallNotice(
        error instanceof DataPackHashError
          ? "数据包哈希不匹配，旧版本保持不变。"
          : error instanceof Error
            ? `安装失败：${error.message}`
            : "安装失败。"
      );
    } finally {
      setInstallingPack(false);
    }
  }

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
      await repository.saveProject(updated, project);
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

  function selectLibraryTab(tab: LibraryTab): void {
    setActiveLibrary(tab);
    navigate(
      buildLibraryPath(tab, tab === "allusions" ? allusionQuery : ""),
      { replace: true }
    );
  }

  async function addAllusion(
    allusion: AllusionCatalogRecord
  ): Promise<void> {
    if (!currentProject) {
      setReferenceNotice("请先打开一份草稿，再从资料库加入典故。");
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
      const baseContext =
        project.creationContext ??
        createSeedContext(
          project.title || "尚无种子，直接起句",
          new Date().toISOString()
        );
      const updatedContext = addAllusionReference(
        baseContext,
        { ...allusion, dataVersion: allusion.dataVersion || project.dataVersion },
        "用户从资料库主动加入",
        new Date().toISOString()
      );
      if (updatedContext === baseContext && project.creationContext) {
        setReferenceNotice("这条典故已经在当前草稿的参考中。");
        return;
      }
      const updated = {
        ...project,
        creationContext: updatedContext,
        updatedAt: new Date().toISOString()
      };
      await repository.saveProject(updated, project);
      setReferenceNotice(
        `已将“${allusion.headword}”加入《${project.title}》的参考资料。`
      );
    } catch (error) {
      setReferenceNotice(
        error instanceof Error ? error.message : "典故未能加入当前草稿。"
      );
    }
  }

  return (
    <section className="page-stack library-page" aria-labelledby="library-title">
      <header className="section-heading">
        <p className="eyebrow">本地材料与出处</p>
        <h1 id="library-title">资料库</h1>
      </header>
      <div className="library-layout">
        <div className="library-search">
          {referenceNotice ? <p role="status">{referenceNotice}</p> : null}
          <div className="library-tabs" role="tablist" aria-label="资料库类型">
            <button
              aria-selected={activeLibrary === "poetry"}
              className="context-choice"
              onClick={() => selectLibraryTab("poetry")}
              role="tab"
              type="button"
            >
              诗词
            </button>
            <button
              aria-selected={activeLibrary === "allusions"}
              className="context-choice"
              onClick={() => selectLibraryTab("allusions")}
              role="tab"
              type="button"
            >
              典故
            </button>
          </div>
          {activeLibrary === "poetry" ? (
            <LocalSearchPanel
              materials={materials}
              currentProject={currentProject}
              onAddMaterial={(material) => void addMaterial(material)}
            />
          ) : (
            <>
              {allusionNotice ? <p className="notice">{allusionNotice}</p> : null}
              <AllusionSearchPanel
                records={allusions}
                initialQuery={allusionQuery}
                {...(allusionDetails ? { loadDetails: allusionDetails } : {})}
                onAddAllusion={(allusion) => void addAllusion(allusion)}
              />
            </>
          )}
          <WebEvidenceDialog />
        </div>
        <aside className="library-data" aria-labelledby="library-data-title">
          <h2 id="library-data-title">资料与版本</h2>
          <p role="status">{state}</p>
          {version ? <p className="field-readout">数据版本：{version}</p> : null}
          {allusionVersion ? (
            <p className="field-readout">典故数据版本：{allusionVersion}</p>
          ) : null}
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
            <div className="notice">
              <p>
                当前使用随站点发布的本地语料索引，可以离线查询已加载内容；
                尚未安装到浏览器缓存。
              </p>
              <button
                className="primary-action button-reset"
                disabled={installingPack}
                onClick={() => void installOfflinePack()}
                type="button"
              >
                {installingPack ? "正在安装离线数据包…" : "安装离线数据包"}
              </button>
              {installNotice ? <p role="status">{installNotice}</p> : null}
            </div>
          ) : availability?.kind === "installed" ? (
            <p className="notice">已安装离线数据包，断网后仍可使用。</p>
          ) : null}
          {version && allusionVersion && version !== allusionVersion ? (
            <p className="notice">
              当前诗词与典故使用不同数据版本；引用会保留各自版本，不会被静默替换。
            </p>
          ) : null}
          <p className="library-source-note">
            {librarySourceNotice(materials.length, allusions.length)}
          </p>
        </aside>
      </div>
    </section>
  );
}
