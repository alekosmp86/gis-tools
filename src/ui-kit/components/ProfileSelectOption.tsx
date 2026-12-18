import React from "react";
import { Check } from "lucide-react";
import styles from "./SearchableDropdown.module.css";

interface ProfileSelectOptionProps {
  id: string;
  icon: React.ReactNode;
  label: string;
  badge?: string;
  isSelected: boolean;
  isHighlighted: boolean;
  onSelect: () => void;
}

export const ProfileSelectOption: React.FC<ProfileSelectOptionProps> = ({
  id,
  icon,
  label,
  badge,
  isSelected,
  isHighlighted,
  onSelect,
}) => (
  <button
    id={id}
    type="button"
    tabIndex={-1}
    className={`${styles.option} ${badge ? styles.optionBadged : ""} ${isSelected ? styles.optionSelected : ""} ${isHighlighted ? styles.optionHighlighted : ""}`}
    onClick={onSelect}
    role="option"
    aria-selected={isSelected}
  >
    <div className={styles.optionContent}>
      {icon}
      <span className={styles.optionText}>{label}</span>
    </div>
    {badge && <span className={styles.optionBadge}>{badge}</span>}
    {isSelected && <Check size={15} className={styles.checkIcon} />}
  </button>
);
