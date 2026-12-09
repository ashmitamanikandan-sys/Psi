import { C_ZERO, Complex, c, cConj, cScale } from './complex';
import { GATE_DEFINITIONS, getTargetMatrix2x2 } from './gates';
import { SeedInput, SeededPRNG } from './prng';
import {
  CircuitOperation,
  MAX_NOISY_QUBITS,
  MAX_SHOTS,
  QuantumCircuit,
  computeCircuitDepth,
  sortOperationsByColumn,
  validateCircuit,
} from './circuit';
import { BlochVector } from './analysis';

export interface NoiseModelConfig {
  readonly enabled: boolean;
  readonly bitFlipProb: number;         // p in [0, 1]
  readonly phaseFlipProb: number;       // p in [0, 1]
  readonly depolarizingProb: number;    // p in [0, 1]
  readonly amplitudeDamping: number;    // gamma in [0, 1]
  readonly phaseDamping: number;        // lambda in [0, 1]
  readonly readoutError0to1: number;    // P(measure 1 | state 0) in [0, 1]
  readonly readoutError1to0: number;    // P(measure 0 | state 1) in [0, 1]
  readonly twoQubitMultiplier: number;  // e.g. 2.0x noise on 2+ qubit gates
  readonly useThermalModel: boolean;
  readonly t1Us: number;                // T1 in microseconds
  readonly t2Us: number;                // T2 in microseconds (must satisfy T2 <= 2*T1)
  readonly singleQubitGateUs: number;   // single-qubit gate duration in microseconds
  readonly twoQubitGateUs: number;      // multi-qubit gate duration in microseconds
}

export const DEFAULT_IDEAL_NOISE_CONFIG: NoiseModelConfig = {
  enabled: false,
  bitFlipProb: 0,
  phaseFlipProb: 0,
  depolarizingProb: 0,
  amplitudeDamping: 0,
  phaseDamping: 0,
  readoutError0to1: 0,
  readoutError1to0: 0,
  twoQubitMultiplier: 1.5,
  useThermalModel: false,
  t1Us: 80,
  t2Us: 60,
  singleQubitGateUs: 0.05,
  twoQubitGateUs: 0.3,
};

export const DEFAULT_REALISTIC_NOISE_CONFIG: NoiseModelConfig = {
  enabled: true,
  bitFlipProb: 0,
  phaseFlipProb: 0,
  depolarizingProb: 0.015,
  amplitudeDamping: 0.008,
  phaseDamping: 0.01,
  readoutError0to1: 0.02,
  readoutError1to0: 0.03,
  twoQubitMultiplier: 2.0,
  useThermalModel: false,
  t1Us: 80,
  t2Us: 60,
  singleQubitGateUs: 0.05,
  twoQubitGateUs: 0.3,
};

export type Kraus2x2 = readonly [Complex, Complex, Complex, Complex];

export class DensityMatrix {
  readonly numQubits: number;
  readonly dim: number;
  /** Row-major interleaved complex entries: index (r * dim + c) * 2 */
  data: Float64Array;

