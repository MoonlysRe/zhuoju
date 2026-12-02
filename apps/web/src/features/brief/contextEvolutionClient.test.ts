import { describe, expect, it } from "vitest";

import { ApiRequestError } from "../../lib/api/client.js";
import {
  contextLinesVersion,
  requestContextEvolution,
  isUnsupportedContextEvolution
} from "./contextEvolutionClient.js";

describe("contextEvolutionClient", () => {
  it("sends only API fields for selected outline slots", async () => {
    const slot = { id: "outline-1", selected: true, role: "起", purpose: "写景", materialDirection: "暮雪" };
    let body: { skeleton?: unknown } = {};
    await requestContextEvolution({
      requestId: "request-1", projectId: null, contextRevision: 0, linesVersion: "[]",
      targets: ["skeleton"], seed: "暮雪", brief: {}, form: "qijue", rhymeBook: "pingshui",
      lines: [], questionPromptView: [], omittedQuestionCount: 0, directions: [],
      selectedDirectionId: null, skeleton: [slot], interpretationPromptView: [], omittedInterpretationCount: 0
    }, { fetchImpl: async (_url, init) => {
      body = JSON.parse(String(init?.body));
      return Response.json({ data: {} });
    } });
    expect(body.skeleton).toEqual([{ role: "起", purpose: "写景", materialDirection: "暮雪" }]);
  });

  it("produces stable line versions", () => {
    expect(contextLinesVersion(["秋色", ""])).toBe(
      contextLinesVersion(["秋色", ""])
    );
    expect(contextLinesVersion(["秋色", ""])).not.toBe(
      contextLinesVersion(["秋色", "雨后"])
    );
  });

  it("detects only explicit unsupported endpoint responses", () => {
    expect(
      isUnsupportedContextEvolution(
        new ApiRequestError({
          status: 404,
          code: "NOT_FOUND",
          message: "Not found"
        })
      )
    ).toBe(true);
    expect(
      isUnsupportedContextEvolution(
        new ApiRequestError({
          status: 500,
          code: "INTERNAL",
          message: "Server error"
        })
      )
    ).toBe(false);
  });
});
