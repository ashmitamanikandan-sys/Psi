import {
  C_I,
  C_ONE,
  C_ZERO,
  Complex,
  ComplexMatrix,
  SQRT1_2,
  c,
  cExpI,
  makeMatrix,
} from './complex';

export type GateId =
  | 'I'
  | 'X'
  | 'Y'
  | 'Z'
  | 'H'
  | 'S'
  | 'SDG'
  | 'T'
  | 'TDG'
  | 'RX'
  | 'RY'
  | 'RZ'
  | 'U1'
  | 'U2'
  | 'U3'
  | 'CX'
  | 'CY'
  | 'CZ'
  | 'CH'
  | 'SWAP'
  | 'CP'
  | 'CCX'
  | 'CSWAP'
  | 'MEASURE'
  | 'RESET'
  | 'BARRIER';

export type GateCategory = 'pauli' | 'clifford' | 'rotation' | 'multi' | 'operation';

export interface GateDefinition {
  readonly id: GateId;
  readonly name: string;
  readonly symbol: string;
  readonly qasmName: string | null;
  readonly category: GateCategory;
  readonly numQubits: number;
  readonly numControls: number;
  readonly numTargets: number;
  readonly paramNames: readonly string[];
  readonly defaultParams: readonly number[];
  readonly isUnitary: boolean;
  readonly latex: string;
  readonly shortDesc: string;
  readonly explanation: string;
}

