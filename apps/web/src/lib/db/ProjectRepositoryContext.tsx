import { createContext, useContext, type ReactNode } from "react";

import { ZhuojuDatabase } from "./database.js";
import { ProjectRepository } from "./projectRepository.js";

export type ProjectRepositoryPort = Pick<
  ProjectRepository,
  | "createProject"
  | "getProject"
  | "listProjects"
  | "saveProject"
  | "deleteProject"
  | "listDeletedProjects"
  | "restoreProject"
  | "purgeProject"
> & Partial<Pick<ProjectRepository, "listAlternatives" | "putAlternative" | "deleteAlternative">>;

const defaultRepository = new ProjectRepository(new ZhuojuDatabase());
const ProjectRepositoryContext = createContext<ProjectRepositoryPort | null>(null);

interface ProjectRepositoryProviderProps {
  children: ReactNode;
  repository?: ProjectRepositoryPort | undefined;
}

export function ProjectRepositoryProvider({
  children,
  repository
}: ProjectRepositoryProviderProps) {
  return (
    <ProjectRepositoryContext.Provider value={repository ?? defaultRepository}>
      {children}
    </ProjectRepositoryContext.Provider>
  );
}

export function useProjectRepository(): ProjectRepositoryPort {
  const repository = useContext(ProjectRepositoryContext);
  if (!repository) {
    throw new Error("ProjectRepositoryProvider is missing.");
  }
  return repository;
}
