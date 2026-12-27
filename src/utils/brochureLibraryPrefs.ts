export interface ReadingHistoryItem {
  brochureId: string;
  lastPage: number;
  totalPages: number;
  updatedAt: number;
}

export interface UserBookStack {
  id: string;
  name: string;
  brochureIds: string[];
  createdAt: number;
  updatedAt: number;
}

const HISTORY_STORAGE_KEY = 'oms_brochure_reading_history_v1';
const STACKS_STORAGE_KEY = 'oms_brochure_user_stacks_v1';
const MAX_HISTORY_ITEMS = 24;
const MAX_STACK_COUNT = 30;
const MAX_STACK_NAME_LEN = 48;

function canUseStorage(): boolean {
  try {
    return typeof window !== 'undefined' && typeof window.localStorage !== 'undefined';
  } catch {
    return false;
  }
}

export function loadReadingHistory(): ReadingHistoryItem[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (item): item is ReadingHistoryItem =>
          Boolean(item) &&
          typeof item.brochureId === 'string' &&
          item.brochureId.length > 0 &&
          typeof item.lastPage === 'number' &&
          typeof item.totalPages === 'number' &&
          typeof item.updatedAt === 'number'
      )
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_HISTORY_ITEMS);
  } catch {
    return [];
  }
}

function saveReadingHistory(items: ReadingHistoryItem[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(
      HISTORY_STORAGE_KEY,
      JSON.stringify(items.slice(0, MAX_HISTORY_ITEMS))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function recordReadingProgress(
  brochureId: string,
  lastPage: number,
  totalPages: number
): ReadingHistoryItem[] {
  if (!brochureId) return loadReadingHistory();
  const safeTotal = Math.max(1, Math.floor(totalPages || 1));
  const safePage = Math.max(1, Math.min(safeTotal, Math.floor(lastPage || 1)));
  const current = loadReadingHistory().filter((item) => item.brochureId !== brochureId);
  const next: ReadingHistoryItem[] = [
    {
      brochureId,
      lastPage: safePage,
      totalPages: safeTotal,
      updatedAt: Date.now(),
    },
    ...current,
  ].slice(0, MAX_HISTORY_ITEMS);
  saveReadingHistory(next);
  return next;
}

export function removeReadingHistoryItem(brochureId: string): ReadingHistoryItem[] {
  const next = loadReadingHistory().filter((item) => item.brochureId !== brochureId);
  saveReadingHistory(next);
  return next;
}

export function loadUserStacks(): UserBookStack[] {
  if (!canUseStorage()) return [];
  try {
    const raw = window.localStorage.getItem(STACKS_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(
        (s): s is UserBookStack =>
          Boolean(s) &&
          typeof s.id === 'string' &&
          s.id.length > 0 &&
          typeof s.name === 'string' &&
          s.name.trim().length > 0 &&
          Array.isArray(s.brochureIds)
      )
      .map((s) => ({
        id: s.id,
        name: s.name.trim().slice(0, MAX_STACK_NAME_LEN),
        brochureIds: Array.from(
          new Set(s.brochureIds.filter((id): id is string => typeof id === 'string' && id.length > 0))
        ),
        createdAt: typeof s.createdAt === 'number' ? s.createdAt : Date.now(),
        updatedAt: typeof s.updatedAt === 'number' ? s.updatedAt : Date.now(),
      }))
      .sort((a, b) => b.updatedAt - a.updatedAt)
      .slice(0, MAX_STACK_COUNT);
  } catch {
    return [];
  }
}

function saveUserStacks(stacks: UserBookStack[]): void {
  if (!canUseStorage()) return;
  try {
    window.localStorage.setItem(
      STACKS_STORAGE_KEY,
      JSON.stringify(stacks.slice(0, MAX_STACK_COUNT))
    );
  } catch {
    // ignore storage quota errors
  }
}

export function createUserStack(name: string, initialBrochureId?: string): {
  stacks: UserBookStack[];
  created: UserBookStack | null;
} {
  const cleaned = name.trim().slice(0, MAX_STACK_NAME_LEN);
  const existing = loadUserStacks();
  if (!cleaned) return { stacks: existing, created: null };

  const now = Date.now();
  const id = `stack-${now.toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
  const created: UserBookStack = {
    id,
    name: cleaned,
    brochureIds: initialBrochureId ? [initialBrochureId] : [],
    createdAt: now,
    updatedAt: now,
  };
  const next = [created, ...existing].slice(0, MAX_STACK_COUNT);
  saveUserStacks(next);
  return { stacks: next, created };
}

export function renameUserStack(stackId: string, newName: string): UserBookStack[] {
  const cleaned = newName.trim().slice(0, MAX_STACK_NAME_LEN);
  const existing = loadUserStacks();
  if (!cleaned) return existing;

  const next = existing.map((stack) =>
    stack.id === stackId ? { ...stack, name: cleaned, updatedAt: Date.now() } : stack
  );
  saveUserStacks(next);
  return next;
}

export function deleteUserStack(stackId: string): UserBookStack[] {
  const next = loadUserStacks().filter((stack) => stack.id !== stackId);
  saveUserStacks(next);
  return next;
}

export function toggleBookInStack(stackId: string, brochureId: string): UserBookStack[] {
  const next = loadUserStacks().map((stack) => {
    if (stack.id !== stackId) return stack;
    const exists = stack.brochureIds.includes(brochureId);
    const brochureIds = exists
      ? stack.brochureIds.filter((id) => id !== brochureId)
      : [...stack.brochureIds, brochureId];
    return {
      ...stack,
      brochureIds,
      updatedAt: Date.now(),
    };
  });
  saveUserStacks(next);
  return next;
}

export function getStackIdsForBook(stacks: UserBookStack[], brochureId: string): string[] {
  return stacks.filter((stack) => stack.brochureIds.includes(brochureId)).map((stack) => stack.id);
}
