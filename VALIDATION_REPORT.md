# Psi Validation Report

Date: 2026-12-09
Simulator Version: `0.1.0`

## Methodology

All mathematical components of Psi's simulation engine (`src/engine/`) were tested directly using **Vitest** (`vitest run`) against analytically derived quantum mechanical identities and reference circuits.

> Note: External execution against an installed Python/Qiskit runtime was not performed in this environment; validation relies on analytical proofs, matrix unitarity/Hermiticity checks, and internal reference tests.

## Executed Test Suites

### `src/engine/__tests__/engine.test.ts` — 17/17 Passed
- Complex arithmetic (`+`, `-`, `*`, `/`, `|z|²`) verification.
- Unitarity verification ($U^\dagger U = I$, tolerance $10^{-10}$) across every unitary gate in `GATE_IDS` (`I, X, Y, Z, H, S, SDG, T, TDG, RX, RY, RZ, U1, U2, U3, CX, CY, CZ, CH, SWAP, CP, CCX, CSWAP`).
- Reference single-qubit identities: $H|0\rangle$ yields $P(0)=P(1)=0.5$; $H^2 = I$; $X^2 = I$.
- Qubit ordering convention (`q[0]` MSB): `X` on `q[0]` yields `|10⟩` (100%).
- Bell state $|\Phi^+\rangle$: strictly `00` and `11` outcomes, reduced Bloch vectors at $(0,0,0)$ with purity $0.5$, and bipartite entanglement entropy $S(\rho_A) = 1.0\text{ ebit}$.
- 3-qubit GHZ state: strictly `000` and `111`.
- Phase-sensitive interference: `H · Z · H |0⟩` yields `|1⟩` with 100% probability.
- Seeded deterministic `xoshiro128**` shot sampling and projective measurement collapse.
- `RESET` returning `|1⟩` to `|0⟩`, and 3-qubit Quantum Teleportation using mid-circuit measurements and classical feed-forward `if (c[1]==1) x q[2]; if (c[0]==1) z q[2];`.
- Explicit rejection of invalid operations (duplicate control/target qubits).
- Identical state fidelity $F(\psi, \psi) = 1$.
- Density-matrix zero-noise equivalence to ideal statevector; preservation of trace ($\mathrm{Tr}(\rho)=1$), Hermiticity ($\|\rho - \rho^\dagger\|_\infty < 10^{-10}$), and positivity.
- Complete amplitude damping ($\gamma = 1.0$) relaxing $|1\rangle$ to $|0\rangle$.
- Depolarizing channel reducing purity $\mathrm{Tr}(\rho^2) < 1$ while preserving CPTP invariants.
- OpenQASM 2.0 parsing, round-trip circuit conversion (`TVD = 0`), and line-numbered syntax error rejection.

### `src/engine/__tests__/validation.test.ts` — 9/9 Passed
- Execution and norm preservation across all 12 curated Lab experiments.
- Deutsch–Jozsa constant (`P(00) = 1`) vs. balanced (`P(00) = 0`) separation.
- Bernstein–Vazirani hidden secret `101` single-query recovery.
- Grover 2-qubit search amplifying marked `|10⟩` to 100%.
- 3-qubit QFT uniform $1/8 = 0.125$ basis probabilities.
- 3-qubit bit-flip error correction code recovering logical state across injected $X$ errors on `q[0]`, `q[1]`, and `q[2]`.
- Academy completeness: all 12 chapters validated with runnable circuits and quizzes.
- $T_1/T_2$ thermal relaxation exponential decay matching $1 - e^{-t/T_1}$.
- Shareable URL-fragment round-trip and safe rejection of malformed fragments and JSON files.

## TypeScript & Production Build
- `tsc -b` passed with 0 errors.
- `vite build` succeeded in 14.02s, emitting static chunks into `dist/` (including Web Worker bundle and lazy-loaded Three.js, KaTeX, and jsPDF chunks).
