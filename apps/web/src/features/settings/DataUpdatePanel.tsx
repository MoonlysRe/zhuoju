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
  const [staged, setStaged] = useState(false);

  useEffect(() => {
    browserDataPackService
      .getCurrentVersion()
      .then((version) => {
        setCurrentVersion(version);
        setState(version ? `当前数据版本：${version}` : "尚未安装离线数据包。");
      })
      .catch(() => setState("无法读取本地数据版本。"));
  }, []);

  async function checkForUpdate(): Promise<void> {
    setState("正在检查更新…");
    try {
      const result = await browserDataPackService.checkForUpdate();
      setPending(result.manifest);
      setStaged(false);
      setState(
        result.available
          ? `发现数据版本 ${result.manifest.version}。下载后仍需手动启用。`
          : "当前已经是最新数据版本。"
      );
    } catch {
      setState("正式数据更新清单尚未发布。");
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
      setStaged(true);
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
    if (!pending) {
      return;
    }
    try {
      await browserDataPackService.activateUpdate(pending);
      setCurrentVersion(pending.version);
      setState(`已启用数据版本 ${pending.version}。旧项目仍保留原版本指针。`);
      setPending(null);
    } catch (error) {
      setState(error instanceof Error ? error.message : "数据包启用失败。");
    }
  }

  return (
    <section className="data-update-panel" aria-labelledby="data-update-title">
      <h2 id="data-update-title">离线数据更新</h2>
      <p>新数据包先下载并校验哈希，不会自动替换当前版本。</p>
      <p role="status">{state}</p>
      {pending ? (
        <p>
          可用版本：{pending.version}
          {pending.releasedAt ? ` · ${pending.releasedAt}` : ""}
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
        {pending && staged && !downloading ? (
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
