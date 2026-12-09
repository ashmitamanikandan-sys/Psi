import { describe, expect, it } from 'vitest';
import {
  c,
  cAbs2,
  cAdd,
  cApproxEqual,
  cDiv,
  cMul,
  cSub,
  isHermitian,
  isUnitary,
} from '../complex';
import { GATE_IDS, GATE_DEFINITIONS, getGateMatrix } from '../gates';
import {
  QuantumCircuit,
  createEmptyCircuit,
  validateCircuit,
} from '../circuit';
import { StateVector, simulateCircuit, simulateTimeline } from '../statevector';
import {
  compareDistributions,
  computeAllBlochVectors,
  computeBipartitionEntropy,
  countsToProbabilities,
  pureStateFidelity,
} from '../analysis';
import {
  DEFAULT_IDEAL_NOISE_CONFIG,
  DensityMatrix,
  simulateNoisyCircuit,
} from '../density';
import { circuitToOpenQASM, parseOpenQASM } from '../qasm';

describe('Complex Arithmetic & Linear Algebra', () => {
  it('performs basic complex arithmetic accurately', () => {
    const a = c(3, 4);
    const b = c(1, -2);
    expect(cApproxEqual(cAdd(a, b), c(4, 2))).toBe(true);
    expect(cApproxEqual(cSub(a, b), c(2, 6))).toBe(true);
    expect(cApproxEqual(cMul(a, b), c(11, -2))).toBe(true);
    expect(cApproxEqual(cDiv(c(11, -2), b), a)).toBe(true);
    expect(cAbs2(a)).toBeCloseTo(25, 12);
  });

  it('verifies all unitary gate matrices satisfy U†U = I', () => {
    for (const id of GATE_IDS) {
      const def = GATE_DEFINITIONS[id];
      if (!def.isUnitary) continue;
      const mat = getGateMatrix(id, def.defaultParams);
      expect(isUnitary(mat, 1e-10)).toBe(true);
    }
  });
});

