import { ASSIGNMENT_TYPE, type Assignment } from './getInfo';

export interface CalendarView {
  readonly element: HTMLElement;
  setAssignments(assignments: readonly Assignment[], fetchedAt: Date): void;
  showSyncing(): void;
  setSyncProgress(percent: number): void;
  showSyncError(): void;
}

type Selection = { type: string; day?: number };
type AssetUrl = (path: string) => string;

const activityTypes = Object.values(ASSIGNMENT_TYPE);

function sameMonth(date: Date, month: Date): boolean {
  return (
    date.getFullYear() === month.getFullYear() &&
    date.getMonth() === month.getMonth()
  );
}

/** 마감일 없는 활동은 월별 범례와 유형 모달에 포함하고 날짜 칸에서는 제외한다. */
function activitiesInMonth(assignments: readonly Assignment[], month: Date) {
  return assignments.filter(
    ({ dueDate }) => dueDate === null || sameMonth(dueDate, month),
  );
}

function activitiesInModal(
  monthItems: readonly Assignment[],
  selection: Selection,
) {
  return monthItems
    .filter(
      (item) =>
        item.type === selection.type &&
        (selection.day === undefined ||
          item.dueDate?.getDate() === selection.day),
    )
    .sort((a, b) => {
      if (a.isDone !== b.isDone) return a.isDone ? 1 : -1;
      if (a.dueDate === null) return b.dueDate === null ? 0 : 1;
      if (b.dueDate === null) return -1;
      return a.dueDate.getTime() - b.dueDate.getTime();
    });
}

function formatMonth(month: Date): string {
  return `${month.getFullYear()}년 ${month.getMonth() + 1}월`;
}

