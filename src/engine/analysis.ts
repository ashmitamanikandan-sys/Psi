import { Complex, cAbs2, cArg, cScale, formatComplex } from './complex';

export interface BlochVector {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly radius: number;
  readonly purity: number;
  readonly rho00: number;
  readonly rho11: number;
  readonly rho01: Complex;
}

export interface AmplitudeEntry {
  readonly index: number;
  readonly bitstring: string;
  readonly re: number;
  readonly im: number;
  readonly magnitude: number;
  readonly probability: number;
  readonly phase: number;
}

export interface DistributionComparison {
  readonly tvd: number;
  readonly classicalFidelity: number;
  readonly hellingerDistance: number;
  readonly l2Distance: number;
  readonly maxAbsDiff: number;
}

/**
 * Computes the reduced 2x2 single-qubit density matrix rho_q = Tr_{not q}(|psi><psi|)
 * in O(2^n) directly from the interleaved state vector.
 */
export function computeReducedSingleQubitDensity(
  stateData: Float64Array,
  numQubits: number,
  targetQubit: number
): BlochVector {
  const dim = 1 << numQubits;
  const bitMask = 1 << (numQubits - 1 - targetQubit);
  let rho00 = 0;
  let rho11 = 0;
  let rho01Re = 0;
  let rho01Im = 0;

  for (let i0 = 0; i0 < dim; i0++) {
    if ((i0 & bitMask) !== 0) continue;
    const i1 = i0 | bitMask;
    const a0 = stateData[2 * i0];
    const b0 = stateData[2 * i0 + 1];
    const a1 = stateData[2 * i1];
    const b1 = stateData[2 * i1 + 1];

    rho00 += a0 * a0 + b0 * b0;
    rho11 += a1 * a1 + b1 * b1;
    // rho01 += c0 * conj(c1) = (a0 + i b0)(a1 - i b1)
    rho01Re += a0 * a1 + b0 * b1;
    rho01Im += b0 * a1 - a0 * b1;
  }

  const x = 2 * rho01Re;
  const y = -2 * rho01Im;
  const z = rho00 - rho11;
  const radius = Math.min(1, Math.sqrt(x * x + y * y + z * z));
  const purity = Math.min(1, Math.max(0.5, 0.5 * (1 + x * x + y * y + z * z)));

  return {
    x: Math.abs(x) < 1e-12 ? 0 : x,
    y: Math.abs(y) < 1e-12 ? 0 : y,
    z: Math.abs(z) < 1e-12 ? 0 : z,
    radius: Math.abs(radius) < 1e-12 ? 0 : radius,
    purity,
    rho00,
    rho11,
    rho01: { re: rho01Re, im: rho01Im },
  };
}

export function computeAllBlochVectors(
  stateData: Float64Array,
  numQubits: number
): BlochVector[] {
  const result: BlochVector[] = [];
  for (let q = 0; q < numQubits; q++) {
    result.push(computeReducedSingleQubitDensity(stateData, numQubits, q));
  }
  return result;
}

/**
 * Computes real symmetric Jacobi eigenvalues for an N x N real Hermitian matrix?
 * For complex Hermitian M = A + iB, the 2N x 2N real symmetric block matrix
 * [[A, -B], [B, A]] has the exact same eigenvalues, each repeated twice!
 * Used for exact von Neumann entanglement entropy S(rho_A) = -sum lambda log2(lambda).
 */
function hermitianEigenvalues(
  reMat: Float64Array,
  imMat: Float64Array,
  n: number
): number[] {
  const m = 2 * n;
  const a = new Float64Array(m * m);
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < n; j++) {
      const re = reMat[i * n + j];
      const im = imMat[i * n + j];
      // Top-left A
      a[i * m + j] = re;
      // Top-right -B
      a[i * m + (n + j)] = -im;
      // Bottom-left B
      a[(n + i) * m + j] = im;
      // Bottom-right A
      a[(n + i) * m + (n + j)] = re;
    }
  }

  const maxSweeps = 60;
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let maxOff = 0;
    let p = 0;
    let q = 1;
    for (let i = 0; i < m; i++) {
      for (let j = i + 1; j < m; j++) {
        const val = Math.abs(a[i * m + j]);
        if (val > maxOff) {
          maxOff = val;
          p = i;
          q = j;
        }
      }
    }
    if (maxOff < 1e-12) break;

    const app = a[p * m + p];
    const aqq = a[q * m + q];
    const apq = a[p * m + q];
    const tau = (aqq - app) / (2 * apq);
    const t = tau >= 0 ? 1 / (tau + Math.sqrt(1 + tau * tau)) : -1 / (-tau + Math.sqrt(1 + tau * tau));
    const c = 1 / Math.sqrt(1 + t * t);
    const s = t * c;

    a[p * m + p] = app - t * apq;
    a[q * m + q] = aqq + t * apq;
    a[p * m + q] = 0;
    a[q * m + p] = 0;

    for (let r = 0; r < m; r++) {
      if (r !== p && r !== q) {
        const arp = a[r * m + p];
        const arq = a[r * m + q];
        a[r * m + p] = c * arp - s * arq;
        a[p * m + r] = a[r * m + p];
        a[r * m + q] = s * arp + c * arq;
        a[q * m + r] = a[r * m + q];
      }
    }
  }

  const raw: number[] = [];
  for (let i = 0; i < m; i++) {
    raw.push(a[i * m + i]);
  }
  raw.sort((x, y) => y - x);
  const eigenvalues: number[] = [];
  for (let i = 0; i < m; i += 2) {
    eigenvalues.push(Math.max(0, 0.5 * (raw[i] + raw[i + 1])));
  }
  return eigenvalues;
}

