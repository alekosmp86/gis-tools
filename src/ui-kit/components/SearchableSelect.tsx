import React, { useEffect, useId } from "react";
import { createPortal } from "react-dom";
import { AlertCircle, ChevronDown, Info, Loader2 } from "lucide-react";
import { AlertType } from "@/ui-kit/types/ui";
import { useFloatingMenu } from "../hooks/useFloatingMenu";
import { useSearchableDropdown } from "../hooks/useSearchableDropdown";
import { SearchInput } from "./ui/SearchInput";
import { ProfileSelectOption } from "./ProfileSelectOption";
import styles from "./SearchableDropdown.module.css";
import fieldStyles from "./SearchableSelect.module.css";

const NO_OPTIONS_MESSAGE = "No hay opciones disponibles.";

export interface SearchableSelectOption {
  name: string;
  label: string;
  /** Short text shown as a tag on the option (e.g. a suggestion); the option is highlighted when set. */
  badge?: string;
}

export interface SearchableSelectNotice {
  type: AlertType;
  text: string;
  isLoading?: boolean;
}

export interface SearchableSelectProps {
  label: string;
  icon: React.ElementType;
  /** The text shown on the closed trigger. */
  value: string;
  /** The `name` of the chosen option, marked as selected in the list; defaults to nothing marked. */
  selectedName?: string;
  placeholder: string;
  options: readonly SearchableSelectOption[];
  notice?: SearchableSelectNotice;
  disabledHint?: string | null;
  className?: string;
  onOpenChange: (isOpen: boolean) => void;
  onSelect: (name: string) => void;
}

/**
 * A searchable select. The open list is portalled to document.body (fixed under the trigger), so it is never clipped by a scrolling
 * ancestor. It is not usable inside a dialog opened with showModal(): the portal sits outside the dialog's top layer.
 */

const emptyMessageOf = (query: string): string =>
  query.trim() === "" ? NO_OPTIONS_MESSAGE : `Sin resultados para «${query.trim()}»`;

function NoticeLine({ notice }: { notice: SearchableSelectNotice }) {
  const Icon = notice.isLoading ? Loader2 : notice.type === AlertType.ERROR ? AlertCircle : Info;
  const toneClass = notice.type === AlertType.ERROR ? fieldStyles.noticeError : "";
  return (
    <div className={`${fieldStyles.notice} ${toneClass}`} role="status">
      <Icon size={14} className={notice.isLoading ? fieldStyles.spin : undefined} />
      <span>{notice.text}</span>
    </div>
  );
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  label,
  icon: Icon,
  value,
  selectedName,
  placeholder,
  options,
  notice,
  disabledHint,
  className = "",
  onOpenChange,
  onSelect,
}) => {
  const idPrefix = useId();
  const isDisabled = Boolean(disabledHint);
  const { containerRef, triggerRef, menuRef, ...search } = useSearchableDropdown<SearchableSelectOption>({
    items: options,
    pinnedCount: 0,
    isDisabled,
    onOpenChange,
    onChoose: (optionIndex, matchingOptions) => {
      const option = matchingOptions[optionIndex];
      if (option) {
        onSelect(option.name);
      }
    },
  });
  useFloatingMenu(search.isOpen, triggerRef, menuRef, search.close);
  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Tab") {
      search.close();
      triggerRef.current?.focus();
      return;
    }
    search.handleSearchKeyDown(event);
  };
  useEffect(() => {
    if (search.isOpen) menuRef.current?.querySelector("input")?.focus({ preventScroll: true });
  }, [search.isOpen, menuRef]);

  const labelId = `${idPrefix}-label`;
  const valueId = `${idPrefix}-value`;
  const triggerId = `${idPrefix}-trigger`;
  const hintId = `${idPrefix}-hint`;
  const optionId = (index: number) => `${idPrefix}-option-${index}`;

  return (
    <div className={`${fieldStyles.field} ${className}`}>
      <label id={labelId} htmlFor={triggerId} className={fieldStyles.label}>
        <Icon size={14} />
        <span>{label}</span>
      </label>

      <div className={fieldStyles.container} ref={containerRef} onKeyDown={search.handleContainerKeyDown} onBlur={search.handleContainerBlur}>
        <button
          id={triggerId}
          ref={triggerRef}
          type="button"
          className={`${fieldStyles.trigger} ${search.isOpen ? styles.triggerOpen : ""}`}
          onClick={search.toggle}
          aria-haspopup="listbox"
          aria-expanded={search.isOpen}
          aria-labelledby={`${labelId} ${valueId}`}
          aria-describedby={isDisabled ? hintId : undefined}
          disabled={isDisabled}
        >
          <span id={valueId} className={`${styles.triggerText} ${value ? "" : fieldStyles.placeholder}`}>
            {value || placeholder}
          </span>
          <ChevronDown size={16} className={`${styles.chevron} ${search.isOpen ? styles.chevronOpen : ""}`} />
        </button>

        {disabledHint && (
          <div id={hintId} className={fieldStyles.hint}>
            <Info size={14} />
            <span>{disabledHint}</span>
          </div>
        )}

        {search.isOpen && createPortal(
          <div ref={menuRef} className={`${styles.dropdown} ${styles.dropdownFloating}`}>
            <div className={styles.searchRow}>
              <SearchInput
                compact
                value={search.query}
                onChange={search.changeQuery}
                onKeyDown={handleSearchKeyDown}
                ariaLabel={`Buscar en ${label}`}
                ariaActiveDescendant={search.activeIndex >= 0 ? optionId(search.activeIndex) : undefined}
              />
            </div>

            {notice ? (
              <NoticeLine notice={notice} />
            ) : (
              <>
                <div className={styles.options} role="listbox">
                  {search.matchingItems.map((option, index) => (
                    <ProfileSelectOption
                      key={option.name}
                      id={optionId(index)}
                      icon={null}
                      label={option.label}
                      badge={option.badge}
                      isSelected={option.name === (selectedName ?? value)}
                      isHighlighted={search.activeIndex === index}
                      onSelect={() => search.choose(index)}
                    />
                  ))}
                </div>
                {search.matchingItems.length === 0 && (
                  <div className={styles.emptyMessage} role="status">
                    {emptyMessageOf(search.query)}
                  </div>
                )}
              </>
            )}
          </div>,
          document.body
        )}
      </div>
    </div>
  );
};
