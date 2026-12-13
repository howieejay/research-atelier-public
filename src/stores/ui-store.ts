import { create } from "zustand";
import { persist } from "zustand/middleware";

type ProjectView = "grid" | "list";
type TaskView = "kanban" | "list" | "calendar";

interface UiState {
  sidebarCollapsed: boolean;
  mobileNavOpen: boolean;
  commandOpen: boolean;
  trashOpen: boolean;
  projectView: ProjectView;
  taskView: TaskView;
  setSidebarCollapsed: (collapsed: boolean) => void;
  setMobileNavOpen: (open: boolean) => void;
  setTrashOpen: (open: boolean) => void;
  setCommandOpen: (open: boolean) => void;
  setProjectView: (view: ProjectView) => void;
  setTaskView: (view: TaskView) => void;
}

export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      sidebarCollapsed: false,
      mobileNavOpen: false,
      commandOpen: false,
      trashOpen: false,
      projectView: "grid",
      taskView: "kanban",
      setSidebarCollapsed: (sidebarCollapsed) => set({ sidebarCollapsed }),
      setMobileNavOpen: (mobileNavOpen) => set({ mobileNavOpen }),
      setTrashOpen: (trashOpen) => set({ trashOpen }),
      setCommandOpen: (commandOpen) => set({ commandOpen }),
      setProjectView: (projectView) => set({ projectView }),
      setTaskView: (taskView) => set({ taskView })
    }),
    {
      name: "research-atelier-ui",
      partialize: (state) => ({
        sidebarCollapsed: state.sidebarCollapsed,
        projectView: state.projectView,
        taskView: state.taskView
      })
    }
  )
);

