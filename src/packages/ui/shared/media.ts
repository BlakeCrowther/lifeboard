/* Media queries and device features the views and actions read. */
export const phoneLayout = matchMedia("(max-width:699px)");
export const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
/** The device has a share sheet (phones, Safari, Edge). */
export const canShare = (): boolean => typeof navigator.share === "function";
