export interface CritiqueReport {
  meaning: string;
  structure: string;
  imagery: string;
  language: string;
  allusion: string;
  form: string;
}

interface CritiquePanelProps {
  report: CritiqueReport;
}

const dimensions: Array<[keyof CritiqueReport, string]> = [
  ["meaning", "意脉"],
  ["structure", "结构"],
  ["imagery", "意象"],
  ["language", "语言"],
  ["allusion", "典故与出处"],
  ["form", "格律"]
];

export function CritiquePanel({ report }: CritiquePanelProps) {
  return (
    <section className="critique-panel" aria-labelledby="critique-title">
      <h2 id="critique-title">整体鉴赏</h2>
      <p>鉴赏只给六维文字反馈，不提供总分，也不会自动改诗。</p>
      <dl>
        {dimensions.map(([key, label]) => (
          <div key={key}>
            <dt>{label}</dt>
            <dd>{report[key]}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}
