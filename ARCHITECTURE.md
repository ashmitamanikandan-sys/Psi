# Psi Architecture

Psi separates quantum mathematics, simulation execution, circuit serialization, local persistence, educational content, and UI rendering into distinct modules.

## Directory Structure

- `src/engine/` — Pure TypeScript quantum mathematics and simulation engine (UI-independent):
  - `complex.ts`: Complex arithmetic and small-matrix verification (`isUnitary`, `isHermitian`).
  - `prng.ts`: Deterministic `xoshiro128**` PRNG seeded via SplitMix32 / FNV-1a.
  - `gates.ts`: Canonical gate definitions, KaTeX formulas, plain-English explanations, and 2x2 / 4x4 / 8x8 unitary generators.
  - `circuit.ts`: Canonical `QuantumCircuit` schema, classical feed-forward conditions, depth calculation, and strict validation.
  - `statevector.ts`: Typed-array (`Float64Array`) ideal simulator up to 12 qubits + step-by-step `simulateTimeline`.
  - `analysis.ts`: $O(2^n)$ reduced single-qubit density matrices, Bloch vectors, Hermitian Jacobi bipartition entanglement entropy, fidelity, and distribution distance metrics.
  - `density.ts`: Kraus-operator density-matrix noise engine up to 6 qubits + readout confusion matrices.
  - `qasm.ts`: OpenQASM 2.0 subset parser, serializer, and Qiskit Python exporter.
  - `worker.ts` & `simClient.ts`: Web Worker orchestration with instant job cancellation via worker termination.
- `src/storage/db.ts` — IndexedDB persistence (with `localStorage` fallback), shareable URL-fragment encoding/validation, and JSON import parsing.
- `src/context/PsiContext.tsx` — Shared circuit, undo/redo history, simulation results, and local workspace state preserved across all 7 environments.
- `src/data/` — Curated Lab experiments (`labExperiments.ts`) and 12-chapter Academy curriculum (`academyChapters*.ts`).
- `src/components/` — Reusable scientific components (`BlochSphere3D.tsx`, `ProbabilityChart.tsx`, `CircuitDiagramSvg.tsx`, `QuantumMicroscope.tsx`, `QuantumTimeline.tsx`, `MathTex.tsx`, `SidebarLayout.tsx`).
- `src/pages/` — Landing page and lazy-loaded route modules for Composer, State, Lab, Terminal, Noise, Research, and Academy.
