import type { CandidateRoute } from "./candidateValidation.js";

export const REJECTED_ROUTES_STORAGE_KEY = "zhuoju.ai.rejectedRoutes";
const CANDIDATE_ROUTES = ["safe", "novel", "contrarian"] as const;
const MAX_STORED_PROJECTS = 100;

export interface RankableCandidate {
  text: string;
  tags: string[];
}

function isCandidateRoute(value: unknown): value is CandidateRoute {
  return CANDIDATE_ROUTES.some((route) => route === value);
}

function sanitizeRoutes(value: unknown): CandidateRoute[] {
  if (!Array.isArray(value)) {
    return [];
  }
  const routes: CandidateRoute[] = [];
  for (const item of value) {
    if (isCandidateRoute(item) && !routes.includes(item)) {
      routes.push(item);
    }
  }
  return routes;
}

function sanitizePreferences(value: unknown): Record<string, CandidateRoute[]> {
  if (typeof value !== "object" || value === null || Array.isArray(value)) {
    return {};
  }
  const entries: Array<[string, CandidateRoute[]]> = [];
  for (const [projectId, routes] of Object.entries(value)) {
    const sanitized = sanitizeRoutes(routes);
    if (projectId.trim() && sanitized.length > 0) {
      entries.push([projectId, sanitized]);
    }
  }
  return Object.fromEntries(entries.slice(-MAX_STORED_PROJECTS));
}

export class ProjectSessionPreferences {
  private read(): Record<string, CandidateRoute[]> {
    try {
      const raw = globalThis.localStorage?.getItem(REJECTED_ROUTES_STORAGE_KEY);
      if (!raw) {
        return {};
      }
      return sanitizePreferences(JSON.parse(raw) as unknown);
    } catch {
      return {};
    }
  }

  private write(rejected: Record<string, CandidateRoute[]>): void {
    try {
      globalThis.localStorage?.setItem(
        REJECTED_ROUTES_STORAGE_KEY,
        JSON.stringify(sanitizePreferences(rejected))
      );
    } catch {
      // Preferences remain session-only when browser storage is unavailable.
    }
  }

  reject(projectId: string, direction: CandidateRoute): void {
    const rejected = this.read();
    const values = new Set(rejected[projectId] ?? []);
    values.add(direction);
    this.write({ ...rejected, [projectId]: [...values] });
  }

  rejectedRoutes(projectId: string): CandidateRoute[] {
    return [...(this.read()[projectId] ?? [])];
  }

  clearProject(projectId: string): void {
    const rejected = this.read();
    delete rejected[projectId];
    this.write(rejected);
  }

  rank<T extends RankableCandidate>(projectId: string, candidates: T[]): T[] {
    const rejected = new Set<string>(this.rejectedRoutes(projectId));
    return candidates
      .map((candidate, index) => ({
        candidate,
        index,
        rejected: candidate.tags.some((tag) => rejected.has(tag))
      }))
      .sort(
        (left, right) =>
          Number(left.rejected) - Number(right.rejected) || left.index - right.index
      )
      .map((item) => item.candidate);
  }
}

export const projectSessionPreferences = new ProjectSessionPreferences();
