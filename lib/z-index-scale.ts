 /** Z-index scale for Gemini Nexus — ordered layers, never overlap by accident.
  *  All components should reference these named values instead of raw numbers.
  */
 export const Z = {
  /** Page background / fixed decorative elements */
  base: 0,
  /** Header, sticky bars, fixed backgrounds */
  header: 10,
  /** Main content, inside-scroll areas */
  content: 20,
  /** Dropdowns, popovers, tooltips that appear above content */
  overlay: 30,
  /** Modals, cookies banners, confirmation panels */
  modal: 40,
  /** Chat widget, permanent floating actions */
  chat: 50,
  /** Toast notifications, temporary popups */
  toast: 60,
  /** Page cursor / always-on-top decorative */
  cursor: 9999,
} as const
export type ZKey = keyof typeof Z