function formatDate(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function find<T extends Element = HTMLElement>(
  root: ParentNode,
  selector: string,
): T {
  const node = root.querySelector<T>(selector);
  if (!node)
    throw new Error(`달력 템플릿에서 요소를 찾을 수 없습니다: ${selector}`);
  return node;
}

async function loadTemplateFile(
  assetUrl: AssetUrl,
  path: string,
  icons: Record<string, string>,
): Promise<Document> {
  const response = await fetch(assetUrl(path));
  if (!response.ok)
    throw new Error(`달력 템플릿을 불러올 수 없습니다: ${path}`);
  let html = await response.text();
  for (const [key, iconPath] of Object.entries(icons)) {
    html = html.replaceAll(`{${key}}`, assetUrl(iconPath));
  }
  return new DOMParser().parseFromString(html, 'text/html');
}

function cloneTemplate(source: Document, id: string): DocumentFragment {
  return document.importNode(
    find<HTMLTemplateElement>(source, '#' + id).content,
    true,
  );
}

function setTypeIcon(image: HTMLImageElement, type: string, assetUrl: AssetUrl): void {
  image.src = assetUrl(`/assets/img-v2/${type}.svg`);
  image.alt = type;
}

function createModalCard(
  source: Document,
  assignment: Assignment,
  assetUrl: AssetUrl,
): DocumentFragment {
  const card = cloneTemplate(source, 'plato-calendar-2-modal-card');
  const link = find<HTMLAnchorElement>(card, 'a');
  link.href = assignment.link ?? '#';
  link.title = assignment.title;
  link.classList.toggle('plato-calendar-2-done-modal-card', assignment.isDone);
  setTypeIcon(
    find(card, '.plato-calendar-2-service-menu-bullet img'),
    assignment.type,
    assetUrl,
  );
  find(card, '.plato-calendar-2-service-menu-title').textContent =
    assignment.title;
  find(card, '.plato-calendar-2-service-menu-desc').textContent = [
    assignment.courseName,
    assignment.dueDate
      ? `마감 ${formatDate(assignment.dueDate)}`
      : '마감일 없음',
  ]
    .filter(Boolean)
    .join(' · ');
  return card;
}

/** 페이지 삽입과 과제 조회는 호출자가 담당한다. 각 달력은 자신이 만든 DOM만 갱신한다. */
export async function createCalendar(
  assetUrl: AssetUrl = (path) => chrome.runtime.getURL(path),
): Promise<CalendarView> {
  const [source, modalSource] = await Promise.all([
    loadTemplateFile(assetUrl, '/assets/calendar.html', {
      left: '/assets/img/left.png',
      right: '/assets/img/right.png',
    }),
    loadTemplateFile(assetUrl, '/assets/modal.html', {
      close: '/assets/img-v2/close.svg',
      externalLink: '/assets/img-v2/external-link.svg',
    }),
  ]);

  const element = document.importNode(
    find(source, '#plato_calendar-container'),
    true,
  );
  const modal = document.importNode(
    find(modalSource, '#plato-calendar-2-modal'),
    true,
  );
  find(element, '.calendar').append(modal);

  const cells = element.querySelectorAll<HTMLElement>(
    '.calendar-content-week > li',
  );
  const monthLabel = find(element, '#thisMonth');
  const legend = find(element, '.calendar-header-info-icons');
  const badges = new Map<string, HTMLElement>();
  const status = find(element, '#plato-calendar-2-sync-status');
  const progress = find(element, '#plato-calendar-2-sync-progress');
  let completionTimer: number | undefined;
  const modalTitle = find(modal, '.plato-calendar-2-modal-title');
  const modalList = find(modal, '.plato-calendar-2-modal-list');

  let month = new Date();
  let assignments: readonly Assignment[] = [];
  let selection: Selection | null = null;
  let lastSync: string | null = null;

  function renderModal(monthItems: readonly Assignment[]) {
    if (!selection) return;
    const { day, type } = selection;
    const dateLabel =
      day === undefined
        ? formatMonth(month)
        : `${month.getMonth() + 1}월 ${day}일`;
    modalTitle.textContent = `${dateLabel} ${type}`;
    const cards = activitiesInModal(monthItems, selection).map((item) =>
      createModalCard(modalSource, item, assetUrl),
    );
    modalList.replaceChildren(
      ...(cards.length
        ? cards
        : [cloneTemplate(modalSource, 'plato-calendar-2-modal-empty')]),
    );
    modal.style.display = 'flex';
  }

  function openModal(next: Selection) {
    selection = next;
    renderModal(activitiesInMonth(assignments, month));
  }

  function renderMonth() {
    const year = month.getFullYear();
    const monthIndex = month.getMonth();
    const start = new Date(year, monthIndex, 1).getDay();
    const days = new Date(year, monthIndex + 1, 0).getDate();
    const today = new Date();
    const monthItems = activitiesInMonth(assignments, month);
    const daysWithActivities = Object.groupBy(
      monthItems,
      (item) => item.dueDate?.getDate() ?? 0,
    );
    monthLabel.textContent = formatMonth(month);

    cells.forEach((cell, index) => {
      const day = index - start + 1;
      cell.replaceChildren();
      if (day < 1 || day > days) {
        cell.style.backgroundColor = 'var(--backgroundColor)';
        return;
      }
      cell.style.backgroundColor =
        day === today.getDate() && sameMonth(today, month)
          ? 'var(--borderColor)'
          : '#fff';
      const body = cloneTemplate(source, 'plato-calendar-2-cell');
      find(body, 'span').textContent = String(day);
      const icons = find(body, 'div');
      const groups = Object.groupBy(
        daysWithActivities[day] ?? [],
        (item) => item.type,
      );
      for (const type of activityTypes) {
        const items = groups[type];
        if (!items) continue;
        const done = items.filter((item) => item.isDone).length;
        const fragment = cloneTemplate(source, 'plato-calendar-2-cell-icon');
        const icon = find(fragment, '.calendar-content-week-icon');
        icon.classList.toggle('done-assignment', done === items.length);
        icon.title = type;
        setTypeIcon(find(icon, 'img'), type, assetUrl);
        find(icon, 'span').textContent = `${done}/${items.length}`;
        icon.addEventListener('click', () => openModal({ type, day }));
        icons.append(fragment);
      }
      cell.append(body);
    });

    for (const [type, badge] of badges) {
      const remaining = monthItems.filter(
        (item) => item.type === type && !item.isDone,
      ).length;
      badge.textContent = remaining ? String(remaining) : '';
    }
    renderModal(monthItems);
  }

  function moveMonth(offset: number) {
    month = new Date(month.getFullYear(), month.getMonth() + offset, 1);
    renderMonth();
  }

  for (const type of activityTypes) {
    const fragment = cloneTemplate(source, 'plato-calendar-2-legend-item');
    const box = find(fragment, 'div');
    box.title = type;
    box.dataset.type = type;
    setTypeIcon(find(box, 'img'), type, assetUrl);
    badges.set(type, find(box, '.plato-calendar-2-legend-count'));
    box.addEventListener('click', () => openModal({ type }));
    legend.append(fragment);
  }
  find(element, '#prevMonth').addEventListener('click', () => moveMonth(-1));
  find(element, '#nextMonth').addEventListener('click', () => moveMonth(1));
  find(modal, '.plato-calendar-2-modal-close').addEventListener('click', () => {
    selection = null;
    modal.style.display = 'none';
  });

  function setSyncProgress(percent: number) {
    if (progress.hidden) return;
    progress.style.setProperty('--progress', percent + '%');
    progress.setAttribute('aria-valuenow', String(percent));
    progress.textContent = percent + '%';
  }

  function showStatus() {
    progress.hidden = true;
    status.hidden = false;
  }

  return {
    element,
    setAssignments(items, fetchedAt) {
      assignments = items;
      lastSync = `마지막 동기화 ${formatDate(fetchedAt)}`;
      renderMonth();
      status.textContent = lastSync;
      if (!progress.hidden) {
        setSyncProgress(100);
        window.clearTimeout(completionTimer);
        completionTimer = window.setTimeout(showStatus, 450);
      }
    },
    showSyncing() {
      window.clearTimeout(completionTimer);
      if (lastSync === null) renderMonth();
      status.hidden = true;
      progress.hidden = false;
      setSyncProgress(0);
    },
    setSyncProgress,
    showSyncError() {
      window.clearTimeout(completionTimer);
      showStatus();
      status.textContent = lastSync
        ? `동기화 실패 · ${lastSync}`
        : '일정을 불러오지 못했습니다.';
    },
  };
}