export const GATE_DEFINITIONS: Record<GateId, GateDefinition> = {
  I: {
    id: 'I',
    name: 'Identity',
    symbol: 'I',
    qasmName: 'id',
    category: 'pauli',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'I = \\begin{pmatrix} 1 & 0 \\\\ 0 & 1 \\end{pmatrix}',
    shortDesc: 'Leaves the qubit state unchanged.',
    explanation: 'The identity operation preserves amplitudes and phases, useful for timing alignment or circuit structure.',
  },
  X: {
    id: 'X',
    name: 'Pauli-X',
    symbol: 'X',
    qasmName: 'x',
    category: 'pauli',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'X = \\begin{pmatrix} 0 & 1 \\\\ 1 & 0 \\end{pmatrix}',
    shortDesc: 'Quantum bit-flip (π rotation around X-axis).',
    explanation: 'Swaps the amplitudes of |0⟩ and |1⟩. On the Bloch sphere, this rotates the state vector by π radians about the X-axis.',
  },
  Y: {
    id: 'Y',
    name: 'Pauli-Y',
    symbol: 'Y',
    qasmName: 'y',
    category: 'pauli',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'Y = \\begin{pmatrix} 0 & -i \\\\ i & 0 \\end{pmatrix}',
    shortDesc: 'Combined bit and phase flip (π rotation around Y-axis).',
    explanation: 'Maps |0⟩ to i|1⟩ and |1⟩ to -i|0⟩, corresponding to a π-radian rotation about the Y-axis of the Bloch sphere.',
  },
  Z: {
    id: 'Z',
    name: 'Pauli-Z',
    symbol: 'Z',
    qasmName: 'z',
    category: 'pauli',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'Z = \\begin{pmatrix} 1 & 0 \\\\ 0 & -1 \\end{pmatrix}',
    shortDesc: 'Phase flip (π rotation around Z-axis).',
    explanation: 'Leaves |0⟩ unchanged and multiplies the |1⟩ amplitude by -1, shifting relative phase by π without changing Z-basis probabilities directly.',
  },
  H: {
    id: 'H',
    name: 'Hadamard',
    symbol: 'H',
    qasmName: 'h',
    category: 'clifford',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'H = \\frac{1}{\\sqrt{2}}\\begin{pmatrix} 1 & 1 \\\\ 1 & -1 \\end{pmatrix}',
    shortDesc: 'Creates equal superposition from computational basis states.',
    explanation: 'Maps |0⟩ → (|0⟩ + |1⟩)/√2 and |1⟩ → (|0⟩ - |1⟩)/√2. Applying H twice returns the original state because H² = I.',
  },
  S: {
    id: 'S',
    name: 'Phase (S)',
    symbol: 'S',
    qasmName: 's',
    category: 'clifford',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'S = \\begin{pmatrix} 1 & 0 \\\\ 0 & i \\end{pmatrix}',
    shortDesc: 'Quarter-turn phase gate (π/2 around Z-axis).',
    explanation: 'Applies a relative phase of i = e^{iπ/2} to |1⟩. Two S gates equal one Z gate (S² = Z).',
  },
  SDG: {
    id: 'SDG',
    name: 'S Dagger',
    symbol: 'S†',
    qasmName: 'sdg',
    category: 'clifford',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'S^\\dagger = \\begin{pmatrix} 1 & 0 \\\\ 0 & -i \\end{pmatrix}',
    shortDesc: 'Inverse of S (-π/2 rotation around Z-axis).',
    explanation: 'Applies a relative phase of -i = e^{-iπ/2} to |1⟩, undoing the S gate.',
  },
  T: {
    id: 'T',
    name: 'T Gate (π/8)',
    symbol: 'T',
    qasmName: 't',
    category: 'rotation',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'T = \\begin{pmatrix} 1 & 0 \\\\ 0 & e^{i\\pi/4} \\end{pmatrix}',
    shortDesc: 'Eighth-turn phase gate (π/4 around Z-axis).',
    explanation: 'Applies a relative phase of e^{iπ/4} to |1⟩. Non-Clifford gate enabling universal quantum computation with Clifford gates.',
  },
  TDG: {
    id: 'TDG',
    name: 'T Dagger',
    symbol: 'T†',
    qasmName: 'tdg',
    category: 'rotation',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'T^\\dagger = \\begin{pmatrix} 1 & 0 \\\\ 0 & e^{-i\\pi/4} \\end{pmatrix}',
    shortDesc: 'Inverse of T (-π/4 rotation around Z-axis).',
    explanation: 'Applies a relative phase of e^{-iπ/4} to |1⟩, undoing the T gate.',
  },
  RX: {
    id: 'RX',
    name: 'Rotation X',
    symbol: 'RX',
    qasmName: 'rx',
    category: 'rotation',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: ['θ'],
    defaultParams: [Math.PI / 2],
    isUnitary: true,
    latex: 'R_X(\\theta) = \\begin{pmatrix} \\cos(\\theta/2) & -i\\sin(\\theta/2) \\\\ -i\\sin(\\theta/2) & \\cos(\\theta/2) \\end{pmatrix}',
    shortDesc: 'Parameterized rotation about the Bloch X-axis by θ radians.',
    explanation: 'Continuously rotates the qubit state around the X-axis of the Bloch sphere.',
  },
  RY: {
    id: 'RY',
    name: 'Rotation Y',
    symbol: 'RY',
    qasmName: 'ry',
    category: 'rotation',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: ['θ'],
    defaultParams: [Math.PI / 2],
    isUnitary: true,
    latex: 'R_Y(\\theta) = \\begin{pmatrix} \\cos(\\theta/2) & -\\sin(\\theta/2) \\\\ \\sin(\\theta/2) & \\cos(\\theta/2) \\end{pmatrix}',
    shortDesc: 'Parameterized rotation about the Bloch Y-axis by θ radians.',
    explanation: 'Rotates the state in the X-Z plane with real amplitudes when starting from |0⟩ or |1⟩.',
  },
  RZ: {
    id: 'RZ',
    name: 'Rotation Z',
    symbol: 'RZ',
    qasmName: 'rz',
    category: 'rotation',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: ['θ'],
    defaultParams: [Math.PI / 2],
    isUnitary: true,
    latex: 'R_Z(\\theta) = \\begin{pmatrix} e^{-i\\theta/2} & 0 \\\\ 0 & e^{i\\theta/2} \\end{pmatrix}',
    shortDesc: 'Parameterized rotation about the Bloch Z-axis by θ radians.',
    explanation: 'Shifts relative phase between |0⟩ and |1⟩ by θ radians around the vertical axis.',
  },
  U1: {
    id: 'U1',
    name: 'U1 Phase',
    symbol: 'U1',
    qasmName: 'u1',
    category: 'rotation',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: ['λ'],
    defaultParams: [Math.PI / 2],
    isUnitary: true,
    latex: 'U_1(\\lambda) = \\begin{pmatrix} 1 & 0 \\\\ 0 & e^{i\\lambda} \\end{pmatrix}',
    shortDesc: 'OpenQASM single-parameter phase gate.',
    explanation: 'Applies phase e^{iλ} to the |1⟩ component while keeping |0⟩ fixed.',
  },
  U2: {
    id: 'U2',
    name: 'U2 Gate',
    symbol: 'U2',
    qasmName: 'u2',
    category: 'rotation',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: ['φ', 'λ'],
    defaultParams: [0, Math.PI],
    isUnitary: true,
    latex: 'U_2(\\phi,\\lambda) = \\frac{1}{\\sqrt{2}}\\begin{pmatrix} 1 & -e^{i\\lambda} \\\\ e^{i\\phi} & e^{i(\\phi+\\lambda)} \\end{pmatrix}',
    shortDesc: 'OpenQASM two-parameter equator superposition gate.',
    explanation: 'Equivalent to U3(π/2, φ, λ); maps |0⟩ onto the equator of the Bloch sphere.',
  },
  U3: {
    id: 'U3',
    name: 'U3 Universal',
    symbol: 'U3',
    qasmName: 'u3',
    category: 'rotation',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: ['θ', 'φ', 'λ'],
    defaultParams: [Math.PI / 2, 0, Math.PI],
    isUnitary: true,
    latex: 'U_3(\\theta,\\phi,\\lambda) = \\begin{pmatrix} \\cos(\\theta/2) & -e^{i\\lambda}\\sin(\\theta/2) \\\\ e^{i\\phi}\\sin(\\theta/2) & e^{i(\\phi+\\lambda)}\\cos(\\theta/2) \\end{pmatrix}',
    shortDesc: 'OpenQASM universal single-qubit unitary gate.',
    explanation: 'Can represent any single-qubit SU(2) rotation up to global phase.',
  },
  CX: {
    id: 'CX',
    name: 'CNOT (CX)',
    symbol: 'CX',
    qasmName: 'cx',
    category: 'multi',
    numQubits: 2,
    numControls: 1,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'CX = \\begin{pmatrix} 1&0&0&0 \\\\ 0&1&0&0 \\\\ 0&0&0&1 \\\\ 0&0&1&0 \\end{pmatrix}',
    shortDesc: 'Flips target qubit when control qubit is |1⟩.',
    explanation: 'Controlled-NOT entangles qubits when combined with superposition, forming the backbone of Bell states.',
  },
  CY: {
    id: 'CY',
    name: 'Controlled-Y',
    symbol: 'CY',
    qasmName: 'cy',
    category: 'multi',
    numQubits: 2,
    numControls: 1,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'CY = |0\\rangle\\langle 0|\\otimes I + |1\\rangle\\langle 1|\\otimes Y',
    shortDesc: 'Applies Pauli-Y to target when control is |1⟩.',
    explanation: 'Conditionally applies a Y gate to the target qubit.',
  },
  CZ: {
    id: 'CZ',
    name: 'Controlled-Z',
    symbol: 'CZ',
    qasmName: 'cz',
    category: 'multi',
    numQubits: 2,
    numControls: 1,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'CZ = \\text{diag}(1, 1, 1, -1)',
    shortDesc: 'Applies a -1 phase only to the |11⟩ component.',
    explanation: 'Symmetric two-qubit entangling gate that flips the sign of |11⟩.',
  },
  CH: {
    id: 'CH',
    name: 'Controlled-H',
    symbol: 'CH',
    qasmName: 'ch',
    category: 'multi',
    numQubits: 2,
    numControls: 1,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'CH = |0\\rangle\\langle 0|\\otimes I + |1\\rangle\\langle 1|\\otimes H',
    shortDesc: 'Applies Hadamard to target when control is |1⟩.',
    explanation: 'Conditionally creates superposition on the target qubit.',
  },
  SWAP: {
    id: 'SWAP',
    name: 'SWAP',
    symbol: 'SWAP',
    qasmName: 'swap',
    category: 'multi',
    numQubits: 2,
    numControls: 0,
    numTargets: 2,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'SWAP = \\begin{pmatrix} 1&0&0&0 \\\\ 0&0&1&0 \\\\ 0&1&0&0 \\\\ 0&0&0&1 \\end{pmatrix}',
    shortDesc: 'Exchanges the quantum states of two qubits.',
    explanation: 'Swaps |01⟩ and |10⟩ amplitudes, moving quantum information between wires.',
  },
  CP: {
    id: 'CP',
    name: 'Controlled-Phase',
    symbol: 'CP',
    qasmName: 'cp',
    category: 'multi',
    numQubits: 2,
    numControls: 1,
    numTargets: 1,
    paramNames: ['θ'],
    defaultParams: [Math.PI / 2],
    isUnitary: true,
    latex: 'CP(\\theta) = \\text{diag}(1, 1, 1, e^{i\\theta})',
    shortDesc: 'Applies phase e^{iθ} to |11⟩.',
    explanation: 'Symmetric controlled phase rotation central to the Quantum Fourier Transform.',
  },
  CCX: {
    id: 'CCX',
    name: 'Toffoli (CCX)',
    symbol: 'CCX',
    qasmName: 'ccx',
    category: 'multi',
    numQubits: 3,
    numControls: 2,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'CCX|a,b,c\\rangle = |a, b, c \\oplus (a \\land b)\\rangle',
    shortDesc: 'Flips target when both control qubits are |1⟩.',
    explanation: 'Universal reversible classical gate (AND/XOR) used in arithmetic and Grover oracles.',
  },
  CSWAP: {
    id: 'CSWAP',
    name: 'Fredkin (CSWAP)',
    symbol: 'CSWAP',
    qasmName: 'cswap',
    category: 'multi',
    numQubits: 3,
    numControls: 1,
    numTargets: 2,
    paramNames: [],
    defaultParams: [],
    isUnitary: true,
    latex: 'CSWAP = |0\\rangle\\langle 0|\\otimes I_4 + |1\\rangle\\langle 1|\\otimes SWAP',
    shortDesc: 'Swaps two target qubits when control is |1⟩.',
    explanation: 'Controlled-SWAP gate, famously used in the SWAP test for state overlap estimation.',
  },
  MEASURE: {
    id: 'MEASURE',
    name: 'Measure (Z-basis)',
    symbol: 'M',
    qasmName: 'measure',
    category: 'operation',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: false,
    latex: 'P(m) = \\langle\\psi|\\Pi_m|\\psi\\rangle,\\quad |\\psi\\rangle \\mapsto \\frac{\\Pi_m|\\psi\\rangle}{\\sqrt{P(m)}}',
    shortDesc: 'Projects qubit onto |0⟩ or |1⟩ and records classical bit.',
    explanation: 'Irreversibly collapses the qubit superposition into 0 or 1 according to Born probabilities.',
  },
  RESET: {
    id: 'RESET',
    name: 'Reset',
    symbol: '|0⟩',
    qasmName: 'reset',
    category: 'operation',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: false,
    latex: '\\rho \\mapsto |0\\rangle\\langle 0| \\otimes \\text{Tr}_q(\\rho)',
    shortDesc: 'Resets qubit deterministically to |0⟩.',
    explanation: 'Non-unitary operation that collapses and sets the selected qubit back to |0⟩.',
  },
  BARRIER: {
    id: 'BARRIER',
    name: 'Barrier',
    symbol: '║',
    qasmName: 'barrier',
    category: 'operation',
    numQubits: 1,
    numControls: 0,
    numTargets: 1,
    paramNames: [],
    defaultParams: [],
    isUnitary: false,
    latex: '\\text{Barrier (no-op)}',
    shortDesc: 'Visual and compilation boundary without altering quantum state.',
    explanation: 'Separates algorithmic stages cleanly without performing any physical transformation.',
  },
};