describe('StateVector Simulation & Reference Quantum Identities', () => {
  it('applying H to |0⟩ produces equal probabilities and H² = I returns |0⟩', () => {
    const c1: QuantumCircuit = {
      ...createEmptyCircuit(1, 'Hadamard'),
      operations: [{ id: '1', gate: 'H', qubits: [0], column: 0 }],
    };
    const r1 = simulateCircuit(c1, { shots: 2000, seed: 7 });
    expect(r1.exactProbabilities![0]).toBeCloseTo(0.5, 10);
    expect(r1.exactProbabilities![1]).toBeCloseTo(0.5, 10);
    expect(r1.normError).toBeLessThan(1e-12);

    const c2: QuantumCircuit = {
      ...createEmptyCircuit(1, 'H-H'),
      operations: [
        { id: '1', gate: 'H', qubits: [0], column: 0 },
        { id: '2', gate: 'H', qubits: [0], column: 1 },
      ],
    };
    const r2 = simulateCircuit(c2, { shots: 100, seed: 7 });
    expect(r2.exactProbabilities![0]).toBeCloseTo(1, 10);
    expect(r2.exactProbabilities![1]).toBeCloseTo(0, 10);
  });

  it('applying X twice returns original state', () => {
    const circ: QuantumCircuit = {
      ...createEmptyCircuit(1, 'X-X'),
      operations: [
        { id: '1', gate: 'X', qubits: [0], column: 0 },
        { id: '2', gate: 'X', qubits: [0], column: 1 },
      ],
    };
    const res = simulateCircuit(circ, { shots: 100 });
    expect(res.exactProbabilities![0]).toBeCloseTo(1, 12);
    expect(res.exactProbabilities![1]).toBeCloseTo(0, 12);
  });

  it('verifies qubit ordering convention q0 = MSB', () => {
    const circ: QuantumCircuit = {
      ...createEmptyCircuit(2, 'Ordering'),
      operations: [{ id: '1', gate: 'X', qubits: [0], column: 0 }],
    };
    const res = simulateCircuit(circ, { shots: 128 });
    // q0=1, q1=0 -> |10> -> index 2
    expect(res.exactProbabilities![2]).toBeCloseTo(1, 12);
    expect(res.counts['10']).toBe(128);
  });

  it('Bell circuit produces only 00 and 11 outcomes and maximally entangled reduced states', () => {
    const bell: QuantumCircuit = {
      ...createEmptyCircuit(2, 'Bell'),
      operations: [
        { id: '1', gate: 'H', qubits: [0], column: 0 },
        { id: '2', gate: 'CX', qubits: [0, 1], column: 1 },
      ],
    };
    const res = simulateCircuit(bell, { shots: 2048, seed: 123 });
    expect(res.exactProbabilities![0]).toBeCloseTo(0.5, 10);
    expect(res.exactProbabilities![1]).toBeCloseTo(0, 10);
    expect(res.exactProbabilities![2]).toBeCloseTo(0, 10);
    expect(res.exactProbabilities![3]).toBeCloseTo(0.5, 10);
    expect((res.counts['01'] ?? 0) + (res.counts['10'] ?? 0)).toBe(0);

    // Reduced single-qubit Bloch vectors sit at the origin with purity 0.5
    const bloch = computeAllBlochVectors(res.finalState, 2);
    expect(bloch[0].radius).toBeCloseTo(0, 10);
    expect(bloch[0].purity).toBeCloseTo(0.5, 10);
    expect(bloch[1].radius).toBeCloseTo(0, 10);

    // Bipartite entanglement entropy is 1.0 ebit
    const ent = computeBipartitionEntropy(res.finalState, 2, [0]);
    expect(ent.entropy).toBeCloseTo(1.0, 10);
  });

  it('GHZ 3-qubit state produces only 000 and 111', () => {
    const ghz: QuantumCircuit = {
      ...createEmptyCircuit(3, 'GHZ'),
      operations: [
        { id: '1', gate: 'H', qubits: [0], column: 0 },
        { id: '2', gate: 'CX', qubits: [0, 1], column: 1 },
        { id: '3', gate: 'CX', qubits: [1, 2], column: 2 },
      ],
    };
    const res = simulateCircuit(ghz, { shots: 1000, seed: 9 });
    expect(res.exactProbabilities![0]).toBeCloseTo(0.5, 10);
    expect(res.exactProbabilities![7]).toBeCloseTo(0.5, 10);
    expect((res.counts['000'] ?? 0) + (res.counts['111'] ?? 0)).toBe(1000);
  });

  it('relative phase Z between Hadamards flips interference from |0⟩ to |1⟩', () => {
    const circ: QuantumCircuit = {
      ...createEmptyCircuit(1, 'Interference'),
      operations: [
        { id: '1', gate: 'H', qubits: [0], column: 0 },
        { id: '2', gate: 'Z', qubits: [0], column: 1 },
        { id: '3', gate: 'H', qubits: [0], column: 2 },
      ],
    };
    const res = simulateCircuit(circ, { shots: 100 });
    expect(res.exactProbabilities![0]).toBeCloseTo(0, 12);
    expect(res.exactProbabilities![1]).toBeCloseTo(1, 12);
  });

  it('supports seeded deterministic measurement shots and collapse', () => {
    const circ: QuantumCircuit = {
      ...createEmptyCircuit(1, 'Seeded'),
      operations: [
        { id: '1', gate: 'H', qubits: [0], column: 0 },
        { id: '2', gate: 'MEASURE', qubits: [0], clbit: 0, column: 1 },
      ],
    };
    const rA = simulateCircuit(circ, { shots: 512, seed: 'psi-test' });
    const rB = simulateCircuit(circ, { shots: 512, seed: 'psi-test' });
    expect(rA.counts).toEqual(rB.counts);

    const tl = simulateTimeline(circ, 77);
    const measuredState = tl.steps[2].stateAfter;
    const p0 = measuredState[0] ** 2 + measuredState[1] ** 2;
    const p1 = measuredState[2] ** 2 + measuredState[3] ** 2;
    expect(p0 === 1 || p1 === 1).toBe(true);
  });

  it('handles Reset and Quantum Teleportation with classical feed-forward', () => {
    // Prepare |1> via X, then reset -> |0>
    const resetCirc: QuantumCircuit = {
      ...createEmptyCircuit(1, 'Reset'),
      operations: [
        { id: '1', gate: 'X', qubits: [0], column: 0 },
        { id: '2', gate: 'RESET', qubits: [0], column: 1 },
      ],
    };
    const resetRes = simulateCircuit(resetCirc, { shots: 64, seed: 11 });
    expect(resetRes.counts['0']).toBe(64);

    // Teleport RY(1.2) from q0 to q2 using classical feed-forward
    const theta = 1.2;
    const teleport: QuantumCircuit = {
      ...createEmptyCircuit(3, 'Teleportation', 3),
      operations: [
        { id: 'p', gate: 'RY', qubits: [0], params: [theta], column: 0 },
        { id: 'h1', gate: 'H', qubits: [1], column: 0 },
        { id: 'cx1', gate: 'CX', qubits: [1, 2], column: 1 },
        { id: 'cx0', gate: 'CX', qubits: [0, 1], column: 2 },
        { id: 'h0', gate: 'H', qubits: [0], column: 3 },
        { id: 'm0', gate: 'MEASURE', qubits: [0], clbit: 0, column: 4 },
        { id: 'm1', gate: 'MEASURE', qubits: [1], clbit: 1, column: 4 },
        {
          id: 'fx',
          gate: 'X',
          qubits: [2],
          column: 5,
          condition: { kind: 'bit', clbit: 1, value: 1 },
        },
        {
          id: 'fz',
          gate: 'Z',
          qubits: [2],
          column: 6,
          condition: { kind: 'bit', clbit: 0, value: 1 },
        },
        { id: 'm2', gate: 'MEASURE', qubits: [2], clbit: 2, column: 7 },
      ],
    };
    const res = simulateCircuit(teleport, { shots: 2000, seed: 55 });
    let countQ2One = 0;
    for (const [bits, count] of Object.entries(res.counts)) {
      if (bits[2] === '1') countQ2One += count;
    }
    const observedP1 = countQ2One / res.shots;
    const expectedP1 = Math.sin(theta / 2) ** 2;
    expect(Math.abs(observedP1 - expectedP1)).toBeLessThan(0.03);
  });

  it('rejects invalid operations explicitly', () => {
    const bad: QuantumCircuit = {
      ...createEmptyCircuit(2, 'Bad'),
      operations: [{ id: '1', gate: 'CX', qubits: [0, 0], column: 0 }],
    };
    const v = validateCircuit(bad);
    expect(v.valid).toBe(false);
    expect(() => simulateCircuit(bad)).toThrow();
  });

  it('computes identical state fidelity = 1', () => {
    const sv1 = new StateVector(2);
    const sv2 = new StateVector(2);
    expect(pureStateFidelity(sv1.data, sv2.data)).toBeCloseTo(1, 12);
  });
});

