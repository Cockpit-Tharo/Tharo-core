/**
 * Isolated Wedding OS layout budget calculation and deterministic bin-packing
 * utilities for `WeddingPagedForm`.
 *
 * Tracks the true maximum height of `#wedding-os-workspace`, floating right
 * inspectors, and mobile sheets independently of active-page content shrinkage.
 */

export const WEDDING_BLOCK_STACK_GAP_PX = 10;
export const WEDDING_FORM_STACK_GAP_PX = 8;
export const WEDDING_FORM_MOBILE_STACK_GAP_PX = 12;

export interface WeddingInspectorBoundingElements {
  inspectorRoot: HTMLElement | null;
  workspaceRoot: HTMLElement | null;
}

export interface ComputeWeddingBodyBudgetParams {
  formEl: HTMLElement | null;
  viewportEl: HTMLElement | null;
  hostEl: HTMLElement | null;
  bannerSelector: string;
  fallbackBudget?: number;
  stackGapPx?: number;
  slackPx?: number;
}

export function resolveWeddingInspectorBoundingElements(
  formEl: HTMLElement | null
): WeddingInspectorBoundingElements {
  if (!formEl) {
    return { inspectorRoot: null, workspaceRoot: null };
  }

  const inspectorRoot =
    formEl.closest<HTMLElement>(
      '[data-paged-form-root="true"], [data-adaptive-right-inspector="true"], aside'
    ) ?? formEl.parentElement;

  const workspaceRoot =
    formEl.closest<HTMLElement>(
      '#wedding-os-workspace, #wedding-chats-workspace, [data-tharo-workspace="true"], #tharo-bento-viewport'
    ) ??
    inspectorRoot?.parentElement ??
    null;

  return { inspectorRoot, workspaceRoot };
}

export function resolveWeddingInnerContentWidth(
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

  const { inspectorRoot } = resolveWeddingInspectorBoundingElements(formEl);
  const sheetContent =
    inspectorRoot?.querySelector<HTMLElement>('[data-salon-sheet-content="true"]') ?? null;
  const innerCard =
    sheetContent ||
    (inspectorRoot?.firstElementChild instanceof HTMLElement
      ? inspectorRoot.firstElementChild
      : null);

  const cardW = innerCard
    ? Math.round(innerCard.offsetWidth || innerCard.getBoundingClientRect().width)
    : 0;
  if (cardW >= 220) {
    return Math.max(200, Math.floor(cardW - paddingX));
  }

  const vpW = viewportEl ? Math.round(viewportEl.getBoundingClientRect().width) : 0;
  if (vpW >= 200) {
    return Math.max(200, Math.floor(vpW - paddingX));
  }

  return fallbackWidth;
}

export function resolveWeddingInspectorCeilingHeight(
  formEl: HTMLElement | null,
  fallbackCeiling: number = 620
): number {
  if (typeof window === 'undefined' || !formEl) {
    return fallbackCeiling;
  }
  const { inspectorRoot, workspaceRoot } = resolveWeddingInspectorBoundingElements(formEl);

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
    const kbRaw = parseFloat(
      window.getComputedStyle(document.documentElement).getPropertyValue('--keyboard-inset') || '0'
    );
    const kbInset = Number.isFinite(kbRaw) ? kbRaw : 0;
    const innerH = window.innerHeight || vpHeight;
    const effectiveHeight = Math.min(innerH - kbInset, vpHeight);
    parentCeiling = Math.max(260, Math.round(effectiveHeight - 28));
  } else if (inspectorRoot?.getAttribute('data-adaptive-right-inspector') === 'true') {
    parentCeiling =
      workspaceRoot && workspaceRoot.clientHeight > 180
        ? workspaceRoot.clientHeight - 24
        : vpHeight - 132;
  } else if (inspectorRoot?.parentElement && inspectorRoot.parentElement.clientHeight > 180) {
    parentCeiling = inspectorRoot.parentElement.clientHeight;
  } else if (workspaceRoot && workspaceRoot.clientHeight > 180) {
    parentCeiling = workspaceRoot.clientHeight - 24;
  } else {
    parentCeiling = vpHeight - 140;
  }

  const rawCeiling =
    cssMax !== null && parentCeiling !== null
      ? Math.min(cssMax, parentCeiling)
      : cssMax ?? parentCeiling ?? fallbackCeiling;
  return Math.max(220, Math.round(rawCeiling - sheetPaddingY));
}

export function computeWeddingInspectorBodyBudget({
  formEl,
  viewportEl,
  hostEl,
  bannerSelector,
  fallbackBudget = 480,
  stackGapPx = WEDDING_BLOCK_STACK_GAP_PX,
  slackPx = 8,
}: ComputeWeddingBodyBudgetParams): number {
  if (typeof window === 'undefined' || !formEl || !viewportEl || !hostEl) {
    return fallbackBudget;
  }

  const { inspectorRoot } = resolveWeddingInspectorBoundingElements(formEl);
  const maxRootHeight = resolveWeddingInspectorCeilingHeight(formEl, fallbackBudget + 130);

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

  const rawBodyMax =
    maxRootHeight - headerChrome - footerChrome - paddingY - bannerHeight + slackPx;

  return Math.max(200, Math.floor(rawBodyMax));
}

export function packWeddingPagedFormBlocks(
  heights: readonly number[],
  availableBudget: number,
  stackGapPx: number = WEDDING_BLOCK_STACK_GAP_PX
): number[][] {
  if (heights.length === 0) return [[]];

  const safeBudget = Math.max(140, availableBudget);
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
