import { useState } from 'react';

export function usePersistedViewMode<T extends string>(
  storageKey: string,
  defaultValue: T,
  allowedValues: readonly T[],
): readonly [T, (next: T) => void] {
  const [mode, setMode] = useState<T>(() => {
    if (typeof window === 'undefined') return defaultValue;
    try {
      const saved = window.localStorage.getItem(storageKey);
      if (saved && allowedValues.includes(saved as T)) {
        return saved as T;
      }
    } catch {
      // ignore storage errors
    }
    return defaultValue;
  });

  const setPersistedMode = (next: T) => {
    setMode(next);
    try {
      window.localStorage.setItem(storageKey, next);
    } catch {
      // ignore storage errors
    }
  };

  return [mode, setPersistedMode] as const;
}
