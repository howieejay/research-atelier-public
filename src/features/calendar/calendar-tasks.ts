import { api } from "@/lib/api";
import type { Task } from "@/lib/types";
import { toIsoDate } from "@/lib/utils";

export function groupCalendarTasks(tasks: Task[]) {
  const days = new Map<string, Task[]>();
  for (const task of tasks) {
    const completed = task.completed_at && toIsoDate(new Date(task.completed_at));
    for (const date of new Set([task.start_date, task.due_date, completed])) {
      if (!date) continue;
      const records = days.get(date);
      if (records) records.push(task);
      else days.set(date, [task]);
    }
  }
  return days;
}

export function calendarTaskQuery(from: string, to: string) {
  return {
    queryKey: ["tasks", "calendar", from, to],
    refetchInterval: 15_000,
    queryFn: async () => {
      const tasks: Task[] = [];
      while (true) {
        const page = await api.listTasks({ scope: "calendar", date_from: from, date_to: to, offset: tasks.length, limit: 500 });
        tasks.push(...page.items);
        if (tasks.length >= page.total || !page.items.length) return tasks;
      }
    }
  };
}
