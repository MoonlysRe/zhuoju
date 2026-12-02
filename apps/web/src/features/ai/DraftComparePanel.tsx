import { useEffect, useState } from "react";

export type DraftKind = "safe" | "novel" | "contrarian";

export interface DraftVariant {
  kind: DraftKind;
  lines: string[];
  rationale: string;
}

export interface DraftLineAdoption {
  variantKind: DraftKind;
  lineIndex: number;
  text: string;
}

interface DraftComparePanelProps {
  variants: DraftVariant[];
  currentLines?: string[];
  onAdoptLine: (adoption: DraftLineAdoption) => Promise<boolean>;
}

const labels: Record<DraftKind, string> = {
  safe: "稳妥稿",
  novel: "创新稿",
  contrarian: "反向稿"
};

export function DraftComparePanel({ variants, currentLines, onAdoptLine }: DraftComparePanelProps) {
  const [activeKind, setActiveKind] = useState<DraftKind>("safe");
  const [adoptedLines, setAdoptedLines] = useState<
    Record<number, DraftKind>
  >({});
  const [pendingLineIndex, setPendingLineIndex] = useState<number | null>(null);
  const [adoptionErrors, setAdoptionErrors] = useState<Record<number, string>>(
    () => ({})
  );
  const active = variants.find((variant) => variant.kind === activeKind) ?? variants[0];

  useEffect(() => {
    setAdoptedLines({});
    setPendingLineIndex(null);
    setAdoptionErrors({});
  }, [variants]);

  if (!active) {
    return null;
  }

  async function adoptLine(adoption: DraftLineAdoption): Promise<void> {
    if (pendingLineIndex !== null) {
      return;
    }
    setPendingLineIndex(adoption.lineIndex);
    setAdoptionErrors((current) => {
      const next = { ...current };
      delete next[adoption.lineIndex];
      return next;
    });
    try {
      const succeeded = await onAdoptLine(adoption);
      if (!succeeded) {
        setAdoptionErrors((current) => ({
          ...current,
          [adoption.lineIndex]: "采用失败，请重试"
        }));
        return;
      }
      setAdoptedLines((current) => ({
        ...current,
        [adoption.lineIndex]: adoption.variantKind
      }));
    } catch {
      setAdoptionErrors((current) => ({
        ...current,
        [adoption.lineIndex]: "采用失败，请重试"
      }));
    } finally {
      setPendingLineIndex(null);
    }
  }

  return (
    <section className="draft-compare" aria-labelledby="draft-compare-title">
      <h2 id="draft-compare-title">三份独立初稿</h2>
      <p>初稿只在对比区显示，采用会逐句写入；忽略的文本不会进入项目。</p>
      <div className="draft-tabs" role="tablist" aria-label="初稿版本">
        {variants.map((variant) => (
          <button
            aria-selected={variant.kind === activeKind}
            key={variant.kind}
            onClick={() => setActiveKind(variant.kind)}
            role="tab"
            type="button"
          >
            {labels[variant.kind]}
          </button>
        ))}
      </div>
      <div role="tabpanel">
        <p>{active.rationale}</p>
        <ol className="draft-lines">
          {active.lines.map((line, lineIndex) => (
            <li key={`${active.kind}-${lineIndex}`}>
              <div>
                {currentLines && <small>{currentLines[lineIndex] === line ? "原句保留" :
                  currentLines[lineIndex] ? `原句 · ${currentLines[lineIndex]}` : "补写"}</small>}
                <span>{currentLines?.[lineIndex] && currentLines[lineIndex] !== line
                  ? Array.from(line).map((char, i) => Array.from(currentLines[lineIndex]!)[i] === char
                    ? char : <mark key={i}>{char}</mark>)
                  : line}</span>
                {adoptedLines[lineIndex] ? (
                  <small>已采用 · {labels[adoptedLines[lineIndex]!]}</small>
                ) : null}
              </div>
              {adoptionErrors[lineIndex] ? (
                <p role="alert">{adoptionErrors[lineIndex]}</p>
              ) : null}
              <button
                className="text-action"
                disabled={pendingLineIndex !== null}
                onClick={() =>
                  void adoptLine({
                    variantKind: active.kind,
                    lineIndex,
                    text: line
                  })
                }
                type="button"
              >
                {pendingLineIndex === lineIndex
                  ? "正在采用…"
                  : adoptedLines[lineIndex]
                    ? "改用此句"
                    : "采用此句"}
              </button>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}
