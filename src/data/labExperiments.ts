import { QuantumCircuit } from '../engine/circuit';

export interface LabExperimentParam {
  readonly key: string;
  readonly label: string;
  readonly options: readonly { label: string; value: string }[];
  readonly defaultValue: string;
}

export interface LabExperiment {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly category: 'Fundamentals' | 'Communication' | 'Algorithms' | 'Error Correction';
  readonly objective: string;
  readonly accessibleExplanation: string;
  readonly mathLatex: string;
  readonly expectedTheory: string;
  readonly suggestedModifications: readonly string[];
  readonly interpretationGuide: string;
  readonly param?: LabExperimentParam;
  readonly buildCircuit: (paramValue: string) => QuantumCircuit;
}

export const LAB_EXPERIMENTS: LabExperiment[] = [
  {
    id: 'single-superposition',
    number: 1,
    title: 'Single-Qubit Superposition',
    category: 'Fundamentals',
    objective: 'Prepare an equal superposition and verify the Born rule probabilities P(0) = P(1) = 0.5.',
    accessibleExplanation:
      'Applying a Hadamard gate (H) to a qubit initialized in |0⟩ rotates it onto the equator of the Bloch sphere. Before measurement, the qubit has well-defined amplitudes for both |0⟩ and |1⟩; measurement collapses it randomly with equal 50% likelihood.',
    mathLatex: 'H|0\\rangle = \\frac{|0\\rangle + |1\\rangle}{\\sqrt{2}},\\quad P(0) = |\\tfrac{1}{\\sqrt{2}}|^2 = 0.5',
    expectedTheory: 'Ideal statevector probabilities are exactly 50% |0⟩ and 50% |1⟩; finite-shot counts fluctuate around N/2 by roughly ±√N/2.',
    suggestedModifications: [
      'Change the initial state from |0⟩ to |1⟩ by adding an X gate before H.',
      'Replace H with RY(π/3) to create an unequal 75% / 25% superposition.',
    ],
    interpretationGuide: 'A 50/50 split confirms superposition amplitude magnitudes; inspecting the State view shows ⟨X⟩ = +1 or ⟨X⟩ = −1 depending on phase.',
    param: {
      key: 'init',
      label: 'Initial State',
      defaultValue: '0',
      options: [
        { label: '|0⟩ → H|0⟩ = |+⟩', value: '0' },
        { label: '|1⟩ → H|1⟩ = |−⟩', value: '1' },
      ],
    },
    buildCircuit: (val) => ({
      id: 'lab_sup',
      name: 'Lab 01: Single-Qubit Superposition',
      numQubits: 1,
      numClassicalBits: 1,
      seed: 42,
      operations: [
        ...(val === '1' ? [{ id: 'x0', gate: 'X' as const, qubits: [0], column: 0 }] : []),
        { id: 'h0', gate: 'H', qubits: [0], column: val === '1' ? 1 : 0 },
        { id: 'm0', gate: 'MEASURE', qubits: [0], clbit: 0, column: val === '1' ? 2 : 1 },
      ],
    }),
  },
  {
    id: 'bell-state',
    number: 2,
    title: 'Bell State Preparation',
    category: 'Fundamentals',
    objective: 'Generate all four maximally entangled two-qubit Bell states and observe perfect correlation.',
    accessibleExplanation:
      'A Hadamard on q[0] followed by CNOT(q[0] → q[1]) links the two qubits so they can no longer be described independently. Measuring q[0] instantly reveals the state of q[1] without faster-than-light signalling.',
    mathLatex: '|\\Phi^+\\rangle = \\frac{|00\\rangle + |11\\rangle}{\\sqrt{2}},\\quad |\\Psi^+\\rangle = \\frac{|01\\rangle + |10\\rangle}{\\sqrt{2}}',
    expectedTheory: 'Ideal Φ± states produce strictly 00 and 11 (0% on 01/10); Ψ± states produce strictly 01 and 10. Reduced single-qubit purity is 0.5.',
    suggestedModifications: [
      'Switch between Φ⁺, Φ⁻, Ψ⁺, and Ψ⁻ to observe phase and parity correlations.',
      'Check the State tab to verify both Bloch vectors sit at (0, 0, 0).',
    ],
    interpretationGuide: 'Zero counts on anti-correlated bitstrings (for Φ states) verify coherent two-qubit entanglement.',
    param: {
      key: 'bell',
      label: 'Bell Basis State',
      defaultValue: 'phi_plus',
      options: [
        { label: '|Φ⁺⟩ = (|00⟩+|11⟩)/√2', value: 'phi_plus' },
        { label: '|Φ⁻⟩ = (|00⟩−|11⟩)/√2', value: 'phi_minus' },
        { label: '|Ψ⁺⟩ = (|01⟩+|10⟩)/√2', value: 'psi_plus' },
        { label: '|Ψ⁻⟩ = (|01⟩−|10⟩)/√2', value: 'psi_minus' },
      ],
    },
    buildCircuit: (val) => {
      const ops: QuantumCircuit['operations'][number][] = [];
      let col = 0;
      if (val === 'phi_minus' || val === 'psi_minus') {
        ops.push({ id: 'x0', gate: 'X', qubits: [0], column: col++ });
      }
      if (val === 'psi_plus' || val === 'psi_minus') {
        ops.push({ id: 'x1', gate: 'X', qubits: [1], column: col++ });
      }
      ops.push({ id: 'h0', gate: 'H', qubits: [0], column: col++ });
      ops.push({ id: 'cx', gate: 'CX', qubits: [0, 1], column: col++ });
      ops.push({ id: 'm0', gate: 'MEASURE', qubits: [0], clbit: 0, column: col });
      ops.push({ id: 'm1', gate: 'MEASURE', qubits: [1], clbit: 1, column: col });
      return {
        id: 'lab_bell',
        name: 'Lab 02: Bell State',
        numQubits: 2,
        numClassicalBits: 2,
        seed: 42,
        operations: ops,
      };
    },
  },
  {
    id: 'ghz-state',
    number: 3,
    title: 'GHZ State Preparation',
    category: 'Fundamentals',
    objective: 'Extend entanglement across n qubits (3 to 5 qubits) in a Greenberger–Horne–Zeilinger state.',
    accessibleExplanation:
      'Chaining CNOT gates from a single Hadamard-prepared qubit spreads superposition across an entire register: either every qubit collapses to 0 or every qubit collapses to 1.',
    mathLatex: '|\\mathrm{GHZ}_n\\rangle = \\frac{|0\\rangle^{\\otimes n} + |1\\rangle^{\\otimes n}}{\\sqrt{2}}',
    expectedTheory: 'Only all-zeros (00…0) and all-ones (11…1) occur, each with 50% probability.',
    suggestedModifications: [
      'Increase the qubit count from 3 to 5 and compare circuit depth.',
      'Run the same GHZ circuit in the Noise tab to see how multi-qubit decoherence grows with qubit count.',
    ],
    interpretationGuide: 'Any intermediate bitstrings like 010 or 101 in noisy runs indicate bit-flip or gate errors breaking global coherence.',
    param: {
      key: 'n',
      label: 'Qubit Count',
      defaultValue: '3',
      options: [
        { label: '3 Qubits', value: '3' },
        { label: '4 Qubits', value: '4' },
        { label: '5 Qubits', value: '5' },
      ],
    },
    buildCircuit: (val) => {
      const n = Number(val) || 3;
      const ops: QuantumCircuit['operations'][number][] = [{ id: 'h0', gate: 'H', qubits: [0], column: 0 }];
      for (let i = 0; i < n - 1; i++) {
        ops.push({ id: `cx${i}`, gate: 'CX', qubits: [i, i + 1], column: i + 1 });
      }
      for (let i = 0; i < n; i++) {
        ops.push({ id: `m${i}`, gate: 'MEASURE', qubits: [i], clbit: i, column: n });
      }
      return {
        id: 'lab_ghz',
        name: `Lab 03: ${n}-Qubit GHZ State`,
        numQubits: n,
        numClassicalBits: n,
        seed: 42,
        operations: ops,
      };
    },
  },
  {
    id: 'quantum-interference',
    number: 4,
    title: 'Quantum Interference (Phase-Sensitive Interferometer)',
    category: 'Fundamentals',
    objective: 'Demonstrate how a relative phase φ placed between two Hadamard gates steers constructive and destructive interference.',
    accessibleExplanation:
      'A single qubit passing through H – RZ(φ) – H acts like a Mach–Zehnder interferometer. Changing the phase φ changes which output basis state experiences constructive interference.',
    mathLatex: 'H\\,U_1(\\phi)\\,H|0\\rangle = \\cos(\\phi/2)|0\\rangle - i\\sin(\\phi/2)|1\\rangle',
    expectedTheory: 'At φ = 0, P(0) = 1. At φ = π, P(1) = 1. At φ = π/2, P(0) = P(1) = 0.5.',
    suggestedModifications: [
      'Inspect the Quantum Microscope in Composer on the final H gate to see amplitudes cancel.',
    ],
    interpretationGuide: 'Relative phase—invisible to an immediate Z-basis measurement—controls future measurement probabilities after interference.',
    param: {
      key: 'phi',
      label: 'Phase Shift φ',
      defaultValue: 'pi',
      options: [
        { label: 'φ = 0 (Constructive on |0⟩)', value: '0' },
        { label: 'φ = π/2 (50/50 split)', value: 'pi/2' },
        { label: 'φ = π (Constructive on |1⟩)', value: 'pi' },
      ],
    },
    buildCircuit: (val) => {
      const angle = val === '0' ? 0 : val === 'pi/2' ? Math.PI / 2 : Math.PI;
      return {
        id: 'lab_interference',
        name: 'Lab 04: Quantum Interference',
        numQubits: 1,
        numClassicalBits: 1,
        seed: 42,
        operations: [
          { id: 'h1', gate: 'H', qubits: [0], column: 0 },
          { id: 'u1', gate: 'U1', qubits: [0], params: [angle], column: 1 },
          { id: 'h2', gate: 'H', qubits: [0], column: 2 },
          { id: 'm0', gate: 'MEASURE', qubits: [0], clbit: 0, column: 3 },
        ],
      };
    },
  },
  {
    id: 'quantum-teleportation',
    number: 5,
    title: 'Quantum Teleportation (Classical Feed-Forward)',
    category: 'Communication',
    objective: 'Transfer an unknown single-qubit state |ψ⟩ from q[0] to q[2] using an entangled Bell pair and two classical bits.',
    accessibleExplanation:
      'Alice prepares a message state on q[0], entangles q[1] and q[2], performs a Bell-basis measurement on q[0] and q[1], and sends the two classical bits to Bob. Bob applies conditional X and Z gates to recover the exact original state on q[2].',
    mathLatex: '|\\psi\\rangle_0|\\Phi^+\\rangle_{12} \\xrightarrow{\\text{Bell meas}} \\text{4 outcomes} \\xrightarrow{\\text{feed-forward } Z^{c_0}X^{c_1}} |\\psi\\rangle_2',
    expectedTheory: 'Across all 4 random Bell outcomes (c₀c₁ ∈ {00,01,10,11}), the marginal probability P(c₂=1) matches sin²(θ/2) of the input RY(θ) state.',
    suggestedModifications: [
      'Vary the prepared angle θ and verify P(q[2]=1) matches sin²(θ/2).',
      'Open this circuit in Composer and scrub Quantum Timeline to watch mid-circuit collapse and conditional correction.',
    ],
    interpretationGuide: 'Because Bob needs Alice’s two classical bits before applying X/Z, teleportation strictly respects the speed of light.',
    param: {
      key: 'theta',
      label: 'Prepared State RY(θ)|0⟩',
      defaultValue: '1.0472',
      options: [
        { label: 'θ = π/3 (P(1) = 25%)', value: '1.0472' },
        { label: 'θ = π/2 (P(1) = 50%)', value: '1.5708' },
        { label: 'θ = 2π/3 (P(1) = 75%)', value: '2.0944' },
        { label: 'θ = π (P(1) = 100%)', value: '3.1416' },
      ],
    },
    buildCircuit: (val) => {
      const theta = Number(val) || Math.PI / 3;
      return {
        id: 'lab_teleport',
        name: 'Lab 05: Quantum Teleportation',
        numQubits: 3,
        numClassicalBits: 3,
        seed: 42,
        operations: [
          { id: 'prep', gate: 'RY', qubits: [0], params: [theta], column: 0 },
          { id: 'h1', gate: 'H', qubits: [1], column: 0 },
          { id: 'cx12', gate: 'CX', qubits: [1, 2], column: 1 },
          { id: 'bar1', gate: 'BARRIER', qubits: [0, 1, 2], column: 2 },
          { id: 'cx01', gate: 'CX', qubits: [0, 1], column: 3 },
          { id: 'h0', gate: 'H', qubits: [0], column: 4 },
          { id: 'm0', gate: 'MEASURE', qubits: [0], clbit: 0, column: 5 },
          { id: 'm1', gate: 'MEASURE', qubits: [1], clbit: 1, column: 5 },
          { id: 'cx_fix', gate: 'X', qubits: [2], column: 6, condition: { kind: 'bit', clbit: 1, value: 1 } },
          { id: 'cz_fix', gate: 'Z', qubits: [2], column: 7, condition: { kind: 'bit', clbit: 0, value: 1 } },
          { id: 'm2', gate: 'MEASURE', qubits: [2], clbit: 2, column: 8 },
        ],
      };
    },
  },
  {
    id: 'superdense-coding',
    number: 6,
    title: 'Superdense Coding',
    category: 'Communication',
    objective: 'Transmit two classical bits (00, 01, 10, or 11) by sending only one qubit of a shared Bell pair.',
    accessibleExplanation:
      'Alice and Bob share |Φ⁺⟩. By applying I, X, Z, or XZ solely to her half q[0] and sending q[0] to Bob, Bob decodes the full two-bit message deterministically with CX + H.',
    mathLatex: '(Z^{b_0}X^{b_1} \\otimes I)|\\Phi^+\\rangle \\xrightarrow{\\text{CX}_{01},\\, H_0} |b_0 b_1\\rangle',
    expectedTheory: 'Bob measures the encoded 2-bit message with 100% probability in ideal simulation.',
    suggestedModifications: ['Encode each of the four 2-bit messages and verify exact deterministic decoding.'],
    interpretationGuide: 'Superdense coding does not violate Holevo’s bound because two entangled qubits are involved in the joint decoding.',
    param: {
      key: 'msg',
      label: '2-Bit Message',
      defaultValue: '10',
      options: [
        { label: 'Message 00 (I)', value: '00' },
        { label: 'Message 01 (X)', value: '01' },
        { label: 'Message 10 (Z)', value: '10' },
        { label: 'Message 11 (X then Z)', value: '11' },
      ],
    },
    buildCircuit: (val) => {
      const ops: QuantumCircuit['operations'][number][] = [
        { id: 'h_prep', gate: 'H', qubits: [0], column: 0 },
        { id: 'cx_prep', gate: 'CX', qubits: [0, 1], column: 1 },
      ];
      let col = 2;
      if (val === '01' || val === '11') ops.push({ id: 'enc_x', gate: 'X', qubits: [0], column: col++ });
      if (val === '10' || val === '11') ops.push({ id: 'enc_z', gate: 'Z', qubits: [0], column: col++ });
      ops.push({ id: 'dec_cx', gate: 'CX', qubits: [0, 1], column: col++ });
      ops.push({ id: 'dec_h', gate: 'H', qubits: [0], column: col++ });
      ops.push({ id: 'm0', gate: 'MEASURE', qubits: [0], clbit: 0, column: col });
      ops.push({ id: 'm1', gate: 'MEASURE', qubits: [1], clbit: 1, column: col });
      return {
        id: 'lab_superdense',
        name: `Lab 06: Superdense Coding (${val})`,
        numQubits: 2,
        numClassicalBits: 2,
        seed: 42,
        operations: ops,
      };
    },
  },
  {
    id: 'deutsch-jozsa',
    number: 7,
    title: 'Deutsch–Jozsa Algorithm',
    category: 'Algorithms',
    objective: 'Distinguish a constant Boolean function from a balanced Boolean function in a single oracle evaluation.',
    accessibleExplanation:
      'Classically, checking whether f:{0,1}²→{0,1} is constant or balanced requires up to 3 queries. Using phase kickback into an ancilla prepared in |−⟩, a single quantum query interferes constructively on 00 for constant functions and destructively on 00 for balanced functions.',
    mathLatex: 'P(00) = \\left|\\frac{1}{4}\\sum_{x\\in\\{0,1\\}^2}(-1)^{f(x)}\\right|^2',
    expectedTheory: 'Constant oracles yield c[0]c[1] = 00 with 100% probability; balanced oracles yield P(00) = 0.',
    suggestedModifications: ['Switch between constant-0, constant-1, and balanced oracles to verify P(00).'],
    interpretationGuide: 'A non-zero input register outcome guarantees the oracle is balanced.',
    param: {
      key: 'oracle',
      label: 'Oracle Type',
      defaultValue: 'balanced',
      options: [
        { label: 'Constant (f(x) = 0)', value: 'const0' },
        { label: 'Constant (f(x) = 1)', value: 'const1' },
        { label: 'Balanced (f(x) = x₀ ⊕ x₁)', value: 'balanced' },
      ],
    },
    buildCircuit: (val) => {
      const ops: QuantumCircuit['operations'][number][] = [
        { id: 'anc_x', gate: 'X', qubits: [2], column: 0 },
        { id: 'h0', gate: 'H', qubits: [0], column: 1 },
        { id: 'h1', gate: 'H', qubits: [1], column: 1 },
        { id: 'h2', gate: 'H', qubits: [2], column: 1 },
      ];
      let col = 2;
      if (val === 'const1') {
        ops.push({ id: 'ox', gate: 'X', qubits: [2], column: col++ });
      } else if (val === 'balanced') {
        ops.push({ id: 'ocx0', gate: 'CX', qubits: [0, 2], column: col++ });
        ops.push({ id: 'ocx1', gate: 'CX', qubits: [1, 2], column: col++ });
      }
      ops.push({ id: 'fh0', gate: 'H', qubits: [0], column: col });
      ops.push({ id: 'fh1', gate: 'H', qubits: [1], column: col++ });
      ops.push({ id: 'm0', gate: 'MEASURE', qubits: [0], clbit: 0, column: col });
      ops.push({ id: 'm1', gate: 'MEASURE', qubits: [1], clbit: 1, column: col });
      return {
        id: 'lab_dj',
        name: `Lab 07: Deutsch–Jozsa (${val})`,
        numQubits: 3,
        numClassicalBits: 2,
        seed: 42,
        operations: ops,
      };
    },
  },
  {
    id: 'bernstein-vazirani',
    number: 8,
    title: 'Bernstein–Vazirani Algorithm',
    category: 'Algorithms',
    objective: 'Recover a hidden 3-bit string s from f(x) = s · x (mod 2) in exactly one quantum query.',
    accessibleExplanation:
      'Every CNOT from input qubit q[i] to the |−⟩ ancilla kicks back a Z-phase onto q[i] whenever sᵢ = 1. The final Hadamard layer converts those phases directly into the bitstring |s⟩.',
    mathLatex: 'H^{\\otimes 3}\\left(\\frac{1}{\\sqrt{8}}\\sum_x (-1)^{s\\cdot x}|x\\rangle\\right) = |s\\rangle',
    expectedTheory: 'Measurement returns the chosen secret string s with 100% probability in ideal simulation.',
    suggestedModifications: ['Choose different 3-bit secret strings and confirm the exact bitstring appears in the output histogram.'],
    interpretationGuide: 'Compare 1 quantum query against the 3 classical queries needed to learn each bit of s.',
    param: {
      key: 'secret',
      label: 'Hidden Bitstring s',
      defaultValue: '101',
      options: [
        { label: 's = 101', value: '101' },
        { label: 's = 110', value: '110' },
        { label: 's = 011', value: '011' },
        { label: 's = 111', value: '111' },
      ],
    },
    buildCircuit: (val) => {
      const s = val.padStart(3, '0');
      const ops: QuantumCircuit['operations'][number][] = [
        { id: 'ax', gate: 'X', qubits: [3], column: 0 },
        { id: 'h0', gate: 'H', qubits: [0], column: 1 },
        { id: 'h1', gate: 'H', qubits: [1], column: 1 },
        { id: 'h2', gate: 'H', qubits: [2], column: 1 },
        { id: 'h3', gate: 'H', qubits: [3], column: 1 },
      ];
      let col = 2;
      for (let i = 0; i < 3; i++) {
        if (s[i] === '1') {
          ops.push({ id: `bv_${i}`, gate: 'CX', qubits: [i, 3], column: col++ });
        }
      }
      ops.push({ id: 'fh0', gate: 'H', qubits: [0], column: col });
      ops.push({ id: 'fh1', gate: 'H', qubits: [1], column: col });
      ops.push({ id: 'fh2', gate: 'H', qubits: [2], column: col++ });
      ops.push({ id: 'm0', gate: 'MEASURE', qubits: [0], clbit: 0, column: col });
      ops.push({ id: 'm1', gate: 'MEASURE', qubits: [1], clbit: 1, column: col });
      ops.push({ id: 'm2', gate: 'MEASURE', qubits: [2], clbit: 2, column: col });
      return {
        id: 'lab_bv',
        name: `Lab 08: Bernstein–Vazirani (s=${s})`,
        numQubits: 4,
        numClassicalBits: 3,
        seed: 42,
        operations: ops,
      };
    },
  },
  {
    id: 'grover-search',
    number: 9,
    title: "Grover's Search Algorithm",
    category: 'Algorithms',
    objective: 'Amplify the probability of a marked 2-qubit state from 25% to 100% in a single Grover iteration.',
    accessibleExplanation:
      'Grover’s oracle flips the sign of the target state, and the diffusion operator reflects all amplitudes about their mean. For N = 4 items, one reflection boosts the marked state amplitude from 1/2 to 1.',
    mathLatex: 'G = (2|\\psi\\rangle\\langle\\psi| - I)\\,O_{\\text{target}},\\quad P_{\\text{target}}(k=1, N=4) = 1.0',
    expectedTheory: 'For N = 4 (2 qubits), 1 Grover iteration amplifies the selected target state to 100% probability.',
    suggestedModifications: ['Try marking 00, 01, 10, or 11 and inspect the oracle phase flip in Quantum Microscope.'],
    interpretationGuide: 'Amplitude amplification works via geometric rotation in a 2D subspace, not by testing all states simultaneously.',
    param: {
      key: 'target',
      label: 'Marked Target State',
      defaultValue: '11',
      options: [
        { label: 'Target |00⟩', value: '00' },
        { label: 'Target |01⟩', value: '01' },
        { label: 'Target |10⟩', value: '10' },
        { label: 'Target |11⟩', value: '11' },
      ],
    },
    buildCircuit: (val) => {
      const ops: QuantumCircuit['operations'][number][] = [
        { id: 'h0', gate: 'H', qubits: [0], column: 0 },
        { id: 'h1', gate: 'H', qubits: [1], column: 0 },
      ];
      let col = 1;
      // Oracle: wrap CZ with X on 0-bits of target
      if (val[0] === '0') ops.push({ id: 'ox0a', gate: 'X', qubits: [0], column: col });
      if (val[1] === '0') ops.push({ id: 'ox1a', gate: 'X', qubits: [1], column: col });
      if (val[0] === '0' || val[1] === '0') col++;
      ops.push({ id: 'ocz', gate: 'CZ', qubits: [0, 1], column: col++ });
      if (val[0] === '0') ops.push({ id: 'ox0b', gate: 'X', qubits: [0], column: col });
      if (val[1] === '0') ops.push({ id: 'ox1b', gate: 'X', qubits: [1], column: col });
      if (val[0] === '0' || val[1] === '0') col++;

      // Diffusion
      ops.push({ id: 'dh0a', gate: 'H', qubits: [0], column: col });
      ops.push({ id: 'dh1a', gate: 'H', qubits: [1], column: col++ });
      ops.push({ id: 'dx0a', gate: 'X', qubits: [0], column: col });
      ops.push({ id: 'dx1a', gate: 'X', qubits: [1], column: col++ });
      ops.push({ id: 'dcz', gate: 'CZ', qubits: [0, 1], column: col++ });
      ops.push({ id: 'dx0b', gate: 'X', qubits: [0], column: col });
      ops.push({ id: 'dx1b', gate: 'X', qubits: [1], column: col++ });
      ops.push({ id: 'dh0b', gate: 'H', qubits: [0], column: col });
      ops.push({ id: 'dh1b', gate: 'H', qubits: [1], column: col++ });

      ops.push({ id: 'm0', gate: 'MEASURE', qubits: [0], clbit: 0, column: col });
      ops.push({ id: 'm1', gate: 'MEASURE', qubits: [1], clbit: 1, column: col });
      return {
        id: 'lab_grover',
        name: `Lab 09: Grover Search (${val})`,
        numQubits: 2,
        numClassicalBits: 2,
        seed: 42,
        operations: ops,
      };
    },
  },
  {
    id: 'quantum-fourier-transform',
    number: 10,
    title: '3-Qubit Quantum Fourier Transform (QFT)',
    category: 'Algorithms',
    objective: 'Transform a computational basis state into the Fourier phase basis using Hadamard, Controlled-Phase, and SWAP gates.',
    accessibleExplanation:
      'The QFT maps basis integers into equal-magnitude superpositions whose relative phases encode frequency. Inspecting the State view reveals identical 12.5% magnitudes across all 8 basis states with structured phase rotations.',
    mathLatex: '\\mathrm{QFT}|x\\rangle = \\frac{1}{\\sqrt{8}}\\sum_{k=0}^{7} e^{2\\pi i x k / 8}|k\\rangle',
    expectedTheory: 'All 8 computational basis states have uniform probability 1/8 = 12.5%, while relative phases advance by 2πx/8 per step.',
    suggestedModifications: ['Open the State Explorer after running to inspect the phase wheels of all 8 amplitudes.'],
    interpretationGuide: 'Because QFT encodes information in phases, applying inverse QFT recovers the original basis state.',
    param: {
      key: 'input',
      label: 'Input Basis State |x⟩',
      defaultValue: '001',
      options: [
        { label: '|000⟩ (x = 0)', value: '000' },
        { label: '|001⟩ (x = 1)', value: '001' },
        { label: '|101⟩ (x = 5)', value: '101' },
      ],
    },
    buildCircuit: (val) => {
      const ops: QuantumCircuit['operations'][number][] = [];
      let col = 0;
      if (val[0] === '1') ops.push({ id: 'in0', gate: 'X', qubits: [0], column: col });
      if (val[1] === '1') ops.push({ id: 'in1', gate: 'X', qubits: [1], column: col });
      if (val[2] === '1') ops.push({ id: 'in2', gate: 'X', qubits: [2], column: col });
      if (val.includes('1')) col++;

      ops.push({ id: 'qft_h0', gate: 'H', qubits: [0], column: col++ });
      ops.push({ id: 'qft_cp10', gate: 'CP', qubits: [1, 0], params: [Math.PI / 2], column: col++ });
      ops.push({ id: 'qft_cp20', gate: 'CP', qubits: [2, 0], params: [Math.PI / 4], column: col++ });
      ops.push({ id: 'qft_h1', gate: 'H', qubits: [1], column: col++ });
      ops.push({ id: 'qft_cp21', gate: 'CP', qubits: [2, 1], params: [Math.PI / 2], column: col++ });
      ops.push({ id: 'qft_h2', gate: 'H', qubits: [2], column: col++ });
      ops.push({ id: 'qft_sw', gate: 'SWAP', qubits: [0, 2], column: col++ });
      return {
        id: 'lab_qft',
        name: `Lab 10: 3-Qubit QFT(|${val}⟩)`,
        numQubits: 3,
        numClassicalBits: 3,
        seed: 42,
        operations: ops,
      };
    },
  },
  {
    id: 'bit-flip-error-correction',
    number: 11,
    title: '3-Qubit Bit-Flip Error Correction Code',
    category: 'Error Correction',
    objective: 'Encode one logical qubit into three physical qubits, inject a bit-flip X error, and recover the original logical state.',
    accessibleExplanation:
      'Encoding α|0⟩ + β|1⟩ into α|000⟩ + β|111⟩ allows us to detect and correct any single-qubit X flip using two parity checks (CNOTs) and a Toffoli majority-vote gate—without measuring or destroying the logical superposition.',
    mathLatex: '(\\alpha|0\\rangle + \\beta|1\\rangle)|00\\rangle \\xrightarrow{\\text{encode}} \\alpha|000\\rangle + \\beta|111\\rangle \\xrightarrow{X_i} \\text{decode + CCX} \\to (\\alpha|0\\rangle + \\beta|1\\rangle)',
    expectedTheory: 'Whether an X error strikes q[0], q[1], or q[2] (or none), q[0] returns to the exact prepared state (75% |1⟩ for RY(2π/3)).',
    suggestedModifications: ['Test injecting an error on q[0], q[1], or q[2] and observe q[0] recover every time.'],
    interpretationGuide: 'This repetition code corrects single X errors only; full quantum error correction (e.g., Shor or Steane codes) also corrects Z phase errors.',
    param: {
      key: 'err',
      label: 'Injected Bit-Flip Error',
      defaultValue: '1',
      options: [
        { label: 'No error', value: 'none' },
        { label: 'X error on q[0]', value: '0' },
        { label: 'X error on q[1]', value: '1' },
        { label: 'X error on q[2]', value: '2' },
      ],
    },
    buildCircuit: (val) => {
      const ops: QuantumCircuit['operations'][number][] = [
        { id: 'prep', gate: 'RY', qubits: [0], params: [(2 * Math.PI) / 3], column: 0 },
        { id: 'enc1', gate: 'CX', qubits: [0, 1], column: 1 },
        { id: 'enc2', gate: 'CX', qubits: [0, 2], column: 2 },
      ];
      let col = 3;
      if (val === '0' || val === '1' || val === '2') {
        ops.push({ id: 'err_x', gate: 'X', qubits: [Number(val)], column: col++ });
      }
      ops.push({ id: 'dec1', gate: 'CX', qubits: [0, 1], column: col++ });
      ops.push({ id: 'dec2', gate: 'CX', qubits: [0, 2], column: col++ });
      ops.push({ id: 'fix', gate: 'CCX', qubits: [1, 2, 0], column: col++ });
      ops.push({ id: 'm0', gate: 'MEASURE', qubits: [0], clbit: 0, column: col });
      return {
        id: 'lab_qec',
        name: 'Lab 11: 3-Qubit Bit-Flip Code',
        numQubits: 3,
        numClassicalBits: 1,
        seed: 42,
        operations: ops,
      };
    },
  },
  {
    id: 'quantum-rng',
    number: 12,
    title: 'Quantum Random-Number Generation (QRNG)',
    category: 'Fundamentals',
    objective: 'Sample uniformly distributed 4-bit integers (0–15) from independent Hadamard superpositions.',
    accessibleExplanation:
      'Four qubits placed in Hadamard superposition yield 16 equally probable outcomes upon measurement. In Psi, shots are generated via a deterministic seeded PRNG so experiments remain reproducible; on physical quantum hardware, outcomes arise from fundamental quantum indeterminacy.',
    mathLatex: 'H^{\\otimes 4}|0000\\rangle = \\frac{1}{4}\\sum_{x=0}^{15}|x\\rangle,\\quad P(x) = \\frac{1}{16} = 6.25\\%',
    expectedTheory: 'All 16 4-bit outcomes have theoretical probability 6.25%.',
    suggestedModifications: ['Change the simulator seed in Settings to observe different pseudo-random shot realizations around the uniform 6.25% line.'],
    interpretationGuide: 'Deviation of individual bars from 6.25% reflects finite-sample variance proportional to 1/√(shots).',
    buildCircuit: () => ({
      id: 'lab_qrng',
      name: 'Lab 12: 4-Qubit QRNG',
      numQubits: 4,
      numClassicalBits: 4,
      seed: 2026,
      operations: [
        { id: 'h0', gate: 'H', qubits: [0], column: 0 },
        { id: 'h1', gate: 'H', qubits: [1], column: 0 },
        { id: 'h2', gate: 'H', qubits: [2], column: 0 },
        { id: 'h3', gate: 'H', qubits: [3], column: 0 },
        { id: 'm0', gate: 'MEASURE', qubits: [0], clbit: 0, column: 1 },
        { id: 'm1', gate: 'MEASURE', qubits: [1], clbit: 1, column: 1 },
        { id: 'm2', gate: 'MEASURE', qubits: [2], clbit: 2, column: 1 },
        { id: 'm3', gate: 'MEASURE', qubits: [3], clbit: 3, column: 1 },
      ],
    }),
  },
];
