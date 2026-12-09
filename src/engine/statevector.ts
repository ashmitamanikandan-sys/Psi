import { Complex, c } from './complex';
import { GATE_DEFINITIONS, getTargetMatrix2x2 } from './gates';
import { SeedInput, SeededPRNG } from './prng';
import {
  CircuitOperation,
  MAX_IDEAL_QUBITS,
  MAX_SHOTS,
  QuantumCircuit,
  computeCircuitDepth,
  evaluateCondition,
  sortOperationsByColumn,
  validateCircuit,
} from './circuit';

export class StateVector {
  readonly numQubits: number;
  readonly dim: number;
  /** Interleaved real/imaginary amplitudes: [re0, im0, re1, im1, ...] */
  readonly data: Float64Array;

  constructor(numQubits: number, initialData?: Float64Array) {
    if (!Number.isInteger(numQubits) || numQubits < 1 || numQubits > MAX_IDEAL_QUBITS) {
      throw new Error(`StateVector supports 1 to ${MAX_IDEAL_QUBITS} qubits.`);
    }
    this.numQubits = numQubits;
    this.dim = 1 << numQubits;
    if (initialData) {
      if (initialData.length !== this.dim * 2) {
        throw new Error(`Expected Float64Array of length ${this.dim * 2}, got ${initialData.length}.`);
      }
      this.data = new Float64Array(initialData);
    } else {
      this.data = new Float64Array(this.dim * 2);
      this.data[0] = 1; // |0...0>
    }
  }

  clone(): StateVector {
    return new StateVector(this.numQubits, this.data);
  }

  getAmplitude(index: number): Complex {
    const o = index * 2;
    return c(this.data[o], this.data[o + 1]);
  }

  setAmplitude(index: number, z: Complex): void {
    const o = index * 2;
    this.data[o] = z.re;
    this.data[o + 1] = z.im;
  }

  normSquared(): number {
    let sum = 0;
    for (let i = 0; i < this.data.length; i++) {
      sum += this.data[i] * this.data[i];
    }
    return sum;
  }

  normalize(): void {
    const norm = Math.sqrt(this.normSquared());
    if (norm === 0) {
      throw new Error('Cannot normalize zero state vector.');
    }
    const inv = 1 / norm;
    for (let i = 0; i < this.data.length; i++) {
      this.data[i] *= inv;
    }
  }

  getProbabilities(): Float64Array {
    const probs = new Float64Array(this.dim);
    for (let i = 0; i < this.dim; i++) {
      const re = this.data[2 * i];
      const im = this.data[2 * i + 1];
      probs[i] = re * re + im * im;
    }
    return probs;
  }

  getQubitProbabilityOne(qubit: number): number {
    const bitMask = 1 << (this.numQubits - 1 - qubit);
    let p1 = 0;
    for (let i = 0; i < this.dim; i++) {
      if ((i & bitMask) !== 0) {
        const re = this.data[2 * i];
        const im = this.data[2 * i + 1];
        p1 += re * re + im * im;
      }
    }
    return Math.min(1, Math.max(0, p1));
  }

  applySingleQubitMatrix(
    target: number,
    u00: Complex,
    u01: Complex,
    u10: Complex,
    u11: Complex
  ): void {
    const step = 1 << (this.numQubits - 1 - target);
    const period = step << 1;
    const d = this.data;

    for (let block = 0; block < this.dim; block += period) {
      for (let j = 0; j < step; j++) {
        const i0 = (block + j) * 2;
        const i1 = (block + j + step) * 2;
        const a0 = d[i0];
        const b0 = d[i0 + 1];
        const a1 = d[i1];
        const b1 = d[i1 + 1];

        d[i0] = u00.re * a0 - u00.im * b0 + (u01.re * a1 - u01.im * b1);
        d[i0 + 1] = u00.re * b0 + u00.im * a0 + (u01.re * b1 + u01.im * a1);

        d[i1] = u10.re * a0 - u10.im * b0 + (u11.re * a1 - u11.im * b1);
        d[i1 + 1] = u10.re * b0 + u10.im * a0 + (u11.re * b1 + u11.im * a1);
      }
    }
  }

