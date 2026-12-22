// Page navigation math shared by the reader (desktop shows spreads, mobile shows single pages).
export function spreadLeft(page: number): number {
  const p = Math.max(1, Math.floor(page));
  return p % 2 === 1 ? p : p - 1;
}

export function navTarget(page: number, dir: "next" | "prev", isMobile: boolean): number {
  const step = isMobile ? 1 : 2;
  const base = isMobile ? page : spreadLeft(page);
  return dir === "next" ? base + step : base - step;
}

export function navBounds(page: number, tailPage: number, isMobile: boolean) {
  return {
    atStart: isMobile ? page <= 1 : spreadLeft(page) <= 1,
    atEnd: isMobile ? page >= tailPage : spreadLeft(page) >= spreadLeft(tailPage),
  };
}

/** Rule for reconciling a refetch with what is on screen: never move the reader past the last page. */
export function clampPage(requested: number, tailPage: number): number {
  return Math.min(Math.max(1, Math.floor(requested)), Math.max(1, tailPage));
}