  constructor(numQubits: number, initialData?: Float64Array) {
    if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > MAX_NOISY_QUBITS) {
      throw new Error(`DensityMatrix supports 1 to ${MAX_NOISY_QUBITS} qubits.`);
    }
    this.numQubits = numQubits;
    this.dim = 1 << numQubits;
    if (initialData) {
      if (initialData.length !== this.dim * this.dim * 2) {
        throw new Error(`Expected density matrix length ${this.dim * this.dim * 2}.`);
      }
      this.data = new Float64Array(initialData);
    } else {
      this.data = new Float64Array(this.dim * this.dim * 2);
      this.data[0] = 1; // |0...0><0...0|
    }
  }

  clone(): DensityMatrix {
    return new DensityMatrix(this.numQubits, this.data);
  }

  getEntry(r: number, col: number): Complex {
    const o = (r * this.dim + col) * 2;
    return c(this.data[o], this.data[o + 1]);
  }

  trace(): number {
    let sum = 0;
    for (let i = 0; i < this.dim; i++) {
      sum += this.data[(i * this.dim + i) * 2];
    }
    return sum;
  }

  purity(): number {
    // Tr(rho^2) = sum_{i,j} |rho_{ij}|^2 for Hermitian rho
    let sum = 0;
    for (let i = 0; i < this.data.length; i += 2) {
      const re = this.data[i];
      const im = this.data[i + 1];
      sum += re * re + im * im;
    }
    return sum;
  }

  hermiticityError(): number {
    let maxErr = 0;
    for (let r = 0; r < this.dim; r++) {
      const diagIm = Math.abs(this.data[(r * this.dim + r) * 2 + 1]);
      if (diagIm > maxErr) maxErr = diagIm;
      for (let col = r + 1; col < this.dim; col++) {
        const o1 = (r * this.dim + col) * 2;
        const o2 = (col * this.dim + r) * 2;
        const eRe = Math.abs(this.data[o1] - this.data[o2]);
        const eIm = Math.abs(this.data[o1 + 1] + this.data[o2 + 1]);
        if (eRe > maxErr) maxErr = eRe;
        if (eIm > maxErr) maxErr = eIm;
      }
    }
    return maxErr;
  }

  minDiagonal(): number {
    let minVal = Infinity;
    for (let i = 0; i < this.dim; i++) {
      const v = this.data[(i * this.dim + i) * 2];
      if (v < minVal) minVal = v;
    }
    return minVal;
  }

  getProbabilities(): Float64Array {
    const probs = new Float64Array(this.dim);
    for (let i = 0; i < this.dim; i++) {
      probs[i] = Math.max(0, this.data[(i * this.dim + i) * 2]);
    }
    return probs;
  }

  /**
   * Computes <psi | rho | psi> fidelity against a pure state vector.
   */
  fidelityWithPureState(stateData: Float64Array): number {
    if (stateData.length !== this.dim * 2) {
      throw new Error('Dimension mismatch in density-matrix fidelity calculation.');
    }
    let totalRe = 0;
    for (let i = 0; i < this.dim; i++) {
      const psiIRe = stateData[2 * i];
      const psiIIm = stateData[2 * i + 1];
      // Compute (rho |psi>)_i
      let rowRe = 0;
      let rowIm = 0;
      for (let j = 0; j < this.dim; j++) {
        const o = (i * this.dim + j) * 2;
        const rhoRe = this.data[o];
        const rhoIm = this.data[o + 1];
        const psiJRe = stateData[2 * j];
        const psiJIm = stateData[2 * j + 1];
        rowRe += rhoRe * psiJRe - rhoIm * psiJIm;
        rowIm += rhoRe * psiJIm + rhoIm * psiJRe;
      }
      // conj(psi_i) * (rho |psi>)_i
      totalRe += psiIRe * rowRe + psiIIm * rowIm;
    }
    return Math.min(1, Math.max(0, totalRe));
  }

  /**
   * Computes reduced 2x2 density matrix and Bloch vector for targetQubit.
   */
  getBlochVector(targetQubit: number): BlochVector {
    const bitMask = 1 << (this.numQubits - 1 - targetQubit);
    let rho00 = 0;
    let rho11 = 0;
    let rho01Re = 0;
    let rho01Im = 0;

    for (let i0 = 0; i0 < this.dim; i0++) {
      if ((i0 & bitMask) !== 0) continue;
      const i1 = i0 | bitMask;
      rho00 += this.data[(i0 * this.dim + i0) * 2];
      rho11 += this.data[(i1 * this.dim + i1) * 2];
      const o01 = (i0 * this.dim + i1) * 2;
      rho01Re += this.data[o01];
      rho01Im += this.data[o01 + 1];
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
      rho01: c(rho01Re, rho01Im),
    };
  }

  /**
   * Applies rho -> M rho M^dagger for a general 2x2 matrix M on targetQubit (with optional controls),
   * writing the result into `targetBuffer` (which may be `this.data` for unitary in-place updates).
   */
  private conjugate2x2(
    src: Float64Array,
    dst: Float64Array,
    target: number,
    controls: readonly number[],
    m00: Complex,
    m01: Complex,
    m10: Complex,
    m11: Complex
  ): void {
    const dim = this.dim;
    const targetBit = 1 << (this.numQubits - 1 - target);
    let controlMask = 0;
    for (const ctrl of controls) {
      controlMask |= 1 << (this.numQubits - 1 - ctrl);
    }

    if (dst !== src) {
      dst.set(src);
    }

    // Step 1: Left multiply M * rho (for each column col)
    for (let r0 = 0; r0 < dim; r0++) {
      if ((r0 & targetBit) !== 0 || (r0 & controlMask) !== controlMask) continue;
      const r1 = r0 | targetBit;
      for (let col = 0; col < dim; col++) {
        const o0 = (r0 * dim + col) * 2;
        const o1 = (r1 * dim + col) * 2;
        const a0 = dst[o0];
        const b0 = dst[o0 + 1];
        const a1 = dst[o1];
        const b1 = dst[o1 + 1];

        dst[o0] = m00.re * a0 - m00.im * b0 + (m01.re * a1 - m01.im * b1);
        dst[o0 + 1] = m00.re * b0 + m00.im * a0 + (m01.re * b1 + m01.im * a1);
        dst[o1] = m10.re * a0 - m10.im * b0 + (m11.re * a1 - m11.im * b1);
        dst[o1 + 1] = m10.re * b0 + m10.im * a0 + (m11.re * b1 + m11.im * a1);
      }
    }

    // Step 2: Right multiply (M * rho) * M^dagger (for each row r, using conj(M))
    const c00 = cConj(m00);
    const c01 = cConj(m01);
    const c10 = cConj(m10);
    const c11 = cConj(m11);

    for (let r = 0; r < dim; r++) {
      for (let c0 = 0; c0 < dim; c0++) {
        if ((c0 & targetBit) !== 0 || (c0 & controlMask) !== controlMask) continue;
        const c1 = c0 | targetBit;
        const o0 = (r * dim + c0) * 2;
        const o1 = (r * dim + c1) * 2;
        const a0 = dst[o0];
        const b0 = dst[o0 + 1];
        const a1 = dst[o1];
        const b1 = dst[o1 + 1];

        dst[o0] = c00.re * a0 - c00.im * b0 + (c01.re * a1 - c01.im * b1);
        dst[o0 + 1] = c00.re * b0 + c00.im * a0 + (c01.re * b1 + c01.im * a1);
        dst[o1] = c10.re * a0 - c10.im * b0 + (c11.re * a1 - c11.im * b1);
        dst[o1 + 1] = c10.re * b0 + c10.im * a0 + (c11.re * b1 + c11.im * a1);
      }
    }
  }

  applyUnitary2x2(
    target: number,
    controls: readonly number[],
    u00: Complex,
    u01: Complex,
    u10: Complex,
    u11: Complex
  ): void {
    this.conjugate2x2(this.data, this.data, target, controls, u00, u01, u10, u11);
  }

  applySwap(qA: number, qB: number, controls: readonly number[] = []): void {
    const dim = this.dim;
    const bitA = 1 << (this.numQubits - 1 - qA);
    const bitB = 1 << (this.numQubits - 1 - qB);
    let controlMask = 0;
    for (const ctrl of controls) {
      controlMask |= 1 << (this.numQubits - 1 - ctrl);
    }

    const swapPairs: Array<[number, number]> = [];
    for (let idx = 0; idx < dim; idx++) {
      if ((idx & controlMask) !== controlMask) continue;
      if ((idx & bitA) === 0 && (idx & bitB) !== 0) {
        swapPairs.push([idx, (idx | bitA) & ~bitB]);
      }
    }

    // Swap rows
    for (const [r0, r1] of swapPairs) {
      for (let col = 0; col < dim; col++) {
        const o0 = (r0 * dim + col) * 2;
        const o1 = (r1 * dim + col) * 2;
        const tr = this.data[o0];
        const ti = this.data[o0 + 1];
        this.data[o0] = this.data[o1];
        this.data[o0 + 1] = this.data[o1 + 1];
        this.data[o1] = tr;
        this.data[o1 + 1] = ti;
      }
    }

    // Swap columns
    for (let r = 0; r < dim; r++) {
      for (const [c0, c1] of swapPairs) {
        const o0 = (r * dim + c0) * 2;
        const o1 = (r * dim + c1) * 2;
        const tr = this.data[o0];
        const ti = this.data[o0 + 1];
        this.data[o0] = this.data[o1];
        this.data[o0 + 1] = this.data[o1 + 1];
        this.data[o1] = tr;
        this.data[o1 + 1] = ti;
      }
    }
  }

  /**
   * Applies a single-qubit CPTP Kraus channel {K_m} on targetQubit: rho -> sum_m K_m rho K_m^dagger.
   */
  applyKrausChannel(target: number, krausOps: readonly Kraus2x2[]): void {
    const acc = new Float64Array(this.data.length);
    const scratch = new Float64Array(this.data.length);

    for (const [k00, k01, k10, k11] of krausOps) {
      this.conjugate2x2(this.data, scratch, target, [], k00, k01, k10, k11);
      for (let i = 0; i < acc.length; i++) {
        acc[i] += scratch[i];
      }
    }
    this.data.set(acc);
  }

  applyReset(target: number): void {
    // Kraus ops: K0 = |0><0| = [[1,0],[0,0]], K1 = |0><1| = [[0,1],[0,0]]
    this.applyKrausChannel(target, [
      [{ re: 1, im: 0 }, C_ZERO, C_ZERO, C_ZERO],
      [C_ZERO, { re: 1, im: 0 }, C_ZERO, C_ZERO],
    ]);
  }

  /**
   * Applies projective measurement dephasing in the Z basis for non-selective measurement:
   * K0 = |0><0|, K1 = |1><1|.
   */
  applyProjectiveMeasurementDephasing(target: number): void {
    this.applyKrausChannel(target, [
      [{ re: 1, im: 0 }, C_ZERO, C_ZERO, C_ZERO],
      [C_ZERO, C_ZERO, C_ZERO, { re: 1, im: 0 }],
    ]);
  }
}

