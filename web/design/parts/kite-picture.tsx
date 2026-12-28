/** The whole kite. It flies on the Tell screen, and rests at the end of what was read. */
export const KitePicture = () => (
  <svg class="bones" viewBox="0 0 240 240" aria-hidden="true">
    <path d="M120 0L0 120H120z" fill="var(--yellow)" />
    <path d="M120 0L240 120H120z" fill="var(--rani)" />
    <path d="M240 120L120 240V120z" fill="var(--yellow-shade)" />
    <path d="M0 120L120 240V120z" fill="var(--rani-shade)" />
    <path d="M120 236l-26 40h52z" fill="var(--rani)" />
    <path
      d="M120 2V238M2 120Q120 22 238 120"
      fill="none"
      stroke="var(--ink)"
      stroke-width="3"
      stroke-linecap="round"
    />
  </svg>
);
