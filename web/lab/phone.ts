type AndroidHints = {
  getHighEntropyValues(names: string[]): Promise<{ model?: string; platformVersion?: string }>;
};
declare global {
  interface Navigator {
    /** Chrome only. It hides the phone's model from the ordinary browser name. */
    userAgentData?: AndroidHints;
    /** iPhone only. */
    standalone?: boolean;
  }
}

/** The phone, the browser, and if it was opened from the home screen, as plain text. */
export async function describePhone(): Promise<string> {
  const hints = await navigator.userAgentData?.getHighEntropyValues(['model', 'platformVersion']);
  const model = hints?.model ? `${hints.model}, Android ${hints.platformVersion}. ` : '';
  const fromHome = navigator.standalone || matchMedia('(display-mode: standalone)').matches;
  return `Phone and browser: ${model}${navigator.userAgent}
Opened from the home screen: ${fromHome ? 'yes' : 'no'}`;
}