export function buildSingleQubitNoiseKraus(
  config: NoiseModelConfig,
  isMultiQubitGate: boolean
): Kraus2x2[] {
  if (!config.enabled) return [];
  const scale = isMultiQubitGate ? config.twoQubitMultiplier : 1.0;
  const clampP = (p: number) => Math.min(1, Math.max(0, p * scale));

  const channels: Kraus2x2[][] = [];

  const pBit = clampP(config.bitFlipProb);
  if (pBit > 0) {
    const a = Math.sqrt(1 - pBit);
    const b = Math.sqrt(pBit);
    channels.push([
      [c(a), C_ZERO, C_ZERO, c(a)],
      [C_ZERO, c(b), c(b), C_ZERO],
    ]);
  }

  const pPhase = clampP(config.phaseFlipProb);
  if (pPhase > 0) {
    const a = Math.sqrt(1 - pPhase);
    const b = Math.sqrt(pPhase);
    channels.push([
      [c(a), C_ZERO, C_ZERO, c(a)],
      [c(b), C_ZERO, C_ZERO, c(-b)],
    ]);
  }

  const pDepol = clampP(config.depolarizingProb);
  if (pDepol > 0) {
    const k0 = Math.sqrt(1 - 0.75 * pDepol);
    const kp = Math.sqrt(0.25 * pDepol);
    channels.push([
      [c(k0), C_ZERO, C_ZERO, c(k0)],
      [C_ZERO, c(kp), c(kp), C_ZERO], // sqrt(p/4) X
      [C_ZERO, c(0, -kp), c(0, kp), C_ZERO], // sqrt(p/4) Y
      [c(kp), C_ZERO, C_ZERO, c(-kp)], // sqrt(p/4) Z
    ]);
  }

  let gamma = clampP(config.amplitudeDamping);
  let lambda = clampP(config.phaseDamping);

  if (config.useThermalModel && config.t1Us > 0 && config.t2Us > 0) {
    const gateDur = isMultiQubitGate ? config.twoQubitGateUs : config.singleQubitGateUs;
    const t2Capped = Math.min(config.t2Us, 2 * config.t1Us);
    const gammaT = 1 - Math.exp(-gateDur / config.t1Us);
    const invTPhi = Math.max(0, 1 / t2Capped - 1 / (2 * config.t1Us));
    const lambdaT = invTPhi > 0 ? 1 - Math.exp(-2 * gateDur * invTPhi) : 0;
    gamma = Math.min(1, Math.max(gamma, gammaT));
    lambda = Math.min(1, Math.max(lambda, lambdaT));
  }

  if (gamma > 0) {
    channels.push([
      [c(1), C_ZERO, C_ZERO, c(Math.sqrt(1 - gamma))],
      [C_ZERO, c(Math.sqrt(gamma)), C_ZERO, C_ZERO],
    ]);
  }

  if (lambda > 0) {
    channels.push([
      [c(1), C_ZERO, C_ZERO, C_ZERO],
      [C_ZERO, c(0), C_ZERO, c(Math.sqrt(1 - lambda))], // fixed below
    ]);
    // Replace with exact phase damping Kraus: K0=[[1,0],[0,sqrt(1-l)]], K1=[[0,0],[0,sqrt(l)]]
    channels[channels.length - 1] = [
      [c(1), C_ZERO, C_ZERO, c(Math.sqrt(1 - lambda))],
      [C_ZERO, C_ZERO, C_ZERO, c(Math.sqrt(lambda))],
    ];
  }

  // Return composed single-channel list? We apply sequentially in caller for exact CPTP composition.
  return channels.flatMap((ch) => ch.length ? [] : []);
}

