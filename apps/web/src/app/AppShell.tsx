import { useState } from "react";
import { NavLink, Outlet } from "react-router-dom";

import { drawHomeArtwork, type StudioArtwork } from "../assets/artworks";
import { STORAGE_KEYS, writeStorage } from "../lib/storage/browserStorage";
import { readHomeTheme, type HomeTheme } from "./homeTheme";

const navigation = [
  { to: "/", label: "创作首页", end: true },
  { to: "/drafts", label: "草稿", end: false },
  { to: "/library", label: "资料库", end: false },
  { to: "/settings", label: "设置", end: false }
];

export interface AppShellContext {
  artwork: StudioArtwork;
  artworkShown: boolean;
  setArtworkShown: (shown: boolean) => void;
  homeTheme: HomeTheme;
  changeHomeTheme: (theme: HomeTheme) => boolean;
}

export function AppShell() {
  const [artwork] = useState(drawHomeArtwork);
  const [artworkShown, setArtworkShown] = useState(false);
  const [homeTheme, setHomeTheme] = useState(readHomeTheme);
  const context: AppShellContext = {
    artwork,
    artworkShown,
    setArtworkShown,
    homeTheme,
    changeHomeTheme(theme) {
      setHomeTheme(theme);
      return writeStorage(STORAGE_KEYS.homeTheme, theme);
    }
  };

  return (
    <div className="app-shell" data-home-theme={homeTheme}>
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      <header className="app-header">
        <div className="app-header-inner">
          <NavLink className="brand" to="/">
            琢句
          </NavLink>
          <nav aria-label="主导航">
            {navigation.map((item) => (
              <NavLink
                key={item.to}
                className={({ isActive }) => (isActive ? "nav-link active" : "nav-link")}
                end={item.end}
                to={item.to}
              >
                {item.label}
              </NavLink>
            ))}
          </nav>
          <span className="privacy-note">草稿存于本机</span>
        </div>
      </header>

      <main id="main-content" className="app-main">
        <Outlet context={context} />
      </main>

      <footer className="status-bar">
        <span>版本 {__ZHUOJU_VERSION__}</span>
        <span>格律提示不阻止保存或导出</span>
      </footer>
    </div>
  );
}
