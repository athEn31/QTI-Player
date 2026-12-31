export function shouldTriggerFeedback(toolKey: string, interval = 1, once = false): boolean {
  try {
    const countKey = `qti_fb_count_${toolKey}`;
    const next = (Number(sessionStorage.getItem(countKey)) || 0) + 1;
    sessionStorage.setItem(countKey, String(next));
    if (once) return next === interval;
    return next % interval === 0;
  } catch {
    return false;
  }
}