describe('Density Matrix & Noise Simulation', () => {
  it('zero noise reproduces ideal behavior and preserves trace, Hermiticity, positivity', () => {
    const bell: QuantumCircuit = {
      ...createEmptyCircuit(2, 'Bell'),
      operations: [
        { id: '1', gate: 'H', qubits: [0], column: 0 },
        { id: '2', gate: 'CX', qubits: [0, 1], column: 1 },
      ],
    };
    const ideal = simulateCircuit(bell, { shots: 1024 });
    const noisy = simulateNoisyCircuit(bell, DEFAULT_IDEAL_NOISE_CONFIG, { shots: 1024 });
    expect(noisy.trace).toBeCloseTo(1, 10);
    expect(noisy.hermError).toBeLessThan(1e-12);
    expect(noisy.minDiagonal).toBeGreaterThanOrEqual(-1e-12);
    expect(noisy.purity).toBeCloseTo(1, 10);
    expect(noisy.exactProbabilities[0]).toBeCloseTo(ideal.exactProbabilities![0], 10);
    expect(noisy.exactProbabilities[3]).toBeCloseTo(ideal.exactProbabilities![3], 10);
  });

  it('complete amplitude damping returns excited qubit |1⟩ to ground state |0⟩', () => {
    const excited: QuantumCircuit = {
      ...createEmptyCircuit(1, 'Excited'),
      operations: [{ id: '1', gate: 'X', qubits: [0], column: 0 }],
    };
    const res = simulateNoisyCircuit(excited, {
      ...DEFAULT_IDEAL_NOISE_CONFIG,
      enabled: true,
      amplitudeDamping: 1.0,
    });
    expect(res.exactProbabilities[0]).toBeCloseTo(1, 10);
    expect(res.exactProbabilities[1]).toBeCloseTo(0, 10);
    expect(res.trace).toBeCloseTo(1, 10);
    expect(res.purity).toBeCloseTo(1, 10);
  });

  it('depolarizing noise keeps density matrix valid and reduces purity', () => {
    const circ: QuantumCircuit = {
      ...createEmptyCircuit(2, 'Depol'),
      operations: [
        { id: '1', gate: 'H', qubits: [0], column: 0 },
        { id: '2', gate: 'CX', qubits: [0, 1], column: 1 },
      ],
    };
    const res = simulateNoisyCircuit(circ, {
      ...DEFAULT_IDEAL_NOISE_CONFIG,
      enabled: true,
      depolarizingProb: 0.15,
    });
    expect(res.trace).toBeCloseTo(1, 10);
    expect(res.hermError).toBeLessThan(1e-10);
    expect(res.minDiagonal).toBeGreaterThanOrEqual(-1e-12);
    expect(res.purity).toBeLessThan(1);
    expect(res.purity).toBeGreaterThanOrEqual(0.25);

    const dm = new DensityMatrix(2, res.densityMatrix);
    expect(dm.fidelityWithPureState(simulateCircuit(circ).finalState)).toBeLessThan(1);
    expect(isHermitian({ rows: 4, cols: 4, data: Array.from({ length: 16 }, (_, idx) => dm.getEntry(Math.floor(idx / 4), idx % 4)) }, 1e-10)).toBe(true);
  });
});

