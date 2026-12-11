# ψ — Psi

> **Live Website:** [ashmitamanikandan-sys.github.io/Psi](https://ashmitamanikandan-sys.github.io/Psi/) · **Repository:** [github.com/ashmitamanikandan-sys/Psi](https://github.com/ashmitamanikandan-sys/Psi)
>
> **Quick Links:** [Architecture](ARCHITECTURE.md) · [Quantum Engine](QUANTUM_ENGINE.md) · [OpenQASM 2.0](OPENQASM_SUPPORT.md) · [Validation Report](VALIDATION_REPORT.md) · [Limitations](LIMITATIONS.md)

**The science of possibility.**

Psi (`ψ`) is an open-source, locally executed quantum computing simulator, experimental laboratory, and introductory learning environment. Built with TypeScript, React, Web Workers, Three.js, and KaTeX, Psi runs entirely in the browser with zero paid APIs, zero authentication, and zero external quantum hardware required.

## Core Environments

1. **Landing Page** — Overview of Psi, live state-vector preview, and three interactive quantum phenomena (Double-Slit Interference, Quantum Superposition, and Bell Entanglement).
2. **Psi Composer** — Visual drag-and-drop and click-to-place circuit editor (1–12 qubits), parameter and control/target wiring, undo/redo, zoom, JSON/OpenQASM import/export, shareable URL fragments, **Quantum Microscope**, and **Quantum Timeline**.
3. **Psi State** — Interactive 3D Bloch spheres (representing reduced single-qubit density matrices $\rho_q$ accurately inside the sphere for entangled/mixed states), complex amplitude tables, phase wheels, and bipartite von Neumann entanglement entropy.
4. **Psi Lab** — 12 curated runnable quantum experiments (Superposition, Bell, GHZ, Interference, Teleportation with classical feed-forward, Superdense Coding, Deutsch–Jozsa, Bernstein–Vazirani, Grover's Search, 3-Qubit QFT, 3-Qubit Bit-Flip Error Correction, and QRNG).
5. **Psi Terminal** — OpenQASM 2.0 subset editor with syntax highlighting, line numbers, live validation, bidirectional visual circuit sync, and Python/Qiskit export.
6. **Psi Noise** — 6-qubit Kraus-operator density-matrix simulator (Bit-flip, Phase-flip, Depolarizing, Amplitude damping, Phase damping, $T_1/T_2$ thermal relaxation, and Readout confusion matrices) with **Reality vs. Ideal** comparisons.
7. **Psi Research** — Parameter sweeps, repeated trials, **Quantum Notebook**, live **Quantum Benchmarks**, and exports to CSV, JSON, SVG, PNG, and PDF.
8. **Psi Academy** — 12 complete introductory chapters with definitions, KaTeX notation, runnable circuits, knowledge checks, and locally persisted progress.

## Local Installation & Execution

```bash
npm install
npm run dev
```

Run automated tests, typechecks, and production build:

```bash
npm test
npm run typecheck
npm run build
```

## Static Deployment

Psi builds to a static bundle in `dist/` with relative asset paths (`base: './'`) and hash routing (`HashRouter`), supporting static hosting on **GitHub Pages** and **Hugging Face Static Spaces** without server-side routing rules.

## Attribution & Licence

- **Licence:** MIT ([LICENSE](LICENSE)).
- **Third-party libraries:** React, React Router, Three.js (MIT), KaTeX (MIT), Lucide Icons (ISC), jsPDF (MIT), Vite & Vitest (MIT).
