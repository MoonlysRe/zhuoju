export interface RankableCandidate {
  text: string;
  tags: string[];
}

export class ProjectSessionPreferences {
  private readonly rejected = new Map<string, Set<string>>();

  reject(projectId: string, direction: string): void {
    const values = this.rejected.get(projectId) ?? new Set<string>();
    values.add(direction);
    this.rejected.set(projectId, values);
  }

  clearProject(projectId: string): void {
    this.rejected.delete(projectId);
  }

  rank<T extends RankableCandidate>(projectId: string, candidates: T[]): T[] {
    const rejected = this.rejected.get(projectId) ?? new Set<string>();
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