/**
 * Computes bipartite von Neumann entanglement entropy S(rho_A) in bits (log2)
 * for a pure state by tracing out the larger subsystem so min(|A|, |B|) <= 6.
 */
export function computeBipartitionEntropy(
  stateData: Float64Array,
  numQubits: number,
  subsystemA: readonly number[]
): { entropy: number; purity: number; subsystemSize: number; supported: boolean } {
  const uniqueA = Array.from(new Set(subsystemA)).filter((q) => q >= 0 && q < numQubits);
  if (uniqueA.length === 0 || uniqueA.length === numQubits) {
    return { entropy: 0, purity: 1, subsystemSize: uniqueA.length, supported: true };
  }

  // Because S(rho_A) = S(rho_B) for pure states, analyze the smaller subsystem
  const complement: number[] = [];
  const aSet = new Set(uniqueA);
  for (let q = 0; q < numQubits; q++) {
    if (!aSet.has(q)) complement.push(q);
  }
  const smallSub = uniqueA.length <= complement.length ? uniqueA : complement;
  const largeSub = uniqueA.length <= complement.length ? complement : uniqueA;

  if (smallSub.length > 5) {
    return {
      entropy: NaN,
      purity: NaN,
      subsystemSize: uniqueA.length,
      supported: false,
    };
  }

  const dimSmall = 1 << smallSub.length;
  const dimLarge = 1 << largeSub.length;
  const rhoRe = new Float64Array(dimSmall * dimSmall);
  const rhoIm = new Float64Array(dimSmall * dimSmall);

  // Map indices (iSmall, iLarge) -> full state index
  const fullIndex = (iS: number, iL: number): number => {
    let idx = 0;
    for (let k = 0; k < smallSub.length; k++) {
      if ((iS >> (smallSub.length - 1 - k)) & 1) {
        idx |= 1 << (numQubits - 1 - smallSub[k]);
      }
    }
    for (let k = 0; k < largeSub.length; k++) {
      if ((iL >> (largeSub.length - 1 - k)) & 1) {
        idx |= 1 << (numQubits - 1 - largeSub[k]);
      }
    }
    return idx;
  };

  for (let i = 0; i < dimSmall; i++) {
    for (let j = i; j < dimSmall; j++) {
      let sumRe = 0;
      let sumIm = 0;
      for (let e = 0; e < dimLarge; e++) {
        const idxI = fullIndex(i, e) * 2;
        const idxJ = fullIndex(j, e) * 2;
        const ai = stateData[idxI];
        const bi = stateData[idxI + 1];
        const aj = stateData[idxJ];
        const bj = stateData[idxJ + 1];
        // psi_i * conj(psi_j)
        sumRe += ai * aj + bi * bj;
        sumIm += bi * aj - ai * bj;
      }
      rhoRe[i * dimSmall + j] = sumRe;
      rhoIm[i * dimSmall + j] = sumIm;
      if (i !== j) {
        rhoRe[j * dimSmall + i] = sumRe;
        rhoIm[j * dimSmall + i] = -sumIm;
      }
    }
  }

  let purity = 0;
  for (let i = 0; i < dimSmall * dimSmall; i++) {
    purity += rhoRe[i] * rhoRe[i] + rhoIm[i] * rhoIm[i];
  }

  const evals = hermitianEigenvalues(rhoRe, rhoIm, dimSmall);
  let entropy = 0;
  for (const lam of evals) {
    if (lam > 1e-12) {
      entropy -= lam * Math.log2(lam);
    }
  }

  return {
    entropy: Math.max(0, Math.abs(entropy) < 1e-12 ? 0 : entropy),
    purity: Math.min(1, Math.max(1 / dimSmall, purity)),
    subsystemSize: uniqueA.length,
    supported: true,
  };
}