  applyControlledMatrix(
    controls: readonly number[],
    target: number,
    u00: Complex,
    u01: Complex,
    u10: Complex,
    u11: Complex
  ): void {
    let controlMask = 0;
    for (const ctrl of controls) {
      controlMask |= 1 << (this.numQubits - 1 - ctrl);
    }
    const targetBit = 1 << (this.numQubits - 1 - target);
    const d = this.data;

    for (let idx = 0; idx < this.dim; idx++) {
      if ((idx & targetBit) === 0 && (idx & controlMask) === controlMask) {
        const i0 = idx * 2;
        const i1 = (idx | targetBit) * 2;
        const a0 = d[i0];
        const b0 = d[i0 + 1];
        const a1 = d[i1];
        const b1 = d[i1 + 1];

        d[i0] = u00.re * a0 - u00.im * b0 + (u01.re * a1 - u01.im * b1);
        d[i0 + 1] = u00.re * b0 + u00.im * a0 + (u01.re * b1 + u01.im * a1);

        d[i1] = u10.re * a0 - u10.im * b0 + (u11.re * a1 - u11.im * b1);
        d[i1 + 1] = u10.re * b0 + u10.im * a0 + (u11.re * b1 + u11.im * a1);
      }
    }
  }

  applySwap(qA: number, qB: number, controls: readonly number[] = []): void {
    const bitA = 1 << (this.numQubits - 1 - qA);
    const bitB = 1 << (this.numQubits - 1 - qB);
    let controlMask = 0;
    for (const ctrl of controls) {
      controlMask |= 1 << (this.numQubits - 1 - ctrl);
    }
    const d = this.data;

    for (let idx = 0; idx < this.dim; idx++) {
      if ((idx & controlMask) !== controlMask) continue;
      const hasA = (idx & bitA) !== 0;
      const hasB = (idx & bitB) !== 0;
      if (!hasA && hasB) {
        const other = (idx | bitA) & ~bitB;
        const i0 = idx * 2;
        const i1 = other * 2;
        const tr = d[i0];
        const ti = d[i0 + 1];
        d[i0] = d[i1];
        d[i0 + 1] = d[i1 + 1];
        d[i1] = tr;
        d[i1 + 1] = ti;
      }
    }
  }

  /**
   * Projects and collapses a single qubit onto 0 or 1 using the provided PRNG.
   */
  measureQubit(qubit: number, prng: SeededPRNG): 0 | 1 {
    const bitMask = 1 << (this.numQubits - 1 - qubit);
    const p1 = this.getQubitProbabilityOne(qubit);
    const p0 = Math.max(0, 1 - p1);
    const outcome: 0 | 1 = prng.next() < p0 ? 0 : 1;
    const normFactor = 1 / Math.sqrt(outcome === 0 ? Math.max(p0, 1e-15) : Math.max(p1, 1e-15));
    const d = this.data;

    for (let i = 0; i < this.dim; i++) {
      const bit = (i & bitMask) !== 0 ? 1 : 0;
      const o = i * 2;
      if (bit === outcome) {
        d[o] *= normFactor;
        d[o + 1] *= normFactor;
      } else {
        d[o] = 0;
        d[o + 1] = 0;
      }
    }
    return outcome;
  }

  /**
   * Resets a single qubit to |0> by projecting onto a sampled outcome and flipping if |1>.
   */
  resetQubit(qubit: number, prng: SeededPRNG): void {
    const outcome = this.measureQubit(qubit, prng);
    if (outcome === 1) {
      const [u00, u01, u10, u11] = getTargetMatrix2x2('X');
      this.applySingleQubitMatrix(qubit, u00, u01, u10, u11);
    }
  }

