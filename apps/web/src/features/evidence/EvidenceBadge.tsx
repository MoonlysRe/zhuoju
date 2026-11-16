import type { SourceTier } from "@zhuoju/poetry-core";

import { SourceBadge } from "../editor/SourceBadge.js";

interface EvidenceBadgeProps {
  sourceTier: SourceTier;
}

export function EvidenceBadge({ sourceTier }: EvidenceBadgeProps) {
  return <SourceBadge sourceTier={sourceTier} />;
}
