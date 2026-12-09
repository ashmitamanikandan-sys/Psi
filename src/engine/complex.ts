/**
 * Complex number arithmetic and small matrix operations for the Psi quantum engine.
 * All operations are pure and deterministic.
 */

export interface Complex {
  readonly re: number;
  readonly im: number;
}

export interface ComplexMatrix {
  readonly rows: number;
  readonly cols: number;
  readonly data: readonly Complex[];
}

export const C_ZERO: Complex = { re: 0, im: 0 };
export const C_ONE: Complex = { re: 1, im: 0 };
export const C_I: Complex = { re: 0, im: 1 };
export const SQRT1_2 = Math.SQRT1_2;

export function c(re: number, im = 0): Complex {
  return { re, im };
}

export function cFromPolar(r: number, theta: number): Complex {
  return { re: r * Math.cos(theta), im: r * Math.sin(theta) };
}

export function cExpI(theta: number): Complex {
  return { re: Math.cos(theta), im: Math.sin(theta) };
}

export function cAdd(a: Complex, b: Complex): Complex {
  return { re: a.re + b.re, im: a.im + b.im };
}

export function cSub(a: Complex, b: Complex): Complex {
  return { re: a.re - b.re, im: a.im - b.im };
}

export function cMul(a: Complex, b: Complex): Complex {
  return {
    re: a.re * b.re - a.im * b.im,
    im: a.re * b.im + a.im * b.re,
  };
}

export function cDiv(a: Complex, b: Complex): Complex {
  const denom = b.re * b.re + b.im * b.im;
  if (denom === 0) {
    throw new Error('Division by zero in complex arithmetic.');
  }
  return {
    re: (a.re * b.re + a.im * b.im) / denom,
    im: (a.im * b.re - a.re * b.im) / denom,
  };
}

export function cConj(a: Complex): Complex {
  return { re: a.re, im: -a.im };
}

export function cScale(a: Complex, s: number): Complex {
  return { re: a.re * s, im: a.im * s };
}

export function cAbs2(a: Complex): number {
  return a.re * a.re + a.im * a.im;
}

export function cAbs(a: Complex): number {
  return Math.hypot(a.re, a.im);
}

export function cArg(a: Complex): number {
  return Math.atan2(a.im, a.re);
}

export function cApproxEqual(a: Complex, b: Complex, tol = 1e-10): boolean {
  return Math.abs(a.re - b.re) <= tol && Math.abs(a.im - b.im) <= tol;
}

export function formatComplex(z: Complex, decimals = 4): string {
  const clean = (v: number) => (Math.abs(v) < 1e-12 ? 0 : v);
  const re = clean(z.re);
  const im = clean(z.im);
  const reStr = re.toFixed(decimals);
  const imAbsStr = Math.abs(im).toFixed(decimals);
  if (Math.abs(im) < Math.pow(10, -decimals - 1)) {
    return reStr;
  }
  if (Math.abs(re) < Math.pow(10, -decimals - 1)) {
    return `${im < 0 ? '-' : ''}${imAbsStr}i`;
  }
  return `${reStr} ${im < 0 ? '-' : '+'} ${imAbsStr}i`;
}

export function makeMatrix(rows: number, cols: number, entries: Complex[][]): ComplexMatrix {
  if (entries.length !== rows) {
    throw new Error(`Expected ${rows} rows, got ${entries.length}.`);
  }
  const data: Complex[] = [];
  for (let r = 0; r < rows; r++) {
    if (entries[r].length !== cols) {
      throw new Error(`Expected ${cols} cols in row ${r}, got ${entries[r].length}.`);
    }
    for (let k = 0; k < cols; k++) {
      data.push(entries[r][k]);
    }
  }
  return { rows, cols, data };
}

export function matGet(m: ComplexMatrix, r: number, col: number): Complex {
  return m.data[r * m.cols + col];
}

export function matMul(a: ComplexMatrix, b: ComplexMatrix): ComplexMatrix {
  if (a.cols !== b.rows) {
    throw new Error(`Matrix dimension mismatch: ${a.rows}x${a.cols} vs ${b.rows}x${b.cols}.`);
  }
  const data: Complex[] = new Array(a.rows * b.cols);
  for (let i = 0; i < a.rows; i++) {
    for (let j = 0; j < b.cols; j++) {
      let re = 0;
      let im = 0;
      for (let k = 0; k < a.cols; k++) {
        const av = a.data[i * a.cols + k];
        const bv = b.data[k * b.cols + j];
        re += av.re * bv.re - av.im * bv.im;
        im += av.re * bv.im + av.im * bv.re;
      }
      data[i * b.cols + j] = { re, im };
    }
  }
  return { rows: a.rows, cols: b.cols, data };
}

export function matDag(m: ComplexMatrix): ComplexMatrix {
  const data: Complex[] = new Array(m.rows * m.cols);
  for (let i = 0; i < m.rows; i++) {
    for (let j = 0; j < m.cols; j++) {
      const v = m.data[i * m.cols + j];
      data[j * m.rows + i] = { re: v.re, im: -v.im };
    }
  }
  return { rows: m.cols, cols: m.rows, data };
}

export function matKron(a: ComplexMatrix, b: ComplexMatrix): ComplexMatrix {
  const rows = a.rows * b.rows;
  const cols = a.cols * b.cols;
  const data: Complex[] = new Array(rows * cols);
  for (let ar = 0; ar < a.rows; ar++) {
    for (let ac = 0; ac < a.cols; ac++) {
      const av = a.data[ar * a.cols + ac];
      for (let br = 0; br < b.rows; br++) {
        for (let bc = 0; bc < b.cols; bc++) {
          const bv = b.data[br * b.cols + bc];
          const r = ar * b.rows + br;
          const col = ac * b.cols + bc;
          data[r * cols + col] = cMul(av, bv);
        }
      }
    }
  }
  return { rows, cols, data };
}

export function matTrace(m: ComplexMatrix): Complex {
  if (m.rows !== m.cols) {
    throw new Error('Trace requires a square matrix.');
  }
  let re = 0;
  let im = 0;
  for (let i = 0; i < m.rows; i++) {
    const v = m.data[i * m.cols + i];
    re += v.re;
    im += v.im;
  }
  return { re, im };
}

export function isUnitary(m: ComplexMatrix, tol = 1e-10): boolean {
  if (m.rows !== m.cols) return false;
  const prod = matMul(matDag(m), m);
  for (let i = 0; i < m.rows; i++) {
    for (let j = 0; j < m.cols; j++) {
      const expected = i === j ? C_ONE : C_ZERO;
      if (!cApproxEqual(matGet(prod, i, j), expected, tol)) {
        return false;
      }
    }
  }
  return true;
}

export function isHermitian(m: ComplexMatrix, tol = 1e-10): boolean {
  if (m.rows !== m.cols) return false;
  for (let i = 0; i < m.rows; i++) {
    for (let j = i; j < m.cols; j++) {
      const a = matGet(m, i, j);
      const b = cConj(matGet(m, j, i));
      if (!cApproxEqual(a, b, tol)) return false;
    }
  }
  return true;
}
