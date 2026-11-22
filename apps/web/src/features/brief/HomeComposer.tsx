import { BriefConfirmationView } from "./BriefConfirmationView.js";
import { HomeLandingView } from "./HomeLandingView.js";
import { useCreationComposer } from "./useCreationComposer.js";

export function HomeComposer() {
  const composer = useCreationComposer();

  return composer.brief ? (
    <BriefConfirmationView composer={composer} />
  ) : (
    <HomeLandingView composer={composer} />
  );
}