/**
 * Pure state fidelity |<psi | phi>|^2.
 */
export function pureStateFidelity(stateA: Float64Array, stateB: Float64Array): number {
  if (stateA.length !== stateB.length) {
    throw new Error('States must have the same dimension for fidelity calculation.');
  }
  let dotRe = 0;
  let dotIm = 0;
  for (let i = 0; i < stateA.length; i += 2) {
    const aRe = stateA[i];
    const aIm = stateA[i + 1];
    const bRe = stateB[i];
    const bIm = stateB[i + 1];
    // conj(A) * B
    dotRe += aRe * bRe + aIm * bIm;
    dotIm += aRe * bIm - aIm * bRe;
  }
  return Math.min(1, Math.max(0, dotRe * dotRe + dotIm * dotIm));
}

/**
 * Compares two discrete probability distributions over matching bitstring keys.
 */
export function compareDistributions(
  distA: Record<string, number>,
  distB: Record<string, number>
): DistributionComparison {
  const keys = new Set([...Object.keys(distA), ...Object.keys(distB)]);
  let tvdSum = 0;
  let bcSum = 0;
  let l2Sum = 0;
  let maxAbsDiff = 0;

  for (const k of keys) {
    const p = distA[k] ?? 0;
    const q = distB[k] ?? 0;
    const diff = Math.abs(p - q);
    tvdSum += diff;
    bcSum += Math.sqrt(Math.max(0, p) * Math.max(0, q));
    l2Sum += diff * diff;
    if (diff > maxAbsDiff) maxAbsDiff = diff;
  }

  const fidelity = Math.min(1, Math.max(0, bcSum * bcSum));
  const hellinger = Math.sqrt(Math.max(0, 1 - bcSum));

  return {
    tvd: 0.5 * tvdSum,
    classicalFidelity: fidelity,
    hellingerDistance: hellinger,
    l2Distance: Math.sqrt(l2Sum),
    maxAbsDiff,
  };
}

export function countsToProbabilities(counts: Record<string, number>): Record<string, number> {
  const total = Object.values(counts).reduce((acc, v) => acc + v, 0);
  if (total <= 0) return {};
  const out: Record<string, number> = {};
  for (const [k, v] of Object.entries(counts)) {
    out[k] = v / total;
  }
  return out;
}

export function extractAmplitudeEntries(
  stateData: Float64Array,
  numQubits: number,
  minProbability = 0
): AmplitudeEntry[] {
  const dim = 1 << numQubits;
  const entries: AmplitudeEntry[] = [];
  for (let i = 0; i < dim; i++) {
    const re = stateData[2 * i];
    const im = stateData[2 * i + 1];
    const prob = re * re + im * im;
    if (prob >= minProbability) {
      entries.push({
        index: i,
        bitstring: i.toString(2).padStart(numQubits, '0'),
        re: Math.abs(re) < 1e-12 ? 0 : re,
        im: Math.abs(im) < 1e-12 ? 0 : im,
        magnitude: Math.sqrt(prob),
        probability: prob,
        phase: Math.atan2(im, re),
      });
    }
  }
  return entries;
}

export function formatKetNotation(
  stateData: Float64Array,
  numQubits: number,
  threshold = 1e-4,
  maxTerms = 16
): string {
  const dim = 1 << numQubits;
  const terms: string[] = [];
  let hiddenCount = 0;

  for (let i = 0; i < dim; i++) {
    const re = stateData[2 * i];
    const im = stateData[2 * i + 1];
    const prob = re * re + im * im;
    if (prob < threshold * threshold) continue;
    if (terms.length >= maxTerms) {
      hiddenCount++;
      continue;
    }
    const amp = cScale({ re, im }, 1);
    const mag = Math.sqrt(cAbs2(amp));
    const phase = cArg(amp);
    const ket = `|${i.toString(2).padStart(numQubits, '0')}⟩`;
    if (Math.abs(phase) < 1e-4) {
      terms.push(`${mag.toFixed(3)}${ket}`);
    } else if (Math.abs(Math.abs(phase) - Math.PI) < 1e-4) {
      terms.push(`-${mag.toFixed(3)}${ket}`);
    } else {
      terms.push(`(${formatComplex(amp, 3)})${ket}`);
    }
  }

  if (terms.length === 0) return `|${'0'.repeat(numQubits)}⟩`;
  let joined = terms.join(' + ').replace(/\+ -/g, '- ');
  if (hiddenCount > 0) {
    joined += ` + … (+${hiddenCount} more terms)`;
  }
  return joined;
}
