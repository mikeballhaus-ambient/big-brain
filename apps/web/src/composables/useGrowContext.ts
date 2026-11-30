import { ref } from "vue";

const STORAGE_KEY = "big-brain-grow-dataset-id";

const selectedDatasetId = ref<string | null>(null);

function readStorage(): string | null {
  try {
    return sessionStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

export function loadGrowContext(): void {
  selectedDatasetId.value = readStorage();
}

export function setGrowDatasetId(id: string): void {
  selectedDatasetId.value = id;
  try {
    sessionStorage.setItem(STORAGE_KEY, id);
  } catch {
    /* ignore quota / private mode */
  }
}

export function clearGrowDatasetId(): void {
  selectedDatasetId.value = null;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    /* ignore */
  }
}

/** Drop selection when it was removed (e.g. dataset deleted elsewhere). */
export function clearGrowDatasetIdIf(id: string): void {
  if (selectedDatasetId.value === id || readStorage() === id) {
    clearGrowDatasetId();
  }
}

/**
 * Returns true if the stored selection still exists in `datasetIds`.
 * Clears session storage when the id is missing.
 */
export function reconcileGrowDatasetId(datasetIds: Iterable<string>): boolean {
  const ids = new Set(datasetIds);
  const stored = selectedDatasetId.value ?? readStorage();
  if (!stored) return false;
  if (ids.has(stored)) {
    if (selectedDatasetId.value !== stored) {
      selectedDatasetId.value = stored;
    }
    return true;
  }
  clearGrowDatasetId();
  return false;
}

export function useGrowContext() {
  if (selectedDatasetId.value === null && readStorage()) {
    loadGrowContext();
  }
  return {
    selectedDatasetId,
    setGrowDatasetId,
    clearGrowDatasetId,
    clearGrowDatasetIdIf,
    reconcileGrowDatasetId,
    loadGrowContext,
  };
}