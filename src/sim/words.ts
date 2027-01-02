/** "1 day", "2 days", "2.5 days". */
export const nDays = (n: number) => {
  const r = Math.round(n * 10) / 10;
  return `${r} day${r === 1 ? '' : 's'}`;
};