  applyOperation(op: CircuitOperation, prng: SeededPRNG, classicalBits?: Uint8Array): boolean {
    if (op.condition && classicalBits && !evaluateCondition(op.condition, classicalBits)) {
      return false;
    }

    if (op.gate === 'BARRIER' || op.gate === 'I') {
      return true;
    }
    if (op.gate === 'MEASURE') {
      const outcome = this.measureQubit(op.qubits[0], prng);
      if (classicalBits) {
        const cIdx = op.clbit ?? op.qubits[0];
        if (cIdx >= 0 && cIdx < classicalBits.length) {
          classicalBits[cIdx] = outcome;
        }
      }
      return true;
    }
    if (op.gate === 'RESET') {
      this.resetQubit(op.qubits[0], prng);
      return true;
    }
    if (op.gate === 'SWAP') {
      this.applySwap(op.qubits[0], op.qubits[1]);
      return true;
    }
    if (op.gate === 'CSWAP') {
      this.applySwap(op.qubits[1], op.qubits[2], [op.qubits[0]]);
      return true;
    }

    const def = GATE_DEFINITIONS[op.gate];
    const [u00, u01, u10, u11] = getTargetMatrix2x2(op.gate, op.params);

    if (def.numControls === 0) {
      this.applySingleQubitMatrix(op.qubits[0], u00, u01, u10, u11);
    } else {
      const controls = op.qubits.slice(0, def.numControls);
      const target = op.qubits[def.numControls];
      this.applyControlledMatrix(controls, target, u00, u01, u10, u11);
    }
    return true;
  }
}

export interface SimulationOptions {
  shots?: number;
  seed?: SeedInput;
  /** Optional callback to abort long simulations. */
  shouldCancel?: () => boolean;
}

export interface IdealSimulationResult {
  readonly numQubits: number;
  readonly numClassicalBits: number;
  readonly shots: number;
  readonly seed: SeedInput;
  readonly counts: Record<string, number>;
  readonly exactProbabilities: Float64Array | null;
  readonly finalState: Float64Array;
  readonly classicalBits: Uint8Array;
  readonly hasMidCircuitMeasurement: boolean;
  readonly executionTimeMs: number;
  readonly depth: number;
  readonly gateCount: number;
  readonly normError: number;
  readonly cancelled: boolean;
}

export interface TimelineStep {
  readonly stepIndex: number;
  readonly operation: CircuitOperation | null;
  readonly applied: boolean;
  readonly stateAfter: Float64Array;
  readonly classicalBits: Uint8Array;
  readonly probabilities: Float64Array;
  readonly note: string;
}

export interface TimelineResult {
  readonly steps: readonly TimelineStep[];
  readonly seed: SeedInput;
  readonly executionTimeMs: number;
}

function hasDynamicFlow(ops: readonly CircuitOperation[]): boolean {
  let seenMeasure = false;
  for (const op of ops) {
    if (op.condition || op.gate === 'RESET') {
      return true;
    }
    if (op.gate === 'MEASURE') {
      seenMeasure = true;
    } else if (seenMeasure && op.gate !== 'BARRIER') {
      return true;
    }
  }
  return false;
}

function formatBitstring(index: number, width: number): string {
  return index.toString(2).padStart(width, '0');
}

function formatClassicalRegister(bits: Uint8Array, length: number): string {
  let s = '';
  for (let i = 0; i < length; i++) {
    s += bits[i] ? '1' : '0';
  }
  return s;
}