describe('OpenQASM 2.0 Parser & Bidirectional Conversion', () => {
  it('parses valid OpenQASM 2.0 and round-trips canonical circuits', () => {
    const qasm = `
      OPENQASM 2.0;
      include "qelib1.inc";
      qreg q[2];
      creg c[2];
      h q[0];
      rx(pi/2) q[1];
      cx q[0], q[1];
      measure q[0] -> c[0];
      measure q[1] -> c[1];
    `;
    const parsed = parseOpenQASM(qasm);
    expect(parsed.success).toBe(true);
    expect(parsed.circuit).not.toBeNull();
    const res1 = simulateCircuit(parsed.circuit!, { shots: 500, seed: 42 });

    const exported = circuitToOpenQASM(parsed.circuit!);
    const reparsed = parseOpenQASM(exported);
    expect(reparsed.success).toBe(true);
    const res2 = simulateCircuit(reparsed.circuit!, { shots: 500, seed: 42 });

    const cmp = compareDistributions(
      countsToProbabilities(res1.counts),
      countsToProbabilities(res2.counts)
    );
    expect(cmp.tvd).toBeCloseTo(0, 10);
  });

  it('rejects invalid OpenQASM statements with clear line numbers', () => {
    const badQasm = `
      OPENQASM 2.0;
      qreg q[2];
      unknown_gate q[0];
      h q[5];
    `;
    const parsed = parseOpenQASM(badQasm);
    expect(parsed.success).toBe(false);
    expect(parsed.errors.length).toBeGreaterThanOrEqual(2);
  });
});