function applyNoiseSequence(
  dm: DensityMatrix,
  qubit: number,
  config: NoiseModelConfig,
  isMultiQubitGate: boolean
): void {
  if (!config.enabled) return;
  const scale = isMultiQubitGate ? config.twoQubitMultiplier : 1.0;
  const clampP = (p: number) => Math.min(1, Math.max(0, p * scale));

  const pBit = clampP(config.bitFlipProb);
  if (pBit > 0) {
    const a = Math.sqrt(1 - pBit);
    const b = Math.sqrt(pBit);
    dm.applyKrausChannel(qubit, [
      [c(a), C_ZERO, C_ZERO, c(a)],
      [C_ZERO, c(b), c(b), C_ZERO],
    ]);
  }

  const pPhase = clampP(config.phaseFlipProb);
  if (pPhase > 0) {
    const a = Math.sqrt(1 - pPhase);
    const b = Math.sqrt(pPhase);
    dm.applyKrausChannel(qubit, [
      [c(a), C_ZERO, C_ZERO, c(a)],
      [c(b), C_ZERO, C_ZERO, c(-b)],
    ]);
  }

  const pDepol = clampP(config.depolarizingProb);
  if (pDepol > 0) {
    const k0 = Math.sqrt(1 - 0.75 * pDepol);
    const kp = Math.sqrt(0.25 * pDepol);
    dm.applyKrausChannel(qubit, [
      [c(k0), C_ZERO, C_ZERO, c(k0)],
      [C_ZERO, c(kp), c(kp), C_ZERO],
      [C_ZERO, c(0, -kp), c(0, kp), C_ZERO],
      [c(kp), C_ZERO, C_ZERO, c(-kp)],
    ]);
  }

  let gamma = clampP(config.amplitudeDamping);
  let lambda = clampP(config.phaseDamping);

  if (config.useThermalModel && config.t1Us > 0 && config.t2Us > 0) {
    const gateDur = isMultiQubitGate ? config.twoQubitGateUs : config.singleQubitGateUs;
    const t2Capped = Math.min(config.t2Us, 2 * config.t1Us);
    const gammaT = 1 - Math.exp(-gateDur / config.t1Us);
    const invTPhi = Math.max(0, 1 / t2Capped - 1 / (2 * config.t1Us));
    const lambdaT = invTPhi > 0 ? 1 - Math.exp(-2 * gateDur * invTPhi) : 0;
    gamma = Math.min(1, Math.max(gamma, gammaT));
    lambda = Math.min(1, Math.max(lambda, lambdaT));
  }

  if (gamma > 0) {
    dm.applyKrausChannel(qubit, [
      [c(1), C_ZERO, C_ZERO, c(Math.sqrt(1 - gamma))],
      [C_ZERO, c(Math.sqrt(gamma)), C_ZERO, C_ZERO],
    ]);
  }

  if (lambda > 0) {
    dm.applyKrausChannel(qubit, [
      [c(1), C_ZERO, C_ZERO, c(Math.sqrt(1 - lambda))],
      [C_ZERO, C_ZERO, C_ZERO, c(Math.sqrt(lambda))],
    ]);
  }
}