export function simulateCircuit(
  circuit: QuantumCircuit,
  options: SimulationOptions = {}
): IdealSimulationResult {
  const start = performance.now();
  const validation = validateCircuit(circuit, MAX_IDEAL_QUBITS);
  if (!validation.valid) {
    throw new Error(`Invalid circuit: ${validation.errors.join(' ')}`);
  }

  const shots = Math.min(MAX_SHOTS, Math.max(1, Math.floor(options.shots ?? 1024)));
  const seed = options.seed ?? circuit.seed ?? 42;
  const sortedOps = sortOperationsByColumn(circuit.operations);
  const dynamic = hasDynamicFlow(sortedOps);
  const depth = computeCircuitDepth(circuit);
  const gateCount = sortedOps.filter((o) => o.gate !== 'BARRIER').length;
  const hasMeasurements = sortedOps.some((o) => o.gate === 'MEASURE');

  const counts: Record<string, number> = {};

  if (!dynamic) {
    const sv = new StateVector(circuit.numQubits);
    const prng = new SeededPRNG(seed);

    // Execute all unitary operations before terminal measurements
    const terminalMeasures: CircuitOperation[] = [];
    for (const op of sortedOps) {
      if (options.shouldCancel?.()) {
        return {
          numQubits: circuit.numQubits,
          numClassicalBits: circuit.numClassicalBits,
          shots,
          seed,
          counts,
          exactProbabilities: null,
          finalState: sv.data,
          classicalBits: new Uint8Array(circuit.numClassicalBits),
          hasMidCircuitMeasurement: false,
          executionTimeMs: performance.now() - start,
          depth,
          gateCount,
          normError: Math.abs(1 - sv.normSquared()),
          cancelled: true,
        };
      }
      if (op.gate === 'MEASURE') {
        terminalMeasures.push(op);
      } else {
        sv.applyOperation(op, prng);
      }
    }

    const preMeasureProbs = sv.getProbabilities();
    const normError = Math.abs(1 - sv.normSquared());

    // Sample shots directly from the exact pre-measurement state probabilities
    for (let s = 0; s < shots; s++) {
      if ((s & 1023) === 0 && options.shouldCancel?.()) {
        return {
          numQubits: circuit.numQubits,
          numClassicalBits: circuit.numClassicalBits,
          shots: s,
          seed,
          counts,
          exactProbabilities: preMeasureProbs,
          finalState: sv.data,
          classicalBits: new Uint8Array(circuit.numClassicalBits),
          hasMidCircuitMeasurement: false,
          executionTimeMs: performance.now() - start,
          depth,
          gateCount,
          normError,
          cancelled: true,
        };
      }
      const basisIdx = prng.sampleDistribution(preMeasureProbs);
      if (hasMeasurements && circuit.numClassicalBits > 0) {
        const cBits = new Uint8Array(circuit.numClassicalBits);
        for (const mOp of terminalMeasures) {
          const q = mOp.qubits[0];
          const bitVal = (basisIdx >> (circuit.numQubits - 1 - q)) & 1;
          const cIdx = mOp.clbit ?? q;
          if (cIdx >= 0 && cIdx < cBits.length) {
            cBits[cIdx] = bitVal;
          }
        }
        const key = formatClassicalRegister(cBits, circuit.numClassicalBits);
        counts[key] = (counts[key] ?? 0) + 1;
      } else {
        const key = formatBitstring(basisIdx, circuit.numQubits);
        counts[key] = (counts[key] ?? 0) + 1;
      }
    }

    // Representative classical bits from one collapsed state if measurements exist
    const repBits = new Uint8Array(circuit.numClassicalBits);
    if (hasMeasurements) {
      const repIdx = prng.sampleDistribution(preMeasureProbs);
      for (const mOp of terminalMeasures) {
        const q = mOp.qubits[0];
        const bitVal = (repIdx >> (circuit.numQubits - 1 - q)) & 1;
        const cIdx = mOp.clbit ?? q;
        if (cIdx >= 0 && cIdx < repBits.length) {
          repBits[cIdx] = bitVal;
        }
      }
    }

    return {
      numQubits: circuit.numQubits,
      numClassicalBits: circuit.numClassicalBits,
      shots,
      seed,
      counts,
      exactProbabilities: preMeasureProbs,
      finalState: sv.data,
      classicalBits: repBits,
      hasMidCircuitMeasurement: false,
      executionTimeMs: performance.now() - start,
      depth,
      gateCount,
      normError,
      cancelled: false,
    };
  }

  // Dynamic path: mid-circuit measurements, resets, or classical conditionals
  const prng = new SeededPRNG(seed);
  let lastState: Float64Array = new Float64Array(1 << (circuit.numQubits + 1));
  let lastBits: Uint8Array = new Uint8Array(circuit.numClassicalBits);
  let lastNormError = 0;

  // Cap per-shot statevector trajectories gracefully if qubits are large
  const effectiveShots = circuit.numQubits >= 10 ? Math.min(shots, 512) : shots;

  for (let s = 0; s < effectiveShots; s++) {
    if ((s & 63) === 0 && options.shouldCancel?.()) {
      return {
        numQubits: circuit.numQubits,
        numClassicalBits: circuit.numClassicalBits,
        shots: s,
        seed,
        counts,
        exactProbabilities: null,
        finalState: lastState,
        classicalBits: lastBits,
        hasMidCircuitMeasurement: true,
        executionTimeMs: performance.now() - start,
        depth,
        gateCount,
        normError: lastNormError,
        cancelled: true,
      };
    }

    const sv = new StateVector(circuit.numQubits);
    const cBits = new Uint8Array(circuit.numClassicalBits);
    for (const op of sortedOps) {
      sv.applyOperation(op, prng, cBits);
    }
    const key =
      hasMeasurements && circuit.numClassicalBits > 0
        ? formatClassicalRegister(cBits, circuit.numClassicalBits)
        : formatBitstring(prng.sampleDistribution(sv.getProbabilities()), circuit.numQubits);
    counts[key] = (counts[key] ?? 0) + 1;

    if (s === effectiveShots - 1) {
      lastState = sv.data;
      lastBits = cBits;
      lastNormError = Math.abs(1 - sv.normSquared());
    }
  }

  return {
    numQubits: circuit.numQubits,
    numClassicalBits: circuit.numClassicalBits,
    shots: effectiveShots,
    seed,
    counts,
    exactProbabilities: null,
    finalState: lastState,
    classicalBits: lastBits,
    hasMidCircuitMeasurement: true,
    executionTimeMs: performance.now() - start,
    depth,
    gateCount,
    normError: lastNormError,
    cancelled: false,
  };
}

