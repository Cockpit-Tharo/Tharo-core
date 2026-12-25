/**
 * Shared layout budget calculation and deterministic bin-packing utilities for
 * DentalPagedForm and SalonPagedForm.
 *
 * Computes the true maximum body height from the outer inspector bounding
 * container (floating overlay max-height, docked workspace height, or mobile
 * sheet detent ceiling) rather than the content-hugging body viewport height,
 * preventing ResizeObserver shrink feedback loops when forms hug sparse pages.
 */

export const BLOCK_STACK_GAP_PX = 10;
export const SALON_FORM_STACK_GAP_PX = 8;
export const SALON_FORM_MOBILE_STACK_GAP_PX = 12;

export interface InspectorBoundingElements {
  inspectorRoot: HTMLElement | null;
  workspaceRoot: HTMLElement | null;
}

export interface ComputeInspectorBodyBudgetParams {
  formEl: HTMLElement | null;
  viewportEl: HTMLElement | null;
  hostEl: HTMLElement | null;
  bannerSelector: string;
  fallbackBudget?: number;
  stackGapPx?: number;
  slackPx?: number;
}

/**
 * Resolves the enclosing inspector root (`data-paged-form-root`, adaptive right
 * inspector, or `<aside>`) and its bounding workspace/viewport ancestor so ResizeObserver
 * can track container resizes independently of active-page content shrinkage.
 */
export function resolveInspectorBoundingElements(
  formEl: HTMLElement | null
): InspectorBoundingElements {
  if (!formEl) {
    return { inspectorRoot: null, workspaceRoot: null };
  }

  const inspectorRoot =
    formEl.closest<HTMLElement>(
      '[data-paged-form-root="true"], [data-adaptive-right-inspector="true"], aside'
    ) ?? formEl.parentElement;

  const workspaceRoot =
    formEl.closest<HTMLElement>(
      '#dental-os-workspace, #salon-os-workspace, #broker-os-workspace, #developer-os-workspace, #tharo-bento-viewport'
    ) ??
    inspectorRoot?.parentElement ??
    null;

  return { inspectorRoot, workspaceRoot };
}

/**
 * Resolves the true settled inner form width even on Frame 0 while a docked
 * `<motion.aside>` slides from `width: 0 -> 'auto'` by reading the fixed-width
 * inner drawer card (`inspectorRoot.firstElementChild`) minus horizontal padding.
 */
export function resolveInspectorInnerContentWidth(
  formEl: HTMLElement | null,
  viewportEl: HTMLElement | null,
  fallbackWidth: number = 312
): number {
  if (typeof window === 'undefined' || !formEl) {
    return fallbackWidth;
  }

  let paddingX = 28;
  if (viewportEl) {
    const vpStyle = window.getComputedStyle(viewportEl);
    const padL = parseFloat(vpStyle.paddingLeft);
    const padR = parseFloat(vpStyle.paddingRight);
    if (Number.isFinite(padL) && Number.isFinite(padR)) {
      paddingX = padL + padR;
    }
  }

  const { inspectorRoot } = resolveInspectorBoundingElements(formEl);
  const sheetContent = inspectorRoot?.querySelector<HTMLElement>('[data-salon-sheet-content="true"]') ?? null;
  const innerCard =
    sheetContent ||
    (inspectorRoot?.firstElementChild instanceof HTMLElement ? inspectorRoot.firstElementChild : null);

  const cardW = innerCard ? Math.round(innerCard.offsetWidth || innerCard.getBoundingClientRect().width) : 0;
  if (cardW >= 220) {
    return Math.max(200, Math.floor(cardW - paddingX));
  }

  const vpW = viewportEl ? Math.round(viewportEl.getBoundingClientRect().width) : 0;
  if (vpW >= 200) {
    return Math.max(200, Math.floor(vpW - paddingX));
  }

  return fallbackWidth;
}

/**
 * Resolves the enclosing inspector vertical ceiling in pixels independently of
 * active-page content shrinkage.
 */
