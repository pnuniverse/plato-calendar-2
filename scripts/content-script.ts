import { createCalendar, type CalendarView } from './calendar';
import {
  isCacheFresh,
  loadCachedAssignments,
  refreshAssignments,
} from './getInfo';
import { waitForElements } from './util';

async function syncCalendar(calendar: CalendarView): Promise<void> {
  try {
    const cached = await loadCachedAssignments();
    if (cached) {
      calendar.setAssignments(cached.assignments, cached.fetchedAt);
      if (isCacheFresh(cached)) return;
    }

    calendar.showSyncing();
    const updated = await refreshAssignments(cached, calendar.setSyncProgress);
    calendar.setAssignments(updated.assignments, updated.fetchedAt);
  } catch {
    calendar.showSyncError();
  }
}

async function initCalendar(): Promise<void> {
  const [target] = await waitForElements('#page-content .ongoing-courses');
  if (!target) return;

  const calendar = await createCalendar();
  target.prepend(calendar.element);
  await syncCalendar(calendar);
}

if (document.readyState === 'complete') {
  void initCalendar();
} else {
  window.addEventListener('load', initCalendar, { once: true });
}
