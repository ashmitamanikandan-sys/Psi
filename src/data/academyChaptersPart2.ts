import { AcademyChapter } from './academyChaptersPart1';

export const ACADEMY_CHAPTERS_PART2: AcademyChapter[] = [
  {
    id: 'ch-07-quantum-measurement',
    number: 7,
    title: 'Quantum Measurement',
    subtitle: 'Born probabilities, projective collapse, and basis choice.',
    readingMinutes: 7,
    definitions: [
      { term: 'Born Rule', meaning: 'Probability of observing outcome x equals |⟨x|ψ⟩|².' },
      { term: 'State Collapse', meaning: 'Post-measurement projection onto the observed eigenstate, destroying prior superposition.' },
    ],
    sections: [
      {
        heading: 'Measurement is Active and Irreversible',
        body: 'Unlike reading a classical register, measuring a quantum state alters it. Once q[0] collapses to 0 or 1, repeating the same Z measurement immediately yields the exact same bit.',
        math: 'P(m) = \\langle\\psi|\\Pi_m|\\psi\\rangle,\\quad |\\psi\\rangle \\mapsto \\frac{\\Pi_m|\\psi\\rangle}{\\sqrt{P(m)}}',
      },
      {
        heading: 'Measuring in Different Bases',
        body: 'Hardware natively measures along the Z-axis (|0⟩ vs |1⟩). To measure in the X-basis (|+⟩ vs |−⟩), simply apply a Hadamard gate right before measuring!',
      },
    ],
    guidedExercise:
      'Run this circuit containing two consecutive measurements on q[0]. Notice c[0] and c[1] always agree!',
    practicalExperimentTitle: 'Repeated Measurement Consistency',
    practicalExperimentNote: 'Measure q[0] into c[0], then measure q[0] again into c[1]. Only 00 and 11 occur.',
    exampleCircuit: {
      id: 'acad_ch7',
      name: 'Chapter 7: Collapse Consistency',
      numQubits: 1,
      numClassicalBits: 2,
      operations: [
        { id: 'c7_h', gate: 'H', qubits: [0], column: 0 },
        { id: 'c7_m0', gate: 'MEASURE', qubits: [0], clbit: 0, column: 1 },
        { id: 'c7_m1', gate: 'MEASURE', qubits: [0], clbit: 1, column: 2 },
      ],
    },
    quiz: [
      {
        id: 'q7_1',
        prompt: 'If you measure |+⟩ in the Z basis and obtain 1, what will an immediate second Z measurement produce?',
        options: ['50% 0 and 50% 1', '100% 1', 'Always 0'],
        correctIndex: 1,
        explanation: 'The first measurement collapsed the state to |1⟩, so an immediate repeat measurement returns 1 deterministically.',
      },
    ],
    summary:
      'Quantum measurement projects states probabilistically via the Born rule and destroys superpositions in the measured basis.',
  },
  {
    id: 'ch-08-entanglement',
    number: 8,
    title: 'Entanglement',
    subtitle: 'Non-factorizable states, Bell correlations, and why no FTL signalling occurs.',
    readingMinutes: 8,
    definitions: [
      { term: 'Product (Separable) State', meaning: 'A multi-qubit state writable as |a⟩ ⊗ |b⟩.' },
      { term: 'Entangled State', meaning: 'A joint quantum state that cannot be factored into independent single-qubit states.' },
      { term: 'Entanglement Entropy', meaning: 'Von Neumann entropy S(ρ_A) quantifying quantum correlations across a bipartition.' },
    ],
    sections: [
      {
        heading: 'Beyond Classical Correlation',
        body: 'In |Φ⁺⟩ = (|00⟩ + |11⟩)/√2, neither qubit possesses an individual pure state—its reduced Bloch vector is at the origin! Yet joint measurements always match.',
        math: '|\\Phi^+\\rangle = \\frac{|00\\rangle + |11\\rangle}{\\sqrt{2}} \\neq |a\\rangle \\otimes |b\\rangle',
      },
      {
        heading: 'No Faster-Than-Light Communication',
        body: 'Bob’s local measurement statistics on q[1] remain 50% |0⟩ and 50% |1⟩ regardless of what single-qubit gate or measurement Alice performs on q[0]. Correlations only become visible when Alice and Bob compare records classically.',
      },
    ],
    guidedExercise:
      'Execute the Bell circuit and open the State view to verify S(ρ_A) = 1.0 ebit.',
    practicalExperimentTitle: 'Preparing |Φ⁺⟩',
    practicalExperimentNote: 'H on q[0] followed by CX(0→1) creates maximal 2-qubit entanglement.',
    exampleCircuit: {
      id: 'acad_ch8',
      name: 'Chapter 8: Bell Pair',
      numQubits: 2,
      numClassicalBits: 2,
      operations: [
        { id: 'c8_h', gate: 'H', qubits: [0], column: 0 },
        { id: 'c8_cx', gate: 'CX', qubits: [0, 1], column: 1 },
        { id: 'c8_m0', gate: 'MEASURE', qubits: [0], clbit: 0, column: 2 },
        { id: 'c8_m1', gate: 'MEASURE', qubits: [1], clbit: 1, column: 2 },
      ],
    },
    quiz: [
      {
        id: 'q8_1',
        prompt: 'Can Alice send an instant signal to Bob solely by measuring her half of a Bell pair?',
        options: [
          'Yes, Bob immediately sees a shift in his local probabilities.',
          'No; Bob’s marginal probabilities remain 50/50 until classical communication occurs.',
        ],
        correctIndex: 1,
        explanation: 'The no-signalling theorem guarantees local reduced density matrices cannot be altered by operations on a distant subsystem.',
      },
    ],
    summary:
      'Entanglement creates non-separable multi-qubit correlations measured by entanglement entropy, while strictly obeying causality.',
  },
  {
    id: 'ch-09-interference',
    number: 9,
    title: 'Quantum Interference',
    subtitle: 'How complex amplitudes add constructively and cancel destructively.',
    readingMinutes: 7,
    definitions: [
      { term: 'Constructive Interference', meaning: 'In-phase amplitudes summing to increase outcome probability.' },
      { term: 'Destructive Interference', meaning: 'Out-of-phase amplitudes cancelling toward zero probability.' },
    ],
    sections: [
      {
        heading: 'The Engine Behind Quantum Speedups',
        body: 'In H · Z · H|0⟩, the first H creates equal amplitudes (+1/√2, +1/√2). Z flips the |1⟩ sign to −1/√2. The second H adds and subtracts those amplitudes: the |0⟩ terms (+1/2 − 1/2 = 0) cancel destructively while the |1⟩ terms (+1/2 + 1/2 = 1) interfere constructively.',
        math: 'H Z H|0\\rangle = H\\left(\\frac{|0\\rangle - |1\\rangle}{\\sqrt{2}}\\right) = |1\\rangle',
      },
    ],
    guidedExercise:
      'Run the H-Z-H interferometer and inspect the final H gate in Composer’s Quantum Microscope.',
    practicalExperimentTitle: 'H–Z–H Interferometer',
    practicalExperimentNote: 'Watch constructive interference land on |1⟩ with 100% probability.',
    exampleCircuit: {
      id: 'acad_ch9',
      name: 'Chapter 9: H-Z-H Interference',
      numQubits: 1,
      numClassicalBits: 1,
      operations: [
        { id: 'c9_h1', gate: 'H', qubits: [0], column: 0 },
        { id: 'c9_z', gate: 'Z', qubits: [0], column: 1 },
        { id: 'c9_h2', gate: 'H', qubits: [0], column: 2 },
        { id: 'c9_m', gate: 'MEASURE', qubits: [0], clbit: 0, column: 3 },
      ],
    },
    quiz: [
      {
        id: 'q9_1',
        prompt: 'What happens if you remove the Z gate from H · Z · H|0⟩?',
        options: [
          'The output switches from |1⟩ to |0⟩.',
          'The output becomes an equal 50/50 mixture.',
        ],
        correctIndex: 0,
        explanation: 'Without Z, H · H = I, so constructive interference occurs on |0⟩ instead of |1⟩.',
      },
    ],
    summary:
      'Interference converts hidden phase differences into measurable probability differences.',
  },
  {
    id: 'ch-10-quantum-circuits',
    number: 10,
    title: 'Quantum Circuits',
    subtitle: 'Wires, time steps, circuit depth, barriers, and OpenQASM 2.0.',
    readingMinutes: 7,
    definitions: [
      { term: 'Circuit Depth', meaning: 'Length of the longest sequential chain of gates along any qubit wire.' },
      { term: 'Barrier', meaning: 'Structural marker separating stages without altering the quantum state.' },
      { term: 'OpenQASM 2.0', meaning: 'Industry-standard quantum assembly language for expressing circuits as text.' },
    ],
    sections: [
      {
        heading: 'Reading Circuits Left to Right',
        body: 'Horizontal lines represent qubits evolving in time from left to right. Note that mathematically, a sequence of gates A then B acts on the vector as B(A|ψ⟩)—reverse order in matrix notation, left-to-right on circuit wires.',
      },
      {
        heading: 'Why Circuit Depth Matters',
        body: 'Gates on disjoint qubits can run in parallel within the same column, keeping depth low. Deeper circuits take longer on hardware and accumulate more decoherence.',
      },
    ],
    guidedExercise:
      'Run the 3-qubit circuit below and open Terminal to view its exact OpenQASM 2.0 source.',
    practicalExperimentTitle: 'Parallel Gates & Barriers',
    practicalExperimentNote: 'Observe parallel Hadamards in column 0 followed by a barrier and CX.',
    exampleCircuit: {
      id: 'acad_ch10',
      name: 'Chapter 10: Circuit Structure',
      numQubits: 3,
      numClassicalBits: 3,
      operations: [
        { id: 'c10_h0', gate: 'H', qubits: [0], column: 0 },
        { id: 'c10_h1', gate: 'H', qubits: [1], column: 0 },
        { id: 'c10_b', gate: 'BARRIER', qubits: [0, 1, 2], column: 1 },
        { id: 'c10_ccx', gate: 'CCX', qubits: [0, 1, 2], column: 2 },
        { id: 'c10_m2', gate: 'MEASURE', qubits: [2], clbit: 2, column: 3 },
      ],
    },
    quiz: [
      {
        id: 'q10_1',
        prompt: 'If a circuit applies H on q[0] and X on q[1] in the same column, what is the circuit depth?',
        options: ['2', '1', '0'],
        correctIndex: 1,
        explanation: 'Gates on separate qubits execute in parallel in 1 layer, giving depth 1.',
      },
    ],
    summary:
      'Quantum circuits organize parallel and sequential operations and translate cleanly to standard OpenQASM 2.0 code.',
  },
  {
    id: 'ch-11-quantum-algorithms',
    number: 11,
    title: 'Introduction to Quantum Algorithms',
    subtitle: 'Phase kickback, Deutsch–Jozsa, Bernstein–Vazirani, and Grover search.',
    readingMinutes: 8,
    definitions: [
      { term: 'Phase Kickback', meaning: 'A trick where a controlled gate transfers an eigenvalue phase onto the control qubit.' },
      { term: 'Amplitude Amplification', meaning: 'Geometric rotation in state space boosting marked solution probability.' },
    ],
    sections: [
      {
        heading: 'How Real Algorithms Work',
        body: 'Algorithms like Deutsch–Jozsa and Bernstein–Vazirani prepare an ancilla in |−⟩ = (|0⟩−|1⟩)/√2. Applying CNOT from an input qubit into |−⟩ leaves the ancilla unchanged while kicking a (−1) phase back onto the input whenever the control is |1⟩.',
        math: '\\text{CX}|x\\rangle|-\\rangle = (-1)^x|x\\rangle|-\\rangle',
      },
      {
        heading: 'Grover Search Geometry',
        body: 'Rather than checking items one by one, Grover alternates an oracle reflection and a diffusion reflection to rotate the state vector toward the marked item in O(√N) iterations.',
      },
    ],
    guidedExercise:
      'Execute this Bernstein–Vazirani circuit for secret s = 11 and confirm 11 is recovered in a single query.',
    practicalExperimentTitle: '2-Bit Bernstein–Vazirani (s = 11)',
    practicalExperimentNote: 'Ancilla q[2] kicks phase onto q[0] and q[1], decoded directly as 11.',
    exampleCircuit: {
      id: 'acad_ch11',
      name: 'Chapter 11: BV Algorithm (s=11)',
      numQubits: 3,
      numClassicalBits: 2,
      operations: [
        { id: 'c11_ax', gate: 'X', qubits: [2], column: 0 },
        { id: 'c11_h0', gate: 'H', qubits: [0], column: 1 },
        { id: 'c11_h1', gate: 'H', qubits: [1], column: 1 },
        { id: 'c11_h2', gate: 'H', qubits: [2], column: 1 },
        { id: 'c11_cx0', gate: 'CX', qubits: [0, 2], column: 2 },
        { id: 'c11_cx1', gate: 'CX', qubits: [1, 2], column: 3 },
        { id: 'c11_fh0', gate: 'H', qubits: [0], column: 4 },
        { id: 'c11_fh1', gate: 'H', qubits: [1], column: 4 },
        { id: 'c11_m0', gate: 'MEASURE', qubits: [0], clbit: 0, column: 5 },
        { id: 'c11_m1', gate: 'MEASURE', qubits: [1], clbit: 1, column: 5 },
      ],
    },
    quiz: [
      {
        id: 'q11_1',
        prompt: 'What asymptotic query complexity does Grover’s algorithm achieve for unstructured search over N items?',
        options: ['O(1)', 'O(√N)', 'O(N²)'],
        correctIndex: 1,
        explanation: 'Grover provides a quadratic speedup, requiring O(√N) oracle evaluations compared to O(N) classically.',
      },
    ],
    summary:
      'Phase kickback and amplitude amplification turn structured interference into measurable algorithmic speedups.',
  },
  {
    id: 'ch-12-noise-and-limitations',
    number: 12,
    title: 'Quantum Noise and Limitations',
    subtitle: 'Decoherence, T₁/T₂ relaxation, mixed states, and classical simulation boundaries.',
    readingMinutes: 8,
    definitions: [
      { term: 'Decoherence', meaning: 'Unwanted interaction with the environment that corrupts relative phases and entanglement.' },
      { term: 'Amplitude Damping (T₁)', meaning: 'Energy relaxation causing excited |1⟩ states to decay toward |0⟩.' },
      { term: 'Phase Damping (T₂)', meaning: 'Loss of phase coherence between |0⟩ and |1⟩ without energy exchange.' },
    ],
    sections: [
      {
        heading: 'Why Mixed States Need Density Matrices',
        body: 'Noise turns pure state vectors into statistical ensembles called mixed states, represented by density matrices ρ with purity Tr(ρ²) < 1. In Psi, noisy simulations use exact Kraus operators up to 6 qubits.',
        math: '\\mathcal{E}(\\rho) = \\sum_m K_m \\rho K_m^{\\dagger}, \\quad \\sum_m K_m^{\\dagger} K_m = I',
      },
      {
        heading: 'Limits of Classical Simulation',
        body: 'Simulating n ideal qubits requires storing 2ⁿ complex amplitudes; 30 qubits need ~16 GB, and 50 qubits exceed typical supercomputer RAM. Psi caps ideal simulation at 12 qubits and noisy density matrices at 6 qubits so everything executes reliably and transparently in your browser.',
      },
    ],
    guidedExercise:
      'Execute the excited state |1⟩ below, then open the Noise tab and raise Amplitude Damping toward 100% to observe relaxation back to |0⟩.',
    practicalExperimentTitle: 'Excited State Relaxation Probe',
    practicalExperimentNote: 'Prepare |1⟩ on q[0]; test it in the Noise Lab under amplitude damping.',
    exampleCircuit: {
      id: 'acad_ch12',
      name: 'Chapter 12: T1 Relaxation Probe',
      numQubits: 1,
      numClassicalBits: 1,
      operations: [
        { id: 'c12_x', gate: 'X', qubits: [0], column: 0 },
        { id: 'c12_m', gate: 'MEASURE', qubits: [0], clbit: 0, column: 1 },
      ],
    },
    quiz: [
      {
        id: 'q12_1',
        prompt: 'What happens to a single qubit initially in |1⟩ under complete amplitude damping (γ = 1)?',
        options: [
          'It decays deterministically to |0⟩.',
          'It becomes an equal 50/50 mixture.',
          'Its purity drops to 0.5.',
        ],
        correctIndex: 0,
        explanation: 'At γ = 1, amplitude damping maps |1⟩⟨1| completely to the ground state |0⟩⟨0|.',
      },
    ],
    summary:
      'Real quantum hardware faces gate, readout, and decoherence errors—making error mitigation, circuit depth minimization, and quantum error correction essential.',
  },
];