export const GATE_IDS = Object.keys(GATE_DEFINITIONS) as GateId[];

/**
 * Returns the 2x2 unitary matrix [u00, u01, u10, u11] for single-qubit gates
 * and the target unitary for controlled 2x2 operations (CX -> X, CP -> U1, etc.).
 */
export function getTargetMatrix2x2(
  gateId: GateId,
  params: readonly number[] = []
): [Complex, Complex, Complex, Complex] {
  switch (gateId) {
    case 'I':
      return [C_ONE, C_ZERO, C_ZERO, C_ONE];
    case 'X':
    case 'CX':
    case 'CCX':
      return [C_ZERO, C_ONE, C_ONE, C_ZERO];
    case 'Y':
    case 'CY':
      return [C_ZERO, { re: 0, im: -1 }, C_I, C_ZERO];
    case 'Z':
    case 'CZ':
      return [C_ONE, C_ZERO, C_ZERO, { re: -1, im: 0 }];
    case 'H':
    case 'CH':
      return [
        c(SQRT1_2, 0),
        c(SQRT1_2, 0),
        c(SQRT1_2, 0),
        c(-SQRT1_2, 0),
      ];
    case 'S':
      return [C_ONE, C_ZERO, C_ZERO, C_I];
    case 'SDG':
      return [C_ONE, C_ZERO, C_ZERO, { re: 0, im: -1 }];
    case 'T':
      return [C_ONE, C_ZERO, C_ZERO, cExpI(Math.PI / 4)];
    case 'TDG':
      return [C_ONE, C_ZERO, C_ZERO, cExpI(-Math.PI / 4)];
    case 'RX': {
      const theta = params[0] ?? Math.PI / 2;
      const half = theta / 2;
      const cos = Math.cos(half);
      const sin = Math.sin(half);
      return [c(cos, 0), c(0, -sin), c(0, -sin), c(cos, 0)];
    }
    case 'RY': {
      const theta = params[0] ?? Math.PI / 2;
      const half = theta / 2;
      const cos = Math.cos(half);
      const sin = Math.sin(half);
      return [c(cos, 0), c(-sin, 0), c(sin, 0), c(cos, 0)];
    }
    case 'RZ': {
      const theta = params[0] ?? Math.PI / 2;
      const half = theta / 2;
      return [cExpI(-half), C_ZERO, C_ZERO, cExpI(half)];
    }
    case 'U1':
    case 'CP': {
      const lambda = params[0] ?? Math.PI / 2;
      return [C_ONE, C_ZERO, C_ZERO, cExpI(lambda)];
    }
    case 'U2': {
      const phi = params[0] ?? 0;
      const lambda = params[1] ?? Math.PI;
      const eLambda = cExpI(lambda);
      return [
        c(SQRT1_2, 0),
        c(-SQRT1_2 * eLambda.re, -SQRT1_2 * eLambda.im),
        c(SQRT1_2 * Math.cos(phi), SQRT1_2 * Math.sin(phi)),
        c(SQRT1_2 * Math.cos(phi + lambda), SQRT1_2 * Math.sin(phi + lambda)),
      ];
    }
    case 'U3': {
      const theta = params[0] ?? Math.PI / 2;
      const phi = params[1] ?? 0;
      const lambda = params[2] ?? Math.PI;
      const half = theta / 2;
      const cos = Math.cos(half);
      const sin = Math.sin(half);
      const eLambda = cExpI(lambda);
      const ePhi = cExpI(phi);
      const eSum = cExpI(phi + lambda);
      return [
        c(cos, 0),
        c(-sin * eLambda.re, -sin * eLambda.im),
        c(sin * ePhi.re, sin * ePhi.im),
        c(cos * eSum.re, cos * eSum.im),
      ];
    }
    default:
      throw new Error(`Gate "${gateId}" does not have a 2x2 target matrix.`);
  }
}

