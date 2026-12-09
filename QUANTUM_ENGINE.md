# Psi Quantum Simulation Engine (`src/engine/`)

## Qubit Ordering & State Representation

Psi represents an $n$-qubit pure state as an interleaved `Float64Array` of length $2 \cdot 2^n$:

$$|\psi\rangle = \sum_{x=0}^{2^n - 1} \alpha_x |x\rangle$$

Qubits are ordered top-to-bottom in circuit wire order $|q_0 q_1 \dots q_{n-1}\rangle$, where `q[0]` is the most significant bit (`1 << (n - 1 - q)`).

## Gate Application

Individual gates are applied directly via $O(2^n)$ amplitude-pair stride loops (`applySingleQubitMatrix`, `applyControlledMatrix`, `applySwap`) without constructing $2^n \times 2^n$ full-system matrices.

## Measurement & Classical Feed-Forward

- **Terminal-only unitary circuits:** The exact state vector is computed once; shots are sampled from the exact pre-measurement Born probabilities using the deterministic `SeededPRNG`.
- **Dynamic circuits** (mid-circuit `MEASURE`, `RESET`, or classical `if` conditions): Simulated shot-by-shot with explicit projective state collapse and re-normalization.

## State Analysis

- **Reduced Bloch Vectors:** Computed in $O(2^n)$ via partial trace $\rho_q = \mathrm{Tr}_{\neq q}(|\psi\rangle\langle\psi|)$, returning $(x, y, z) = (\langle X\rangle, \langle Y\rangle, \langle Z\rangle)$ and purity $\mathrm{Tr}(\rho_q^2)$. Entangled qubits yield $|r| < 1$ inside the Bloch sphere.
- **Entanglement Entropy:** Computed via $S(\rho_A) = -\sum_i \lambda_i \log_2 \lambda_i$ using a Hermitian Jacobi eigensolver on the smaller subsystem $\min(|A|, |B|) \le 5$.

## Density-Matrix Noise Engine (Up to 6 Qubits)

Noisy circuits evolve a $2^n \times 2^n$ density matrix $\rho$ via $\rho \mapsto U\rho U^\dagger$ followed by sequential single-qubit Kraus channels $\rho \mapsto \sum_m K_m \rho K_m^\dagger$:

- **Bit-flip ($p$):** $K_0 = \sqrt{1-p}\,I$, $K_1 = \sqrt{p}\,X$.
- **Phase-flip ($p$):** $K_0 = \sqrt{1-p}\,I$, $K_1 = \sqrt{p}\,Z$.
- **Depolarizing ($p$):** $K_0 = \sqrt{1 - 3p/4}\,I$, $K_{1,2,3} = \sqrt{p/4}\,\{X, Y, Z\}$, giving $\mathcal{E}(\rho) = (1-p)\rho + p\frac{I}{2}$.
- **Amplitude damping ($\gamma$):** $K_0 = \mathrm{diag}(1, \sqrt{1-\gamma})$, $K_1 = |0\rangle\langle 1|\sqrt{\gamma}$.
- **Phase damping ($\lambda$):** $K_0 = \mathrm{diag}(1, \sqrt{1-\lambda})$, $K_1 = \mathrm{diag}(0, \sqrt{\lambda})$.
- **$T_1 / T_2$ Thermal Relaxation:** Enforces $T_2 \le 2T_1$ with $\gamma = 1 - e^{-t/T_1}$ and $\lambda = 1 - e^{-2t/T_\phi}$, where $1/T_\phi = \max(0, 1/T_2 - 1/(2T_1))$ using configured gate durations ($t_{1q} = 0.05\,\mu\text{s}$, $t_{2q} = 0.30\,\mu\text{s}$).
- **Readout Errors:** Per-qubit asymmetric $2\times 2$ stochastic confusion matrix applied to computational-basis probabilities.
