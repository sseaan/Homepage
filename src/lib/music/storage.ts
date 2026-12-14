interface CacheRecord<T> {
  savedAt: number;
  value: T;
}

export const readStorage = <T>(key: string, ttl: number): T | null => {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return null;

    const record = JSON.parse(raw) as CacheRecord<T>;
    if (!record || typeof record.savedAt !== 'number' || Date.now() - record.savedAt > ttl) {
      localStorage.removeItem(key);
      return null;
    }
    return record.value;
  } catch {
    return null;
  }
};

export const writeStorage = (key: string, value: unknown) => {
  try {
    localStorage.setItem(key, JSON.stringify({ savedAt: Date.now(), value }));
  } catch {
    // 存储被禁用或超出配额时忽略
  }
};

export const readBoolean = (key: string, fallback: boolean): boolean => {
  try {
    const value = localStorage.getItem(key);
    if (value === '1') return true;
    if (value === '0') return false;
  } catch {
    // 忽略
  }
  return fallback;
};

export const writeBoolean = (key: string, value: boolean) => {
  try {
    localStorage.setItem(key, value ? '1' : '0');
  } catch {
    // 忽略
  }
};

export const readNumber = (key: string, fallback: number): number => {
  try {
    const raw = localStorage.getItem(key);
    if (raw === null) return fallback;
    const value = Number(raw);
    if (Number.isFinite(value)) return value;
  } catch {
    // 忽略
  }
  return fallback;
};

export const writeNumber = (key: string, value: number) => {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // 忽略
  }
};