/**
 * Generates step-by-step intermediate state snapshots for Quantum Microscope & Quantum Timeline.
 */
export function simulateTimeline(
  circuit: QuantumCircuit,
  seed: SeedInput = circuit.seed ?? 42
): TimelineResult {
  const start = performance.now();
  const validation = validateCircuit(circuit, MAX_IDEAL_QUBITS);
  if (!validation.valid) {
    throw new Error(`Invalid circuit: ${validation.errors.join(' ')}`);
  }

  const sortedOps = sortOperationsByColumn(circuit.operations);
  const sv = new StateVector(circuit.numQubits);
  const cBits = new Uint8Array(circuit.numClassicalBits);
  const prng = new SeededPRNG(seed);

  const steps: TimelineStep[] = [
    {
      stepIndex: 0,
      operation: null,
      applied: true,
      stateAfter: new Float64Array(sv.data),
      classicalBits: new Uint8Array(cBits),
      probabilities: sv.getProbabilities(),
      note: `Initial state |${'0'.repeat(circuit.numQubits)}⟩`,
    },
  ];

  for (let i = 0; i < sortedOps.length; i++) {
    const op = sortedOps[i];
    const applied = sv.applyOperation(op, prng, cBits);
    const def = GATE_DEFINITIONS[op.gate];
    let note = `${def.name} on q[${op.qubits.join(', ')}]`;
    if (!applied) {
      note += ' (skipped — classical condition not met)';
    } else if (op.gate === 'MEASURE') {
      const cIdx = op.clbit ?? op.qubits[0];
      note = `Measured q[${op.qubits[0]}] → c[${cIdx}] = ${cBits[cIdx] ?? 0} (state collapsed in simulation)`;
    }
    steps.push({
      stepIndex: i + 1,
      operation: op,
      applied,
      stateAfter: new Float64Array(sv.data),
      classicalBits: new Uint8Array(cBits),
      probabilities: sv.getProbabilities(),
      note,
    });
  }

  return {
    steps,
    seed,
    executionTimeMs: performance.now() - start,
  };
}
