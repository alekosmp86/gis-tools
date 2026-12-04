import type { SavedDbProfile } from "@/core/types/db";
import { FIRST_PROFILE_INDEX, resolveEnterSelection } from "./profileSelectNavigation";
import { useSearchableDropdown } from "./useSearchableDropdown";

interface UseProfileSelectSearchArgs {
  profiles: SavedDbProfile[];
  onSelectProfile: (profileId: string) => void;
}

/**
 * Searchable saved-connection dropdown state. Option index 0 is the pinned "new connection" entry,
 * followed by the matching profiles.
 */
export function useProfileSelectSearch({ profiles, onSelectProfile }: UseProfileSelectSearchArgs) {
  const search = useSearchableDropdown<SavedDbProfile>({
    items: profiles,
    pinnedCount: FIRST_PROFILE_INDEX,
    onChoose: (optionIndex, matchingProfiles) => {
      const profileId = resolveEnterSelection(optionIndex, matchingProfiles);
      if (profileId !== null) {
        onSelectProfile(profileId);
      }
    },
  });

  return {
    ...search,
    matchingProfiles: search.matchingItems,
  };
}
