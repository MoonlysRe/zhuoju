import { useEffect, useState } from "react";

import {
  DataPackHashError,
  browserDataPackService,
  type DataPackManifest
} from "../../lib/data/dataPackService.js";

export function DataUpdatePanel() {
  const [currentVersion, setCurrentVersion] = useState<string | null>(null);
  const [pending, setPending] = useState<DataPackManifest | null>(null);
  const [state, setState] = useState("正在读取本地数据版本…");
  const [downloading, setDownloading] = useState(false);
  const [stagedVersion, setStagedVersion] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    Promise.all([
      browserDataPackService.getCurrentVersion(),
      browserDataPackService.listStagedVersions()
    ])
      .then(([version, stagedVersions]) => {
        if (!active) {
          return;
        }
        setCurrentVersion(version);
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
      await browserDataPackService.downloadUpdate(pending, (completed, total) => {
        setState(`正在校验并保存 ${completed}/${total} 个文件…`);
      });
      setStagedVersion(pending.version);
      setState("数据包已下载并通过哈希校验，等待你启用。");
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
    } catch (error) {
      setState(error instanceof Error ? error.message : "数据包启用失败。");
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
          {pending?.releasedAt ? ` · ${pending.releasedAt}` : ""}
        </p>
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
    </section>
  );
}
