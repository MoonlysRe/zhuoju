import { useEffect, useState } from "react";

import {
  DataPackHashError,
  browserDataPackService,
  type DataPackManifest,
  type DataPackStorageUsage
} from "../../lib/data/dataPackService.js";

function formatMegabytes(bytes: number): string {
  return `${(bytes / (1024 * 1024)).toFixed(bytes > 0 && bytes < 1024 * 1024 ? 1 : 0)} MB`;
}

function manifestSize(manifest: DataPackManifest): number {
  if (manifest.totalSize !== undefined) {
    return manifest.totalSize;
  }
  if (manifest.format === "legacy-single-file") {
    return manifest.files.reduce((total, file) => total + file.size, 0);
  }
  return [...manifest.catalogs, ...manifest.shards].reduce(
    (total, file) => total + file.size,
    0
  );
}

export function DataUpdatePanel() {
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [pending, setPending] = useState<DataPackManifest | null>(null);
  const [state, setState] = useState("正在读取本地数据版本…");
  const [downloading, setDownloading] = useState(false);
  const [stagedVersion, setStagedVersion] = useState<string | null>(null);
  const [fullOffline, setFullOffline] = useState(false);
  const [usage, setUsage] = useState<DataPackStorageUsage | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      browserDataPackService.getCurrentVersion(),
      browserDataPackService.listStagedVersions(),
      browserDataPackService.getStorageUsage()
    ])
      .then(([version, stagedVersions, storageUsage]) => {
        if (!active) {
          return;
        }
        setCurrentVersion(version);
        setUsage(storageUsage);
        const recovered = stagedVersions[0] ?? null;
        setStagedVersion(recovered);
        setState(
          recovered
            ? `已下载版本：${recovered}，等待你启用。`
            : version
              ? `当前数据版本：${version}`
              : "尚未安装离线数据包。"
        );
      })
      .catch(() => {
        if (active) {
          setState("无法读取本地数据版本。");
        }
      });
    return () => {
      active = false;
    };
  }, []);

  async function refreshUsage(): Promise<void> {
    setUsage(await browserDataPackService.getStorageUsage());
  }

  async function checkForUpdate(): Promise<void> {
    setState("正在检查更新…");
    try {
      const result = await browserDataPackService.checkForUpdate();
      setPending(result.manifest);
      setStagedVersion((current) =>
        current === result.manifest.version ? current : null
      );
      setState(
        result.available
          ? `发现数据版本 ${result.manifest.version}。下载后仍需手动启用。`
          : "当前已经是最新数据版本。"
      );
    } catch (error) {
      setState(
        error instanceof Error
          ? `检查数据更新失败：${error.message}`
          : "检查数据更新失败。"
      );
      setPending(null);
    }
  }

  async function download(): Promise<void> {
    if (!pending) {
      return;
    }
    setDownloading(true);
    try {
      await browserDataPackService.downloadUpdate(pending, {
        fullOffline:
          pending.format === "sharded-v1" ? fullOffline : true,
        onProgress: (completed, total) => {
          setState(`正在校验并保存 ${completed}/${total} 个文件…`);
        }
      });
      setStagedVersion(pending.version);
      setState(
        pending.format === "sharded-v1" && !fullOffline
          ? "目录与检索索引已下载并通过校验；冷门正文会在检索时按需获取。"
          : "完整数据包已下载并通过哈希校验，等待你启用。"
      );
      await refreshUsage();
    } catch (error) {
      setState(
        error instanceof DataPackHashError
          ? "数据包哈希不匹配，旧版本保持不变。"
          : error instanceof Error
            ? error.message
            : "数据包下载失败。"
      );
    } finally {
      setDownloading(false);
    }
  }

  async function activate(): Promise<void> {
    const version =
      pending && stagedVersion === pending.version
        ? pending.version
        : pending
          ? null
          : stagedVersion;
    if (!version) {
      return;
    }
    try {
      await browserDataPackService.activateVersion(version);
      setCurrentVersion(version);
      setState(
        `已启用数据版本 ${version}。新建草稿会记录此版本；当前资料检索使用已启用版本。`
      );
      setPending(null);
      setStagedVersion(null);
      await refreshUsage();
    } catch (error) {
      setState(error instanceof Error ? error.message : "数据包启用失败。");
    }
  }

  async function cleanup(version: string): Promise<void> {
    try {
      await browserDataPackService.removeVersion(version);
      setState(`已清理数据版本 ${version}。`);
      await refreshUsage();
    } catch (error) {
      setState(
        error instanceof Error
          ? error.message
          : `无法清理数据版本 ${version}。`
      );
    }
  }

  const activatableVersion =
    pending && stagedVersion === pending.version
      ? pending.version
      : pending
        ? null
        : stagedVersion;

  return (
    <section className="data-update-panel" aria-labelledby="data-update-title">
      <h2 id="data-update-title">离线数据更新</h2>
      <p>新数据包先下载并校验哈希，不会自动替换当前版本。</p>
      <p>未安装离线包时仍可使用随站点发布的本地语料索引。</p>
      <p role="status">{state}</p>
      {pending || stagedVersion ? (
        <p>
          可用版本：{pending?.version ?? stagedVersion}
          {pending?.format === "legacy-single-file" && pending.releasedAt
            ? ` · ${pending.releasedAt}`
            : ""}
        </p>
      ) : null}
      {pending ? (
        <div className="field-readout">
          <p>无总容量上限；预计占用 {formatMegabytes(manifestSize(pending))}。</p>
          {pending.format === "sharded-v1" &&
          pending.capabilities.fullOfflineDownload ? (
            <label>
              <input
                checked={fullOffline}
                onChange={(event) => setFullOffline(event.target.checked)}
                type="checkbox"
              />{" "}
              下载完整离线资料库
            </label>
          ) : null}
        </div>
      ) : null}
      <div className="composer-actions">
        <button
          className="secondary-action button-reset"
          onClick={() => void checkForUpdate()}
          type="button"
        >
          检查数据更新
        </button>
        {pending ? (
          <button
            className="secondary-action button-reset"
            disabled={downloading}
            onClick={() => void download()}
            type="button"
          >
            下载并校验
          </button>
        ) : null}
        {activatableVersion && !downloading ? (
          <button
            className="primary-action button-reset"
            onClick={() => void activate()}
            type="button"
          >
            启用新数据
          </button>
        ) : null}
      </div>
      <p className="field-readout">当前版本：{currentVersion ?? "未安装"}</p>
      {usage ? (
        <>
          <p className="field-readout">
            已用空间：{formatMegabytes(usage.usedBytes)} · 可清理：
            {formatMegabytes(usage.cleanableBytes)}
          </p>
          {usage.versions.length > 0 ? (
            <ul aria-label="已安装数据版本">
              {usage.versions.map((entry) => (
                <li key={entry.version}>
                  <span>{entry.version}</span>
                  {entry.current ? (
                    <span> · 当前启用</span>
                  ) : entry.referenced ? (
                    <span> · 仍被草稿引用，暂不能清理</span>
                  ) : (
                    <button
                      className="secondary-action button-reset"
                      onClick={() => void cleanup(entry.version)}
                      type="button"
                    >
                      清理 {entry.version}
                    </button>
                  )}
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
    </section>
  );
}