export function applyReadoutNoise(
  probs: Float64Array,
  numQubits: number,
  p01: number,
  p10: number
): Float64Array {
  const out = new Float64Array(probs);
  if (p01 <= 0 && p10 <= 0) return out;
  const e01 = Math.min(1, Math.max(0, p01));
  const e10 = Math.min(1, Math.max(0, p10));
  const dim = 1 << numQubits;

  for (let q = 0; q < numQubits; q++) {
    const step = 1 << (numQubits - 1 - q);
    const period = step << 1;
    for (let block = 0; block < dim; block += period) {
      for (let j = 0; j < step; j++) {
        const i0 = block + j;
        const i1 = i0 + step;
        const p0 = out[i0];
        const p1 = out[i1];
        out[i0] = (1 - e01) * p0 + e10 * p1;
        out[i1] = e01 * p0 + (1 - e10) * p1;
      }
    }
  }
  return out;
}

export interface NoisySimulationResult {
  readonly numQubits: number;
  readonly shots: number;
  readonly seed: SeedInput;
  readonly densityMatrix: Float64Array;
  readonly exactProbabilities: Float64Array;
  readonly noisyReadoutProbabilities: Float64Array;
  readonly counts: Record<string, number>;
  readonly trace: number;
  readonly purity: number;
  readonly hermError: number;
  readonly minDiagonal: number;
  readonly blochVectors: BlochVector[];
  readonly executionTimeMs: number;
  readonly depth: number;
  readonly hasConditionalWarning: boolean;
}

