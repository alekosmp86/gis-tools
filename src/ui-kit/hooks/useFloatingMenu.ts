import { useLayoutEffect, useRef } from "react";
import type React from "react";

const GAP_PX = 6;
const VIEWPORT_MARGIN_PX = 8;
const MIN_ROOM_BELOW_PX = 160;
const MAX_MENU_HEIGHT_PX = 240;

/**
 * Places a fixed-position menu under its trigger, or above it when the space below is short, and keeps it there on scroll and resize.
 * The menu is positioned on the element itself, so the open menu never scrolls the page or the list that holds the trigger.
 */
export function useFloatingMenu(
  isOpen: boolean,
  triggerRef: React.RefObject<HTMLElement | null>,
  menuRef: React.RefObject<HTMLElement | null>,
  onTriggerHidden: () => void
): void {
  const hiddenRef = useRef(onTriggerHidden);
  useLayoutEffect(() => {
    hiddenRef.current = onTriggerHidden;
  });
  useLayoutEffect(() => {
    if (!isOpen) return;
    const place = () => {
      const trigger = triggerRef.current;
      const menu = menuRef.current;
      if (trigger === null || menu === null) return;
      const rect = trigger.getBoundingClientRect();
      if (rect.bottom <= 0 || rect.top >= window.innerHeight) {
        hiddenRef.current();
        return;
      }
      const spaceBelow = window.innerHeight - rect.bottom - VIEWPORT_MARGIN_PX;
      const spaceAbove = rect.top - VIEWPORT_MARGIN_PX;
      const openAbove = spaceBelow < MIN_ROOM_BELOW_PX && spaceAbove > spaceBelow;
      const room = openAbove ? spaceAbove : spaceBelow;
      menu.style.left = `${rect.left}px`;
      menu.style.width = `${rect.width}px`;
      menu.style.maxHeight = `${Math.max(0, Math.min(MAX_MENU_HEIGHT_PX, room - GAP_PX))}px`;
      if (openAbove) {
        menu.style.top = "auto";
        menu.style.bottom = `${window.innerHeight - rect.top + GAP_PX}px`;
      } else {
        menu.style.bottom = "auto";
        menu.style.top = `${rect.bottom + GAP_PX}px`;
      }
    };
    place();
    window.addEventListener("scroll", place, true);
    window.addEventListener("resize", place);
    return () => {
      window.removeEventListener("scroll", place, true);
      window.removeEventListener("resize", place);
    };
  }, [isOpen, triggerRef, menuRef]);
}
