export interface DiffRow {
  type: 'same' | 'add' | 'del';
  text: string;
  oldNo?: number;
  newNo?: number;
}

export function diffLines(a: string, b: string): DiffRow[] {
  const A = a.split(/\r?\n/), B = b.split(/\r?\n/);
  const n = A.length, m = B.length;
  const dp: Uint16Array[] = Array.from({ length: n + 1 }, () => new Uint16Array(m + 1));
  for (let i = n - 1; i >= 0; i--)
    for (let j = m - 1; j >= 0; j--)
      dp[i][j] = A[i] === B[j] ? dp[i + 1][j + 1] + 1 : Math.max(dp[i + 1][j], dp[i][j + 1]);
  const rows: DiffRow[] = [];
  let i = 0, j = 0;
  while (i < n && j < m) {
    if (A[i] === B[j]) { rows.push({ type: 'same', text: A[i], oldNo: i + 1, newNo: j + 1 }); i++; j++; }
    else if (dp[i + 1][j] >= dp[i][j + 1]) { rows.push({ type: 'del', text: A[i], oldNo: i + 1 }); i++; }
    else { rows.push({ type: 'add', text: B[j], newNo: j + 1 }); j++; }
  }
  while (i < n) { rows.push({ type: 'del', text: A[i], oldNo: i + 1 }); i++; }
  while (j < m) { rows.push({ type: 'add', text: B[j], newNo: j + 1 }); j++; }
  return rows;
}
