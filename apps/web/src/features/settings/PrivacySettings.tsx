import { useState } from "react";

const PREFERENCE_KEY = "zhuoju.telemetry.enabled";

function readEnabled(): boolean {
  try {
    return localStorage.getItem(PREFERENCE_KEY) !== "false";
  } catch {
    return true;
  }
}

export function PrivacySettings() {
  const [enabled, setEnabled] = useState(readEnabled);

  return (
    <section className="privacy-settings" aria-labelledby="privacy-settings-title">
      <h2 id="privacy-settings-title">隐私与匿名统计</h2>
      <p>只记录固定事件类型、匿名会话、路由和错误码，不记录诗文、查询、提示或 Key。</p>
      <label>
        <input
          checked={enabled}
          onChange={(event) => {
            setEnabled(event.target.checked);
            try {
              localStorage.setItem(PREFERENCE_KEY, String(event.target.checked));
            } catch {
              // A blocked preference store should not break settings rendering.
            }
          }}
          type="checkbox"
        />
        允许匿名统计
      </label>
      <p>Do Not Track 和 Global Privacy Control 始终优先于应用开关。</p>
    </section>
  );
}
