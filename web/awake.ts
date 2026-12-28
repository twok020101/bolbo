/**
 * Keeps the screen from going dark while nobody touches it, until the answer is released. Not every phone offers it, and
 * it can refuse on a low battery.
 */
export const keepScreenOn = async (): Promise<WakeLockSentinel | undefined> =>
  navigator.wakeLock?.request('screen').catch(() => undefined);
