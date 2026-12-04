import { FolderKanban } from "lucide-react";
import type { ViewDefinition } from "../../types/navigation";
import { ProjectsView } from "./ProjectsView";

export { ProjectsView };

export const projectsViewDefinition: ViewDefinition = {
  id: "projects",
  title: "PROJECTS",
  icon: FolderKanban,
  component: ProjectsView,
  defaultDock: "left",
  minWidth: 280,
};
