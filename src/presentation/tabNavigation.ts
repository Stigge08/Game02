export type TabFocusTarget = Pick<HTMLButtonElement, "focus">;

/** Move focus within a tablist using the standard arrow/Home/End keys. */
export function moveTabFocus(
  event: Pick<KeyboardEvent, "key" | "preventDefault">,
  tabs: readonly TabFocusTarget[],
  currentIndex: number,
): number | undefined {
  if (tabs.length === 0) return undefined;
  let nextIndex: number;
  switch (event.key) {
    case "ArrowLeft":
      nextIndex = (currentIndex + tabs.length - 1) % tabs.length;
      break;
    case "ArrowRight":
      nextIndex = (currentIndex + 1) % tabs.length;
      break;
    case "Home":
      nextIndex = 0;
      break;
    case "End":
      nextIndex = tabs.length - 1;
      break;
    default:
      return undefined;
  }
  event.preventDefault();
  tabs[nextIndex].focus();
  return nextIndex;
}
