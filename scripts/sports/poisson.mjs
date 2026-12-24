// Poisson regression with a small ridge penalty, by Newton's method.
function solve(A, b) {
  const n = b.length, M = A.map((r, i) => [...r, b[i]]);
  for (let i = 0; i < n; i++) {
    let p = i; for (let r = i + 1; r < n; r++) if (Math.abs(M[r][i]) > Math.abs(M[p][i])) p = r;
    [M[i], M[p]] = [M[p], M[i]];
    for (let r = 0; r < n; r++) if (r !== i) { const f = M[r][i] / M[i][i]; for (let c = i; c <= n; c++) M[r][c] -= f * M[i][c]; }
  }
  return M.map((r, i) => r[n] / r[i]);
}
export function fitPoisson(X, y, ridge = 1, iterations = 12) {
  const k = X[0].length, mean = y.reduce((a, b) => a + b, 0) / y.length;
  let beta = Array(k).fill(0); beta[0] = Math.log(mean);
  for (let it = 0; it < iterations; it++) {
    const g = Array(k).fill(0), H = Array.from({ length: k }, () => Array(k).fill(0));
    X.forEach((x, i) => {
      let e = 0; for (let j = 0; j < k; j++) e += x[j] * beta[j];
      const mu = Math.exp(e);
      for (let j = 0; j < k; j++) { g[j] += (y[i] - mu) * x[j]; for (let l = 0; l <= j; l++) H[j][l] += mu * x[j] * x[l]; }
    });
    for (let j = 0; j < k; j++) { for (let l = 0; l < j; l++) H[l][j] = H[j][l]; if (j) { H[j][j] += ridge; g[j] -= ridge * beta[j]; } }
    const step = solve(H, g); beta = beta.map((b, j) => b + step[j]);
    if (Math.max(...step.map(Math.abs)) < 1e-8) break;
  }
  return beta;
}