export function resolveInspectorCeilingHeight(
  formEl: HTMLElement | null,
  fallbackCeiling: number = 570
): number {
  if (typeof window === 'undefined' || !formEl) {
    return fallbackCeiling;
  }
  const { inspectorRoot, workspaceRoot } = resolveInspectorBoundingElements(formEl);

  let cssMax: number | null = null;
  let sheetPaddingY = 0;
  if (inspectorRoot) {
    const rootStyle = window.getComputedStyle(inspectorRoot);
    const computedMax = rootStyle.maxHeight;
    if (computedMax && computedMax.endsWith('px')) {
      const parsed = parseFloat(computedMax);
      if (Number.isFinite(parsed) && parsed > 160) {
        cssMax = parsed;
      }
    }
    const padTop = parseFloat(rootStyle.paddingTop);
    const padBot = parseFloat(rootStyle.paddingBottom);
    sheetPaddingY =
      (Number.isFinite(padTop) ? padTop : 0) + (Number.isFinite(padBot) ? padBot : 0);
  }

  let parentCeiling: number | null = null;
  const vpHeight = window.visualViewport?.height ?? window.innerHeight;
  if (inspectorRoot?.getAttribute('data-inspector-mode') === 'sheet') {
    const kbRaw = parseFloat(window.getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset') || '0');
    const kbInset = Number.isFinite(kbRaw) ? kbRaw : 0;
    const innerH = window.innerHeight || vpHeight;
    // visualViewport.height already reflects keyboard shrink on iOS/Android; avoid double-subtracting kbInset
    const effectiveHeight = Math.min(innerH - kbInset, vpHeight);
    parentCeiling = Math.max(240, Math.round(effectiveHeight - 28));
  } else if (inspectorRoot?.getAttribute('data-adaptive-right-inspector') === 'true') {
    parentCeiling =
      workspaceRoot && workspaceRoot.clientHeight > 180
        ? workspaceRoot.clientHeight - 24
        : vpHeight - 140;
  } else if (inspectorRoot?.parentElement && inspectorRoot.parentElement.clientHeight > 180) {
    parentCeiling = inspectorRoot.parentElement.clientHeight;
  } else if (workspaceRoot && workspaceRoot.clientHeight > 180) {
    parentCeiling = workspaceRoot.clientHeight - 24;
  } else {
    parentCeiling = vpHeight - 152;
  }

  const rawCeiling =
    cssMax !== null && parentCeiling !== null
      ? Math.min(cssMax, parentCeiling)
      : cssMax ?? parentCeiling ?? fallbackCeiling;
  return Math.max(200, Math.round(rawCeiling - sheetPaddingY));
}

/**
 * Computes the maximum scrollable-free vertical pixel budget available for form
 * blocks on a single page, measured from the inspector root's upper ceiling minus
 * actual header/footer/padding/banner chrome.
 */
export function computeInspectorBodyBudget({
  formEl,
  viewportEl,
  hostEl,
  bannerSelector,
  fallbackBudget = 440,
  stackGapPx = BLOCK_STACK_GAP_PX,
  slackPx = 8,
}: ComputeInspectorBodyBudgetParams): number {
  if (typeof window === 'undefined' || !formEl || !viewportEl || !hostEl) {
    return fallbackBudget;
  }

  const { inspectorRoot } = resolveInspectorBoundingElements(formEl);
  const maxRootHeight = resolveInspectorCeilingHeight(formEl, fallbackBudget + 130);

  let headerChrome = 56;
  if (inspectorRoot) {
    const rootRect = inspectorRoot.getBoundingClientRect();
    const formRect = formEl.getBoundingClientRect();
    if (rootRect.height > 0 && formRect.top >= rootRect.top) {
      const delta = Math.round(formRect.top - rootRect.top);
      headerChrome = Math.max(0, Math.min(180, delta));
    }
  }

  const footerEl = formEl.querySelector<HTMLElement>('[data-paged-form-footer="true"]');
  const footerChrome = footerEl && footerEl.offsetHeight > 0 ? footerEl.offsetHeight : 56;

  const vpStyle = window.getComputedStyle(viewportEl);
  const padTop = parseFloat(vpStyle.paddingTop);
  const padBottom = parseFloat(vpStyle.paddingBottom);
  const paddingY =
    (Number.isFinite(padTop) ? padTop : 12) + (Number.isFinite(padBottom) ? padBottom : 12);

  const bannerEl = hostEl.querySelector<HTMLElement>(bannerSelector);
  const bannerHeight = bannerEl ? bannerEl.offsetHeight + stackGapPx : 0;

  // Subpixel slack prevents false page breaks when blocks fit tightly at integer rounding
  const rawBodyMax =
    maxRootHeight - headerChrome - footerChrome - paddingY - bannerHeight + slackPx;

  return Math.max(180, Math.floor(rawBodyMax));
}

/**
 * Packs ordered form block heights strictly sequentially (`0..N-1`) into pages
 * bounded by `availableBudget` without reordering inputs or leaving avoidable gaps.
 */
export function packPagedFormBlocks(
  heights: readonly number[],
  availableBudget: number,
  stackGapPx: number = BLOCK_STACK_GAP_PX
): number[][] {
  if (heights.length === 0) return [[]];

  const safeBudget = Math.max(120, availableBudget);
  const computed: number[][] = [];
  let currentIndices: number[] = [];
  let currentHeight = 0;

  for (let i = 0; i < heights.length; i++) {
    const rawH = heights[i];
    const h = Number.isFinite(rawH) && rawH > 0 ? rawH : 54;
    const gap = currentIndices.length > 0 ? stackGapPx : 0;

    if (currentIndices.length > 0 && currentHeight + gap + h > safeBudget) {
      computed.push(currentIndices);
      currentIndices = [i];
      currentHeight = h;
    } else {
      currentIndices.push(i);
      currentHeight += gap + h;
    }
  }

  if (currentIndices.length > 0) {
    computed.push(currentIndices);
  }

  return computed.length > 0 ? computed : [heights.map((_, idx) => idx)];
}
