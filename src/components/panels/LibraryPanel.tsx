import { useRef, useState, type TouchEvent } from 'react';
import { useWorkspaceStore, type LibraryTab } from '../../store/workspaceStore';
import { useFigureStore } from '../../store/figureStore';
import { isCreatureBody } from '../../engine/creatures/creatureJoints';
import { IconButton } from '../common/IconButton';
import { BodyTab } from './BodyTab';
import { ItemsTab } from './ItemsTab';
import { LibrarySearch } from './LibrarySearch';
import { PosesTab } from './PoseLibraryPanel';
import { SceneTab } from './SceneTab';

const ALL_TABS: { id: LibraryTab; label: string }[] = [
  { id: 'body', label: 'Body' },
  { id: 'poses', label: 'Poses' },
  { id: 'items', label: 'Items' },
  { id: 'scene', label: 'Scene' },
];

/**
 * The library: the body (with hair, arms and hands), poses, items and the scene. Left sidebar on
 * desktop, bottom sheet on mobile (one sheet at a time — docs/MOBILE_UX.md). The sheet has a fixed
 * height, so switching tabs never makes it jump.
 */
export function LibraryPanel() {
  const open = useWorkspaceStore((s) => s.libraryOpen);
  const setOpen = useWorkspaceStore((s) => s.setLibraryOpen);
  const chosen = useWorkspaceStore((s) => s.libraryTab);
  const setTab = useWorkspaceStore((s) => s.setLibraryTab);
  // A creature (Phase 14) holds and wears nothing yet: no Items tab for it.
  const creature = useFigureStore((s) => isCreatureBody(s.bodyModelId));
  const TABS = creature ? ALL_TABS.filter((t) => t.id !== 'items') : ALL_TABS;
  const tab = TABS.some((t) => t.id === chosen) ? chosen : 'body';

  const swipe = useRef<{ x: number; y: number; t: number; row: HTMLElement | null } | null>(null);
  const content = useRef<HTMLDivElement>(null);
  /** The one search across every tab (null: closed). */
  const [query, setQuery] = useState<string | null>(null);

  if (!open) return null;

  // Touch swipes (docs/MOBILE_UX.md): on a tab row, along that row (past its
  // end, on to the next section); anywhere else on the sheet, to the next or
  // previous tab. Taps are untouched: only a quick, mostly sideways move of
  // 60 px or more counts. Not from sliders, text fields or other things that
  // scroll sideways.
  const onTouchStart = (e: TouchEvent) => {
    if (query !== null) return void (swipe.current = null); // results don't swipe between tabs
    const el = e.target as HTMLElement;
    const row = el.closest<HTMLElement>('[role="tablist"]');
    const blocked = e.touches.length !== 1 || el.closest('input, select, textarea, [role="slider"], [data-no-swipe]') || (!row && scrollsSideways(el));
    swipe.current = blocked ? null : { x: e.touches[0]!.clientX, y: e.touches[0]!.clientY, t: e.timeStamp, row };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const start = swipe.current;
    swipe.current = null;
    const end = e.changedTouches[0];
    if (!start || !end) return;
    const dx = end.clientX - start.x;
    const dy = end.clientY - start.y;
    if (Math.abs(dx) < 60 || Math.abs(dx) < 1.5 * Math.abs(dy) || e.timeStamp - start.t > 800) return;
    const dir = dx < 0 ? 1 : -1;
    swipeCount++; // a newer swipe cancels the last one's follow-up steps
    const sheet = e.currentTarget as HTMLElement;
    const moved = start.row ? stepRow(sheet, start.row, dir) : stepTab(dir);
    if (moved) slideIn(content.current, dir);
  };
  const stepTab = (dir: 1 | -1): boolean => {
    const next = TABS[TABS.findIndex((t) => t.id === tab) + dir];
    if (next) setTab(next.id);
    return Boolean(next);
  };

  return (
    <aside
      data-testid="pose-library"
      aria-label="Library"
      onTouchStart={onTouchStart}
      onTouchEnd={onTouchEnd}
      onTouchCancel={() => (swipe.current = null)}
      className="order-last flex h-[52%] shrink-0 flex-col rounded-t-xl border-t border-line bg-surface shadow-[0_-8px_24px_rgba(0,0,0,0.25)] md:order-first md:h-auto md:w-80 md:rounded-none md:border-t-0 md:border-r md:shadow-none"
    >
      <div className="flex items-center justify-between gap-1 border-b border-line pl-2 pr-2">
        {query !== null ? (
          <input
            type="search"
            autoFocus
            data-testid="library-search"
            aria-label="Search the library"
            placeholder="Search everything…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') {
                e.stopPropagation();
                setQuery(null);
              }
            }}
            className="my-1.5 h-8 min-w-0 flex-1 rounded-md border border-line bg-surface-raised px-2 text-sm text-fg placeholder:text-fg-subtle focus:border-accent focus:outline-none"
          />
        ) : (
        <div role="tablist" aria-label="Library sections" className="flex min-w-0 touch-pan-y overflow-x-auto">
          {TABS.map((t) => (
            <button
              key={t.id}
              type="button"
              role="tab"
              aria-selected={tab === t.id}
              data-testid={`library-tab-${t.id}`}
              onClick={() => setTab(t.id)}
              className={`h-11 shrink-0 border-b-2 px-1.5 text-[13px] font-semibold ${
                tab === t.id ? 'border-accent text-fg' : 'border-transparent text-fg-muted hover:text-fg'
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>
        )}
        <div className="flex shrink-0 items-center">
          <IconButton
            icon={query !== null ? 'close' : 'search'}
            label={query !== null ? 'Close the search' : 'Search the whole library'}
            data-testid="library-search-toggle"
            onClick={() => setQuery(query !== null ? null : '')}
          />
          {query === null && <IconButton icon="close" label="Close library" onClick={() => setOpen(false)} />}
        </div>
      </div>
      <div ref={content} className="flex min-h-0 flex-1 flex-col">
        {query !== null ? (
          <LibrarySearch query={query} />
        ) : (
          <>
            {tab === 'poses' && <PosesTab />}
            {tab === 'items' && <ItemsTab />}
            {tab === 'body' && <BodyTab />}
            {tab === 'scene' && <SceneTab />}
          </>
        )}
      </div>
    </aside>
  );
}

/**
 * Steps a tab row (`row`) one tab along. Past either end it steps the row
 * above instead (Body → Hands → Hastas … Skin, then Poses), and the rows
 * between, entered on the way, start at their first tab going forwards and
 * their last going back, so swiping walks every section in order.
 */
function stepRow(sheet: HTMLElement, row: HTMLElement, dir: 1 | -1): boolean {
  const lists = tabLists(sheet);
  for (let k = lists.indexOf(row); k >= 0; k--) {
    const tabs = tabsOf(lists[k]!);
    const next = tabs[tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true') + dir];
    if (!next) continue;
    next.click();
    reveal(next);
    if (lists[k] !== row) enterInner(sheet, lists.slice(0, k + 1), dir, lists.indexOf(row) - k);
    return true;
  }
  return false;
}

/** The sheet's content slides in from the side it was swiped from. */
function slideIn(el: HTMLElement | null, dir: 1 | -1): void {
  if (!el?.animate || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
  el.animate([{ opacity: 0.5, transform: `translateX(${dir * 28}px)` }, { opacity: 1, transform: 'none' }], { duration: 160, easing: 'ease-out' });
}

/** After a step, rows that appeared under it start at their first (forwards) or last (back) tab. */
let swipeCount = 0;

function enterInner(sheet: HTMLElement, outer: HTMLElement[], dir: 1 | -1, depth: number, token = swipeCount): void {
  if (depth === 0) return;
  setTimeout(() => {
    if (token !== swipeCount) return;
    const inner = tabLists(sheet).filter((l) => !outer.includes(l))[0];
    if (!inner) return;
    const tabs = tabsOf(inner);
    const target = dir === 1 ? tabs[0] : tabs[tabs.length - 1];
    if (target && target.getAttribute('aria-selected') !== 'true') target.click();
    if (target) reveal(target);
    enterInner(sheet, [...outer, inner], dir, depth - 1, token);
  }, 0);
}

const tabLists = (sheet: HTMLElement) => [...sheet.querySelectorAll<HTMLElement>('[role="tablist"]')].filter((l) => l.offsetParent !== null);
const tabsOf = (list: HTMLElement) => [...list.querySelectorAll<HTMLElement>('[role="tab"]')];
const reveal = (el: HTMLElement) => el.scrollIntoView?.({ block: 'nearest', inline: 'nearest' });

/** Whether a touch on `el` is inside something that scrolls sideways (that scroll wins over the tab swipe). */
function scrollsSideways(el: HTMLElement | null): boolean {
  for (let n = el; n && n.tagName !== 'ASIDE'; n = n.parentElement) {
    if (n.scrollWidth > n.clientWidth + 1 && /(auto|scroll)/.test(getComputedStyle(n).overflowX)) return true;
  }
  return false;
}
