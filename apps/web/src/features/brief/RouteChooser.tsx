export type RouteKind = "safe" | "novel" | "contrarian";

export interface RouteSuggestion {
  kind: RouteKind;
  title: string;
  structure: string;
  materialDirections: string[];
  risk: string;
}

interface RouteChooserProps {
  routes: RouteSuggestion[];
  onSelect: (route: RouteSuggestion) => void;
  onSkip: () => void;
}

const kindLabels: Record<RouteKind, string> = {
  safe: "稳妥",
  novel: "创新",
  contrarian: "反向"
};

export function RouteChooser({ routes, onSelect, onSkip }: RouteChooserProps) {
  return (
    <section className="route-chooser" aria-labelledby="route-chooser-title">
      <h2 id="route-chooser-title">三条立意路线</h2>
      <p>路线只是起点，不会自动选择或写入诗句。</p>
      <div className="route-grid">
        {routes.map((route) => (
          <article key={route.kind} className="route-card">
            <p className="eyebrow">{kindLabels[route.kind]}</p>
            <h3>{route.title}</h3>
            <p>
              <strong>章法：</strong>
              {route.structure}
            </p>
            <p>
              <strong>材料方向：</strong>
              {route.materialDirections.join("、")}
            </p>
            <p>
              <strong>风险：</strong>
              {route.risk}
            </p>
            <button
              className="secondary-action button-reset"
              onClick={() => onSelect(route)}
              type="button"
            >
              选择{route.title}
            </button>
          </article>
        ))}
      </div>
      <button className="text-action" onClick={onSkip} type="button">
        先不选路线
      </button>
    </section>
  );
}
