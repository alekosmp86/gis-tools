export const LOCAL_LIST_KEY = {
  NEW: "new",
  CHANGED: "changed",
  RENAMED: "renamed",
  ABSENT: "absent",
} as const;

export type LocalListKey = (typeof LOCAL_LIST_KEY)[keyof typeof LOCAL_LIST_KEY];
