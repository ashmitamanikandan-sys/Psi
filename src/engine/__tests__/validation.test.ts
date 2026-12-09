import { describe, expect, it } from 'vitest';
import { LAB_EXPERIMENTS } from '../../data/labExperiments';
import { ACADEMY_CHAPTERS } from '../../data/academyChapters';
import { simulateCircuit } from '../statevector';
import { DEFAULT_IDEAL_NOISE_CONFIG, simulateNoisyCircuit } from '../density';
import {
  decodeCircuitShareFragment,
  encodeCircuitShareFragment,
  parseImportedProjectJSON,
} from '../../storage/db';

describe('Lab Experiments Scientific Validation', () => {
  it('executes all 12 curated Lab experiments without errors', () => {
    for (const exp of LAB_EXPERIMENTS) {
      const circ = exp.buildCircuit(exp.param?.defaultValue ?? '');
      const res = simulateCircuit(circ, { shots: 512, seed: 42 });
      expect(res.cancelled).toBe(false);
      expect(res.normError).toBeLessThan(1e-10);
      expect(Object.values(res.counts).reduce((a, b) => a + b, 0)).toBeGreaterThan(0);
    }
  });

  it('verifies Deutsch-Jozsa constant vs balanced separation', () => {
    const dj = LAB_EXPERIMENTS.find((e) => e.id === 'deutsch-jozsa')!;
    const constRes = simulateCircuit(dj.buildCircuit('const1'), { shots: 256, seed: 1 });
    expect(constRes.counts['00']).toBe(256);

    const balRes = simulateCircuit(dj.buildCircuit('balanced'), { shots: 256, seed: 1 });
    expect(balRes.counts['00'] ?? 0).toBe(0);
  });

  it('verifies Bernstein-Vazirani recovers hidden secret string s = 101', () => {
    const bv = LAB_EXPERIMENTS.find((e) => e.id === 'bernstein-vazirani')!;
    const res = simulateCircuit(bv.buildCircuit('101'), { shots: 256, seed: 1 });
    expect(res.counts['101']).toBe(256);
  });

  it('verifies Grover 2-qubit search amplifies target |10⟩ to 100%', () => {
    const grover = LAB_EXPERIMENTS.find((e) => e.id === 'grover-search')!;
    const res = simulateCircuit(grover.buildCircuit('10'), { shots: 256, seed: 1 });
    expect(res.counts['10']).toBe(256);
  });

  it('verifies 3-qubit QFT produces uniform 1/8 magnitudes', () => {
    const qft = LAB_EXPERIMENTS.find((e) => e.id === 'quantum-fourier-transform')!;
    const res = simulateCircuit(qft.buildCircuit('101'), { shots: 256, seed: 1 });
    for (let i = 0; i < 8; i++) {
      expect(res.exactProbabilities![i]).toBeCloseTo(1 / 8, 10);
    }
  });

  it('verifies 3-qubit bit-flip error correction recovers logical |ψ⟩ across all single-qubit errors', () => {
    const qec = LAB_EXPERIMENTS.find((e) => e.id === 'bit-flip-error-correction')!;
    for (const errPos of ['none', '0', '1', '2']) {
      const res = simulateCircuit(qec.buildCircuit(errPos), { shots: 2000, seed: 42 });
      const p1 = (res.counts['1'] ?? 0) / res.shots;
      // Prepared RY(2pi/3)|0> has sin^2(pi/3) = 0.75 probability of |1>
      expect(Math.abs(p1 - 0.75)).toBeLessThan(0.03);
    }
  });
});

describe('Academy Course Completeness', () => {
  it('contains all 12 complete chapters with runnable example circuits and quizzes', () => {
    expect(ACADEMY_CHAPTERS).toHaveLength(12);
    for (const ch of ACADEMY_CHAPTERS) {
      expect(ch.definitions.length).toBeGreaterThan(0);
      expect(ch.sections.length).toBeGreaterThan(0);
      expect(ch.quiz.length).toBeGreaterThan(0);
      const res = simulateCircuit(ch.exampleCircuit, { shots: 128, seed: 1 });
      expect(res.normError).toBeLessThan(1e-10);
    }
  });
});

describe('Thermal T1/T2 Relaxation & Persistence Serialization', () => {
  it('applies physically consistent T1/T2 thermal relaxation in DensityMatrix', () => {
    const res = simulateNoisyCircuit(
      {
        id: 't1_test',
        name: 'T1/T2',
        numQubits: 1,
        numClassicalBits: 1,
        operations: [{ id: 'x', gate: 'X', qubits: [0], column: 0 }],
      },
      {
        ...DEFAULT_IDEAL_NOISE_CONFIG,
        enabled: true,
        useThermalModel: true,
        t1Us: 10,
        t2Us: 15,
        singleQubitGateUs: 2,
      }
    );
    expect(res.trace).toBeCloseTo(1, 10);
    expect(res.hermError).toBeLessThan(1e-12);
    // Excited state |1> decays partially toward |0> with gamma = 1 - exp(-2/10)
    const expectedP0 = 1 - Math.exp(-0.2);
    expect(res.exactProbabilities[0]).toBeCloseTo(expectedP0, 8);
  });

  it('round-trips shareable URL fragments and rejects malformed import JSON safely', () => {
    const src = LAB_EXPERIMENTS[1].buildCircuit('phi_plus');
    const frag = encodeCircuitShareFragment(src);
    const decoded = decodeCircuitShareFragment(frag);
    expect(decoded.circuit).not.toBeNull();
    expect(decoded.circuit!.operations.length).toBe(src.operations.length);

    const badFrag = decodeCircuitShareFragment('not-valid-base64!!!');
    expect(badFrag.circuit).toBeNull();
    expect(badFrag.error).toBeTruthy();

    const badJson = parseImportedProjectJSON('{broken json');
    expect(badJson.circuit).toBeNull();
    expect(badJson.error).toBeTruthy();
  });
});
