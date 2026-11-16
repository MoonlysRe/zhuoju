import {
  ORIGIN_LABELS,
  SOURCE_TIER_LABELS,
  type LineOrigin,
  type SourceTier
} from "@zhuoju/poetry-core";

type SourceBadgeProps =
  | {
      sourceTier: SourceTier;
      origin?: never;
    }
  | {
      sourceTier?: never;
      origin: LineOrigin;
    };

export function SourceBadge(props: SourceBadgeProps) {
  if (props.sourceTier) {
    return (
      <span className={`source-badge source-tier-${props.sourceTier}`}>
        {SOURCE_TIER_LABELS[props.sourceTier]}
      </span>
    );
  }

  return (
    <span className={`source-badge source-origin-${props.origin}`}>
      {ORIGIN_LABELS[props.origin]}
    </span>
  );
}
