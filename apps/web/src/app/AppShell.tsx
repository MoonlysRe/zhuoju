import { NavLink, Outlet } from "react-router-dom";

const navigation = [
  { to: "/", label: "创作首页", end: true },
  { to: "/library", label: "资料库", end: false },
  { to: "/settings", label: "设置", end: false }
];

export function AppShell() {
  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">
        跳到主要内容
      </a>
      <header className="app-header">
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
        <span className="privacy-note">本地优先 · 无账号</span>
      </header>

      <main id="main-content" className="app-main">
        <Outlet />
      </main>

      <aside className="context-panel" aria-label="创作上下文">
        <h2>创作上下文</h2>
        <p>选择诗体后，这里将显示题材、韵书、锁定范围和当前简报。</p>
      </aside>

      <footer className="status-bar">
        <span>版本 0.1</span>
        <span>格律提示不阻止保存或导出</span>
      </footer>
    </div>
  );
}
