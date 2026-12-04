import React, { useEffect, useId } from "react";
import { AlertCircle, ChevronDown, Info, Loader2 } from "lucide-react";
import { AlertType } from "@/ui-kit/types/ui";
import { useSearchableDropdown } from "../hooks/useSearchableDropdown";
import { SearchInput } from "./ui/SearchInput";
import { ProfileSelectOption } from "./ProfileSelectOption";
import styles from "./SearchableDropdown.module.css";
import fieldStyles from "./SearchableSelect.module.css";

const NO_OPTIONS_MESSAGE = "No hay opciones disponibles.";

export interface SearchableSelectOption {
  name: string;
  label: string;
}

export interface SearchableSelectNotice {
  type: AlertType;
  text: string;
  isLoading?: boolean;
}

export interface SearchableSelectProps {
  label: string;
  icon: React.ElementType;
  value: string;
  placeholder: string;
  options: readonly SearchableSelectOption[];
  notice?: SearchableSelectNotice;
  disabledHint?: string | null;
  className?: string;
  onOpenChange: (isOpen: boolean) => void;
  onSelect: (name: string) => void;
}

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
  placeholder,
  options,
  notice,
  disabledHint,
  className = "",
  onOpenChange,
  onSelect,
}) => {
  const idPrefix = useId();
  const { containerRef, triggerRef, close, ...search } = useSearchableDropdown<SearchableSelectOption>({
    items: options,
    pinnedCount: 0,
    onChoose: (optionIndex, matchingOptions) => {
      const option = matchingOptions[optionIndex];
      if (option) {
        onSelect(option.name);
      }
    },
  });

  const isDisabled = Boolean(disabledHint);

  useEffect(() => {
    onOpenChange(search.isOpen);
  }, [search.isOpen, onOpenChange]);

  useEffect(() => {
    if (isDisabled && search.isOpen) {
      close();
    }
  }, [isDisabled, search.isOpen, close]);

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

      <div className={fieldStyles.container} ref={containerRef} onKeyDown={search.handleContainerKeyDown}>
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

        {search.isOpen && (
          <div className={styles.dropdown}>
            <div className={styles.searchRow}>
              <SearchInput
                compact
                autoFocus
                value={search.query}
                onChange={search.changeQuery}
                onKeyDown={search.handleSearchKeyDown}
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
                      isSelected={option.name === value}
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
          </div>
        )}
      </div>
    </div>
  );
};
