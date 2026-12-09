# OpenQASM 2.0 Support in Psi

Psi implements a documented, safe recursive-descent parser (`src/engine/qasm.ts`) for a standard subset of **OpenQASM 2.0** without `eval` or dynamic code execution.

## Supported Syntax

- Header & standard library include:
  - `OPENQASM 2.0;`
  - `include "qelib1.inc";`
- Register declarations (cumulative qubits $\le 12$):
  - `qreg q[n];`
  - `creg c[m];`
- Arithmetic angle expressions: numbers, `pi`, `+`, `-`, `*`, `/`, and parentheses (e.g., `rx(pi/2) q[0];`).
- Single-qubit gates: `id`, `x`, `y`, `z`, `h`, `s`, `sdg`, `t`, `tdg`, `rx(...)`, `ry(...)`, `rz(...)`, `u1(...)`, `u2(...)`, `u3(...)`.
- Multi-qubit gates: `cx`, `cy`, `cz`, `ch`, `swap`, `cp(...)` / `cu1(...)`, `ccx`, `cswap`.
- Non-unitary & structural operations:
  - `measure q[i] -> c[j];` (and whole-register `measure q -> c;`)
  - `reset q[i];`
  - `barrier q[0], q[1];`
- Classical feed-forward conditionals:
  - `if (c == val) <op>;` (register integer comparison, `c[0]` as LSB)
  - `if (c[i] == 0|1) <op>;` (single-bit convenience condition used in bidirectional teleportation round-trips)
- Line comments: `// ...`

## Explicitly Unsupported Constructs

- Custom `gate` and `opaque` macro definitions (rejected with an explicit line-numbered error).
- OpenQASM 3.0 syntax (`qubit`, `bit`, `defcal`, `for`, etc.).
