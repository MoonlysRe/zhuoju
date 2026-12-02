import { useState } from "react";
import { useOutletContext } from "react-router-dom";

import type { AppShellContext } from "../../app/AppShell";
import { homeThemes } from "../../app/homeTheme";

export function HomeThemeSettings() {
  const { homeTheme, changeHomeTheme } = useOutletContext<AppShellContext>();
  const [temporary, setTemporary] = useState(false);

  return (
    <section className="home-theme-settings">
      <fieldset>
        <legend>首页色系</legend>
        <div className="home-theme-options">
          {homeThemes.map(({ id, label }) => (
            <label key={id} className="home-theme-option" data-home-theme={id}>
              <span className="home-theme-swatch" aria-hidden="true"><span /></span>
              <span className="home-theme-choice">
                <input type="radio" name="home-theme" checked={homeTheme === id}
                  onChange={() => setTemporary(!changeHomeTheme(id))} />
                {label}
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      {temporary && <p role="status">当前浏览器无法保存色系，本次打开期间有效。</p>}
    </section>
  );
}
