/** 连续切歌时以最后请求的位置为起点，只有取得地址才提交队列与历史。 */
export function createSelection() {
  let pending: number | null = null;
  let version = 0;
  return {
    get pending() {
      return pending;
    },
    cancel() {
      pending = null;
      version++;
    },
    begin(index: number) {
      pending = index;
      const token = ++version;
      return {
        current: () => token === version,
        finish: () => {
          if (token !== version) return false;
          pending = null;
          return true;
        },
      };
    },
  };
}

export function nextTrack(
  index: number,
  length: number,
  delta: number,
  shuffle: boolean,
  history: number[],
) {
  if (length <= 1) return { index: 0, history };
  if (!shuffle) return { index: (index + delta + length) % length, history };
  if (delta < 0 && history.length)
    return { index: history[history.length - 1], history: history.slice(0, -1) };
  const offset = 1 + Math.floor(Math.random() * (length - 1));
  return {
    index: (index + offset) % length,
    history: delta > 0 ? [...history.slice(-49), index] : history,
  };
}
