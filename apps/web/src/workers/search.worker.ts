/// <reference lib="webworker" />

import { LocalSearchEngine } from "./searchEngine.js";
import type {
  SearchWorkerRequest,
  SearchWorkerResponse
} from "./search.types.js";

const engine = new LocalSearchEngine();
const worker = self as DedicatedWorkerGlobalScope;

function respond(message: SearchWorkerResponse): void {
  worker.postMessage(message);
}

worker.addEventListener("message", (event: MessageEvent<SearchWorkerRequest>) => {
  try {
    if (event.data.type === "LOAD_PACK") {
      engine.load(event.data.materials);
      respond({ type: "LOADED", count: event.data.materials.length });
      return;
    }

    if (event.data.type === "SEARCH") {
      respond({
        type: "RESULTS",
        requestId: event.data.requestId,
        results: engine.search(event.data.query)
      });
      return;
    }

    engine.clear();
    respond({ type: "CLEARED" });
  } catch (error) {
    respond({
      type: "ERROR",
      message: error instanceof Error ? error.message : "本地搜索失败"
    });
  }
});