export function simulateNoisyCircuit(
  circuit: QuantumCircuit,
  noise: NoiseModelConfig,
  options: { shots?: number; seed?: SeedInput } = {}
): NoisySimulationResult {
  const start = performance.now();
  const validation = validateCircuit(circuit, MAX_NOISY_QUBITS);
  if (!validation.valid) {
    throw new Error(`Noisy simulation error: ${validation.errors.join(' ')}`);
  }

  const shots = Math.min(MAX_SHOTS, Math.max(1, Math.floor(options.shots ?? 1024)));
  const seed = options.seed ?? circuit.seed ?? 42;
  const sortedOps = sortOperationsByColumn(circuit.operations);
  const dm = new DensityMatrix(circuit.numQubits);
  let hasConditionalWarning = false;

  const applyOp = (op: CircuitOperation) => {
    if (op.condition) {
      hasConditionalWarning = true;
      return;
    }
    if (op.gate === 'BARRIER') return;
    if (op.gate === 'MEASURE') {
      dm.applyProjectiveMeasurementDephasing(op.qubits[0]);
      return;
    }
    if (op.gate === 'RESET') {
      dm.applyReset(op.qubits[0]);
      return;
    }
    if (op.gate === 'SWAP') {
      dm.applySwap(op.qubits[0], op.qubits[1]);
      for (const q of op.qubits) {
        applyNoiseSequence(dm, q, noise, true);
      }
      return;
    }
    if (op.gate === 'CSWAP') {
      dm.applySwap(op.qubits[1], op.qubits[2], [op.qubits[0]]);
      for (const q of op.qubits) {
        applyNoiseSequence(dm, q, noise, true);
      }
      return;
    }

    const def = GATE_DEFINITIONS[op.gate];
    const [u00, u01, u10, u11] = getTargetMatrix2x2(op.gate, op.params);
    if (def.numControls === 0) {
      dm.applyUnitary2x2(op.qubits[0], [], u00, u01, u10, u11);
      if (op.gate !== 'I') {
        applyNoiseSequence(dm, op.qubits[0], noise, false);
      } else if (noise.enabled) {
        applyNoiseSequence(dm, op.qubits[0], noise, false);
      }
    } else {
      const controls = op.qubits.slice(0, def.numControls);
      const target = op.qubits[def.numControls];
      dm.applyUnitary2x2(target, controls, u00, u01, u10, u11);
      for (const q of op.qubits) {
        applyNoiseSequence(dm, q, noise, true);
      }
    }
  };

  for (const op of sortedOps) {
    applyOp(op);
  }

  const exactProbabilities = dm.getProbabilities();
  const noisyReadoutProbabilities = noise.enabled
    ? applyReadoutNoise(
        exactProbabilities,
        circuit.numQubits,
        noise.readoutError0to1,
        noise.readoutError1to0
      )
    : new Float64Array(exactProbabilities);

  const prng = new SeededPRNG(seed);
  const counts: Record<string, number> = {};
  for (let s = 0; s < shots; s++) {
    const idx = prng.sampleDistribution(noisyReadoutProbabilities);
    const key = idx.toString(2).padStart(circuit.numQubits, '0');
    counts[key] = (counts[key] ?? 0) + 1;
  }

  const blochVectors: BlochVector[] = [];
  for (let q = 0; q < circuit.numQubits; q++) {
    blochVectors.push(dm.getBlochVector(q));
  }

  return {
    numQubits: circuit.numQubits,
    shots,
    seed,
    densityMatrix: dm.data,
    exactProbabilities,
    noisyReadoutProbabilities,
    counts,
    trace: dm.trace(),
    purity: dm.purity(),
    hermError: dm.hermiticityError(),
    minDiagonal: dm.minDiagonal(),
    blochVectors,
    executionTimeMs: performance.now() - start,
    depth: computeCircuitDepth(circuit),
    hasConditionalWarning,
  };
}

export function scaleComplexTuple(t: Kraus2x2, s: number): Kraus2x2 {
  return [cScale(t[0], s), cScale(t[1], s), cScale(t[2], s), cScale(t[3], s)];
}
