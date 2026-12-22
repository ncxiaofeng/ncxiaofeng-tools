import { useEffect, useState, type Dispatch, type SetStateAction } from 'react';
import { readJsonStorage, writeJsonStorage } from '../utils/storage';

/**
 * 带 `fengtools:` 持久化的状态 Hook：
 * - 首屏同步从 localStorage 读取，坏 JSON / 异常字段由 sanitize 收敛；
 * - 状态变化后立即写回；存储异常静默忽略，不影响交互。
 * 注意：key / fallback / sanitize 应保持稳定（模块级常量或 useCallback），避免无意义重载。
 */
export function usePersistentState<T>(
  key: string,
  fallback: T,
  sanitize: (raw: unknown) => T,
): [T, Dispatch<SetStateAction<T>>] {
  const [value, setValue] = useState<T>(() => readJsonStorage(key, fallback, sanitize));

  useEffect(() => {
    writeJsonStorage(key, value);
  }, [key, value]);

  return [value, setValue];
}
