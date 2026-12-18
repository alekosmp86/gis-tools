import { useEffect, useRef, useState } from "react";
import type React from "react";
import { filterByName } from "@/core/common/filterByName";
import { NO_HIGHLIGHT, highlightAfterArrow, highlightAfterFilter } from "./searchableNavigation";

const KEYS = {
  down: "ArrowDown",
  up: "ArrowUp",
  enter: "Enter",
  escape: "Escape",
} as const;

export interface UseSearchableDropdownArgs<TItem extends { name: string }> {
  items: ReadonlyArray<TItem>;
  pinnedCount: number;
  onChoose: (optionIndex: number, matchingItems: TItem[]) => void;
  onOpenChange?: (isOpen: boolean) => void;
  isDisabled?: boolean;
}

/**
 * State and keyboard behaviour of a searchable dropdown. Visible options are `pinnedCount` leading
 * options followed by the items whose name matches the query.
 */
export function useSearchableDropdown<TItem extends { name: string }>({
  items,
  pinnedCount,
  onChoose,
  onOpenChange,
  isDisabled = false,
}: UseSearchableDropdownArgs<TItem>) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [highlightedIndex, setHighlightedIndex] = useState(NO_HIGHLIGHT);
  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);

  if (isDisabled && isOpen) {
    setIsOpen(false);
    setQuery("");
    setHighlightedIndex(NO_HIGHLIGHT);
  }

  const matchingItems = filterByName(items, query);
  const optionCount = pinnedCount + matchingItems.length;
  const activeIndex = Math.min(highlightedIndex, optionCount - 1);

  const close = () => {
    if (isOpen) {
      onOpenChange?.(false);
    }
    setIsOpen(false);
    setQuery("");
    setHighlightedIndex(NO_HIGHLIGHT);
  };

  const closeRef = useRef(close);
  useEffect(() => {
    closeRef.current = close;
  });

  const isInside = (node: Node): boolean =>
    (containerRef.current?.contains(node) ?? false) || (menuRef.current?.contains(node) ?? false);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      if (containerRef.current !== null && !isInside(target)) {
        closeRef.current();
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const toggle = () => {
    if (isOpen) {
      close();
    } else {
      setIsOpen(true);
      onOpenChange?.(true);
    }
  };

  const changeQuery = (nextQuery: string) => {
    setQuery(nextQuery);
    setHighlightedIndex(highlightAfterFilter(pinnedCount, nextQuery, filterByName(items, nextQuery).length));
  };

  const choose = (optionIndex: number) => {
    onChoose(optionIndex, matchingItems);
    close();
  };

  const closeAndFocusTrigger = () => {
    close();
    triggerRef.current?.focus();
  };

  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === KEYS.down || event.key === KEYS.up) {
      event.preventDefault();
      setHighlightedIndex(highlightAfterArrow(activeIndex, event.key, optionCount));
    } else if (event.key === KEYS.enter) {
      event.preventDefault();
      if (activeIndex !== NO_HIGHLIGHT) {
        choose(activeIndex);
      }
    }
  };

  const handleContainerKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === KEYS.escape && isOpen) {
      event.stopPropagation();
      closeAndFocusTrigger();
    }
  };

  const handleContainerBlur = (event: React.FocusEvent) => {
    const nextFocused = event.relatedTarget;
    if (isOpen && nextFocused instanceof Node && !isInside(nextFocused)) {
      close();
    }
  };

  return {
    isOpen,
    query,
    matchingItems,
    activeIndex,
    containerRef,
    triggerRef,
    menuRef,
    close,
    toggle,
    changeQuery,
    choose,
    handleSearchKeyDown,
    handleContainerKeyDown,
    handleContainerBlur,
  };
}