/**
 * Returns the full 2^k x 2^k unitary matrix for a unitary gate in its own qubit order.
 */
export function getGateMatrix(gateId: GateId, params: readonly number[] = []): ComplexMatrix {
  const def = GATE_DEFINITIONS[gateId];
  if (!def || !def.isUnitary) {
    throw new Error(`Gate "${gateId}" is not a unitary gate.`);
  }
  if (def.numQubits === 1) {
    const [u00, u01, u10, u11] = getTargetMatrix2x2(gateId, params);
    return makeMatrix(2, 2, [
      [u00, u01],
      [u10, u11],
    ]);
  }
  if (gateId === 'SWAP') {
    return makeMatrix(4, 4, [
      [C_ONE, C_ZERO, C_ZERO, C_ZERO],
      [C_ZERO, C_ZERO, C_ONE, C_ZERO],
      [C_ZERO, C_ONE, C_ZERO, C_ZERO],
      [C_ZERO, C_ZERO, C_ZERO, C_ONE],
    ]);
  }
  if (def.numQubits === 2 && def.numControls === 1) {
    const [u00, u01, u10, u11] = getTargetMatrix2x2(gateId, params);
    return makeMatrix(4, 4, [
      [C_ONE, C_ZERO, C_ZERO, C_ZERO],
      [C_ZERO, C_ONE, C_ZERO, C_ZERO],
      [C_ZERO, C_ZERO, u00, u01],
      [C_ZERO, C_ZERO, u10, u11],
    ]);
  }
  if (gateId === 'CCX') {
    const rows: Complex[][] = Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 8 }, (__, col) => (r === col ? C_ONE : C_ZERO))
    );
    rows[6][6] = C_ZERO;
    rows[6][7] = C_ONE;
    rows[7][6] = C_ONE;
    rows[7][7] = C_ZERO;
    return makeMatrix(8, 8, rows);
  }
  if (gateId === 'CSWAP') {
    const rows: Complex[][] = Array.from({ length: 8 }, (_, r) =>
      Array.from({ length: 8 }, (__, col) => (r === col ? C_ONE : C_ZERO))
    );
    rows[5][5] = C_ZERO;
    rows[5][6] = C_ONE;
    rows[6][5] = C_ONE;
    rows[6][6] = C_ZERO;
    return makeMatrix(8, 8, rows);
  }
  throw new Error(`Unsupported unitary matrix construction for "${gateId}".`);
}
