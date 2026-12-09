import { QuantumCircuit } from '../engine/circuit';

export interface AcademyQuestion {
  readonly id: string;
  readonly prompt: string;
  readonly options: readonly string[];
  readonly correctIndex: number;
  readonly explanation: string;
}

export interface AcademyChapter {
  readonly id: string;
  readonly number: number;
  readonly title: string;
  readonly subtitle: string;
  readonly readingMinutes: number;
  readonly definitions: readonly { term: string; meaning: string }[];
  readonly sections: readonly { heading: string; body: string; math?: string }[];
  readonly guidedExercise: string;
  readonly practicalExperimentTitle: string;
  readonly practicalExperimentNote: string;
  readonly exampleCircuit: QuantumCircuit;
  readonly quiz: readonly AcademyQuestion[];
  readonly summary: string;
}

export const ACADEMY_CHAPTERS_PART1: AcademyChapter[] = [
  {
    id: 'ch-01-classical-vs-quantum',
    number: 1,
    title: 'Classical and Quantum Computing',
    subtitle: 'Why quantum hardware uses interference rather than brute-force parallelism.',
    readingMinutes: 6,
    definitions: [
      { term: 'Bit', meaning: 'A classical unit of information taking strictly one value: 0 or 1.' },
      { term: 'Quantum Interference', meaning: 'Cancellation and reinforcement of probability amplitudes along computational paths.' },
      { term: 'Algorithmic Speedup', meaning: 'Fewer computational steps required as problem size n grows—not faster clock speed.' },
    ],
    sections: [
      {
        heading: 'Information is Physical',
        body: 'Every computation runs on physical hardware. Classical computers encode 0 and 1 as distinct voltage levels in transistors. Quantum computers encode information in controlled quantum degrees of freedom—such as atomic energy levels, superconducting oscillations, or photon polarizations—governed by quantum mechanics.',
      },
      {
        heading: 'Clearing Up the Biggest Myth',
        body: 'A common misconception says quantum computers are fast because they simply "try every answer simultaneously." While a register of n qubits can exist in a superposition of 2ⁿ states, measuring that register returns only one single outcome. Useful quantum algorithms must carefully steer probability amplitudes so wrong answers cancel out (destructive interference) and the right answer reinforces (constructive interference).',
        math: 'P(x) = |\\alpha_x|^2, \\quad \\sum_{x} |\\alpha_x|^2 = 1',
      },
      {
        heading: 'Where Quantum Computers Help—and Where They Don’t',
        body: 'Quantum computers are specialized co-processors, not replacements for everyday laptops. They excel at simulating quantum chemistry, factoring large integers (Shor), and structured search/amplitude amplification (Grover), while classical computers remain superior for general software, databases, and high-throughput arithmetic.',
      },
    ],
    guidedExercise:
      'Run the example circuit below. Observe how two sequential Hadamard gates interfere back to |0⟩ with 100% certainty—a preview of reversible interference.',
    practicalExperimentTitle: 'Interfering Back to Certainty (H · H)',
    practicalExperimentNote: 'Execute H followed by H on q[0] and confirm P(0) = 1.0.',
    exampleCircuit: {
      id: 'acad_ch1',
      name: 'Chapter 1: H·H Identity',
      numQubits: 1,
      numClassicalBits: 1,
      operations: [
        { id: 'c1_h1', gate: 'H', qubits: [0], column: 0 },
        { id: 'c1_h2', gate: 'H', qubits: [0], column: 1 },
        { id: 'c1_m', gate: 'MEASURE', qubits: [0], clbit: 0, column: 2 },
      ],
    },
    quiz: [
      {
        id: 'q1_1',
        prompt: 'Why can’t a quantum computer simply read out all 2ⁿ superposed answers at once?',
        options: [
          'Measurement yields a single classical outcome sampled from |αₓ|², collapsing the superposition.',
          'Quantum computers can only store 1 bit of memory total.',
          'Complex amplitudes are always zero before measurement.',
        ],
        correctIndex: 0,
        explanation: 'A measurement returns one basis outcome per shot, so algorithms rely on interference to concentrate amplitude on the solution before measuring.',
      },
    ],
    summary:
      'Quantum computing harnesses superposition, entanglement, and interference—not brute-force parallel readout—to solve specific mathematical and physical problems with fewer steps.',
  },
  {
    id: 'ch-02-essential-mathematics',
    number: 2,
    title: 'Essential Mathematics',
    subtitle: 'Complex numbers, column vectors, inner products, and unitary matrices introduced gently.',
    readingMinutes: 8,
    definitions: [
      { term: 'Complex Amplitude', meaning: 'A number α = a + bi with magnitude |α| = √(a² + b²) and phase arg(α).' },
      { term: 'Ket |v⟩', meaning: 'Dirac notation for a column vector representing a quantum state.' },
      { term: 'Bra ⟨v|', meaning: 'The conjugate transpose (row vector) of |v⟩.' },
      { term: 'Unitary Matrix', meaning: 'A square matrix U satisfying U†U = I, preserving total probability 1.' },
    ],
    sections: [
      {
        heading: 'Complex Numbers as Arrows with Angle',
        body: 'Unlike classical probabilities (non-negative real numbers), quantum amplitudes can be positive, negative, or complex: α = a + bi where i² = −1. Because two numbers with opposite signs or phases can add to zero, complex amplitudes allow cancellation.',
        math: '\\alpha = a + bi = r\\,e^{i\\phi}, \\quad |\\alpha|^2 = a^2 + b^2 = r^2',
      },
      {
        heading: 'Vectors and Matrix Multiplication',
        body: 'A single-qubit state is a 2-element column vector. Gates are 2×2 matrices that multiply this vector to produce a new state vector. Requiring matrices to be unitary guarantees that lengths stay 1 and transformations (before measurement) are reversible.',
        math: '|0\\rangle = \\begin{pmatrix} 1 \\\\ 0 \\end{pmatrix},\\quad |1\\rangle = \\begin{pmatrix} 0 \\\\ 1 \\end{pmatrix},\\quad U^{\\dagger}U = I',
      },
    ],
    guidedExercise:
      'Run the Phase-S + Hadamard circuit below and note that even though amplitudes become complex, total probability still sums to exactly 1.0.',
    practicalExperimentTitle: 'Complex Amplitudes Under S and H',
    practicalExperimentNote: 'Apply H then S to create (|0⟩ + i|1⟩)/√2 and check the resulting probabilities.',
    exampleCircuit: {
      id: 'acad_ch2',
      name: 'Chapter 2: Complex State |+i⟩',
      numQubits: 1,
      numClassicalBits: 1,
      operations: [
        { id: 'c2_h', gate: 'H', qubits: [0], column: 0 },
        { id: 'c2_s', gate: 'S', qubits: [0], column: 1 },
      ],
    },
    quiz: [
      {
        id: 'q2_1',
        prompt: 'What property must every valid quantum logic gate matrix U satisfy?',
        options: [
          'U†U = I (Unitarity, preserving state norm 1)',
          'All entries must be integers',
          'Det(U) = 0',
        ],
        correctIndex: 0,
        explanation: 'Unitarity guarantees probabilities sum to 1 before and after any gate.',
      },
    ],
    summary:
      'Quantum mechanics uses complex column vectors for states and norm-preserving unitary matrices for evolution.',
  },
  {
    id: 'ch-03-qubits-and-states',
    number: 3,
    title: 'Qubits and Quantum States',
    subtitle: 'From computational basis vectors |0⟩ and |1⟩ to multi-qubit tensor products.',
    readingMinutes: 7,
    definitions: [
      { term: 'Qubit', meaning: 'A two-level quantum system spanned by orthonormal basis states |0⟩ and |1⟩.' },
      { term: 'Normalisation', meaning: 'The condition |α|² + |β|² = 1 ensuring measurement probabilities sum to 100%.' },
      { term: 'Tensor Product (⊗)', meaning: 'Operation combining individual qubit spaces into a 2ⁿ-dimensional multi-qubit state space.' },
    ],
    sections: [
      {
        heading: 'A Single Qubit',
        body: 'Any pure single-qubit state is a normalized linear combination |ψ⟩ = α|0⟩ + β|1⟩. When measured in the computational (Z) basis, |0⟩ appears with probability |α|² and |1⟩ appears with probability |β|².',
        math: '|\\psi\\rangle = \\alpha|0\\rangle + \\beta|1\\rangle,\\quad |\\alpha|^2 + |\\beta|^2 = 1',
      },
      {
        heading: 'Multi-Qubit Registers & Ordering',
        body: 'Two qubits live in a 4-dimensional space spanned by |00⟩, |01⟩, |10⟩, and |11⟩. In Psi, wire q[0] is the leftmost bit and q[1] is the rightmost bit, so flipping q[0] from |0⟩ to |1⟩ transforms |00⟩ into |10⟩.',
        math: '|1\\rangle \\otimes |0\\rangle = |10\\rangle = \\begin{pmatrix} 0 \\\\ 0 \\\\ 1 \\\\ 0 \\end{pmatrix}',
      },
    ],
    guidedExercise:
      'Execute X on q[0] in a 2-qubit register to observe |10⟩ rather than |01⟩.',
    practicalExperimentTitle: 'Qubit Wire Ordering |q₀q₁⟩',
    practicalExperimentNote: 'Apply X to q[0] only and verify outcome 10.',
    exampleCircuit: {
      id: 'acad_ch3',
      name: 'Chapter 3: Basis |10⟩',
      numQubits: 2,
      numClassicalBits: 2,
      operations: [
        { id: 'c3_x', gate: 'X', qubits: [0], column: 0 },
        { id: 'c3_m0', gate: 'MEASURE', qubits: [0], clbit: 0, column: 1 },
        { id: 'c3_m1', gate: 'MEASURE', qubits: [1], clbit: 1, column: 1 },
      ],
    },
    quiz: [
      {
        id: 'q3_1',
        prompt: 'How many complex amplitudes describe a pure state of 4 qubits?',
        options: ['4', '8', '16 (2⁴)'],
        correctIndex: 2,
        explanation: 'An n-qubit register spans a 2ⁿ-dimensional Hilbert space, so 4 qubits require 2⁴ = 16 amplitudes.',
      },
    ],
    summary:
      'Qubits combine via tensor products, doubling state-vector dimension with every additional qubit.',
  },
  {
    id: 'ch-04-superposition',
    number: 4,
    title: 'Superposition',
    subtitle: 'Understanding linear combinations, relative phase, and global phase.',
    readingMinutes: 7,
    definitions: [
      { term: 'Superposition', meaning: 'A coherent linear combination α|0⟩ + β|1⟩ with well-defined relative phase.' },
      { term: 'Global Phase', meaning: 'An overall factor e^{iγ}|ψ⟩ that has zero observable effect on measurements.' },
      { term: 'Relative Phase', meaning: 'The phase difference between |0⟩ and |1⟩, which physically alters interference.' },
    ],
    sections: [
      {
        heading: 'Not Classical Ignorance',
        body: 'A classical coin sitting under a cup is either heads or tails even before you look—you simply lack information. A qubit in |+⟩ = (|0⟩ + |1⟩)/√2 is fundamentally different from a 50/50 classical coin: it has a definite relative phase (+1) that allows a second Hadamard gate to deterministically return |0⟩.',
        math: '|+\\rangle = \\frac{|0\\rangle + |1\\rangle}{\\sqrt{2}},\\quad |-\\rangle = \\frac{|0\\rangle - |1\\rangle}{\\sqrt{2}}',
      },
      {
        heading: 'Biasing Superpositions with RY(θ)',
        body: 'Rotation gates like RY(θ) create continuous superpositions with P(0) = cos²(θ/2) and P(1) = sin²(θ/2).',
        math: 'R_Y(\\theta)|0\\rangle = \\cos(\\theta/2)|0\\rangle + \\sin(\\theta/2)|1\\rangle',
      },
    ],
    guidedExercise:
      'Run RY(π/3) on q[0] and confirm roughly 75% |0⟩ and 25% |1⟩ outcomes.',
    practicalExperimentTitle: 'Biased Superposition RY(π/3)',
    practicalExperimentNote: 'Since cos²(π/6) = 3/4, expect 75% |0⟩ and 25% |1⟩.',
    exampleCircuit: {
      id: 'acad_ch4',
      name: 'Chapter 4: Biased Superposition',
      numQubits: 1,
      numClassicalBits: 1,
      operations: [
        { id: 'c4_ry', gate: 'RY', qubits: [0], params: [Math.PI / 3], column: 0 },
        { id: 'c4_m', gate: 'MEASURE', qubits: [0], clbit: 0, column: 1 },
      ],
    },
    quiz: [
      {
        id: 'q4_1',
        prompt: 'How do |+⟩ and |−⟩ differ?',
        options: [
          'They have different Z-basis probabilities (50/50 vs 100/0).',
          'They have the same Z-basis probabilities (50/50) but opposite relative phase (+1 vs −1).',
          '|+⟩ is entangled and |−⟩ is classical.',
        ],
        correctIndex: 1,
        explanation: 'Both give 50/50 outcomes in Z measurement, yet H|+⟩ = |0⟩ while H|−⟩ = |1⟩.',
      },
    ],
    summary:
      'Superposition combines basis states with relative phases that remain physically meaningful until measurement.',
  },
  {
    id: 'ch-05-bloch-sphere',
    number: 5,
    title: 'The Bloch Sphere',
    subtitle: 'Visualizing pure and mixed single-qubit states in three dimensions.',
    readingMinutes: 7,
    definitions: [
      { term: 'Bloch Vector', meaning: '3D expectation vector (⟨X⟩, ⟨Y⟩, ⟨Z⟩) representing a single-qubit state.' },
      { term: 'Surface vs Interior', meaning: 'Pure states lie on radius |r|=1; mixed or entangled reduced states lie inside (|r|<1).' },
    ],
    sections: [
      {
        heading: 'Geometry of a Qubit',
        body: 'Every pure single-qubit state corresponds to a unique point on the unit sphere parameterized by polar angle θ and azimuthal phase φ. North pole (+Z) is |0⟩, south pole (−Z) is |1⟩, +X is |+⟩, −X is |−⟩, and ±Y are |±i⟩.',
        math: 'x = \\sin\\theta\\cos\\phi,\\quad y = \\sin\\theta\\sin\\phi,\\quad z = \\cos\\theta',
      },
      {
        heading: 'Why Orthogonal States Sit Opposite Each Other',
        body: 'In 2D Hilbert space, |0⟩ and |1⟩ are 90° apart (orthogonal). On the Bloch sphere, angles double (θ/2 → θ), placing |0⟩ and |1⟩ 180° apart at opposite poles!',
      },
    ],
    guidedExercise:
      'Run the circuit below, then open the State tab to inspect the Bloch vector coordinates ⟨X⟩, ⟨Y⟩, ⟨Z⟩.',
    practicalExperimentTitle: 'Equatorial Point |+i⟩',
    practicalExperimentNote: 'H followed by S lands on the +Y axis of the Bloch sphere.',
    exampleCircuit: {
      id: 'acad_ch5',
      name: 'Chapter 5: Bloch +Y State',
      numQubits: 1,
      numClassicalBits: 1,
      operations: [
        { id: 'c5_h', gate: 'H', qubits: [0], column: 0 },
        { id: 'c5_s', gate: 'S', qubits: [0], column: 1 },
      ],
    },
    quiz: [
      {
        id: 'q5_1',
        prompt: 'Where does a maximally entangled Bell-pair qubit sit on its single-qubit Bloch sphere?',
        options: [
          'On the north pole',
          'At the center (0, 0, 0) with radius 0',
          'On the equator at +X',
        ],
        correctIndex: 1,
        explanation: 'Tracing out its entangled partner leaves a maximally mixed reduced state ρ = I/2 at the center of the Bloch sphere.',
      },
    ],
    summary:
      'The Bloch sphere turns single-qubit unitary gates into intuitive 3D rotations and reveals entanglement via vector shrinking.',
  },
  {
    id: 'ch-06-quantum-gates',
    number: 6,
    title: 'Quantum Gates',
    subtitle: 'Pauli, Clifford, continuous rotations, and controlled multi-qubit operations.',
    readingMinutes: 8,
    definitions: [
      { term: 'Pauli Gates (X, Y, Z)', meaning: 'π-radian rotations about the X, Y, and Z Bloch axes.' },
      { term: 'CNOT (CX)', meaning: 'Two-qubit gate flipping target when control is |1⟩.' },
      { term: 'Universal Gate Set', meaning: 'A small set of gates (e.g. H, T, CX) able to approximate any unitary operation.' },
    ],
    sections: [
      {
        heading: 'Single-Qubit Rotations',
        body: 'All single-qubit gates rotate the Bloch vector without changing its length. X flips |0⟩↔|1⟩, Z flips the phase of |1⟩, H bridges Z and X bases, and RX/RY/RZ rotate by arbitrary continuous angles θ.',
        math: 'X = \\begin{pmatrix}0&1\\\\1&0\\end{pmatrix},\\quad Z = \\begin{pmatrix}1&0\\\\0&-1\\end{pmatrix},\\quad H = \\frac{1}{\\sqrt{2}}\\begin{pmatrix}1&1\\\\1&-1\\end{pmatrix}',
      },
      {
        heading: 'Controlled Gates Create Correlation',
        body: 'Single-qubit gates alone can never entangle qubits. Controlled operations like CX, CZ, CP, and Toffoli (CCX) couple qubits conditioned on control bits being |1⟩.',
      },
    ],
    guidedExercise:
      'Execute X on q[0] and CX(q[0] → q[1]) to flip q[1] conditionally.',
    practicalExperimentTitle: 'Conditional Logic with CX',
    practicalExperimentNote: 'Verify that setting q[0]=1 causes CX to flip q[1] to |1⟩, producing |11⟩.',
    exampleCircuit: {
      id: 'acad_ch6',
      name: 'Chapter 6: Controlled-NOT',
      numQubits: 2,
      numClassicalBits: 2,
      operations: [
        { id: 'c6_x', gate: 'X', qubits: [0], column: 0 },
        { id: 'c6_cx', gate: 'CX', qubits: [0, 1], column: 1 },
        { id: 'c6_m0', gate: 'MEASURE', qubits: [0], clbit: 0, column: 2 },
        { id: 'c6_m1', gate: 'MEASURE', qubits: [1], clbit: 1, column: 2 },
      ],
    },
    quiz: [
      {
        id: 'q6_1',
        prompt: 'Which gate set is universal for quantum computation?',
        options: [
          'Only I and X',
          'Hadamard (H), T gate, and CNOT (CX)',
          'Pauli X, Y, Z only',
        ],
        correctIndex: 1,
        explanation: 'Clifford gates (H, S, CX) plus a non-Clifford gate like T form a universal quantum gate set.',
      },
    ],
    summary:
      'Single-qubit rotations and multi-qubit controlled gates together form universal, reversible quantum circuits.',
  },
];
