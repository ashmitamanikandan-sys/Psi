# Psi Known Limitations

1. **Qubit Capacity Limits**
   - Ideal state-vector simulation is capped at **12 qubits** ($2^{12} = 4096$ complex amplitudes) to guarantee responsive client-side execution across desktop and tablet browsers.
   - Noisy density-matrix simulation is capped at **6 qubits** ($64 \times 64$ complex matrix) because density matrices scale as $O(4^n)$ in memory and compute.
2. **Dynamic Mid-Circuit Conditional Circuits in Noise Mode**
   - The density-matrix noise simulator currently skips operations carrying classical `if` feed-forward conditions and displays an explicit warning (`hasConditionalWarning`).
3. **Synthetic Noise vs. Physical Hardware**
   - Noise channels (depolarizing, amplitude/phase damping, bit/phase flip, $T_1/T_2$, readout error) are synthetic mathematical models and do not reflect live calibration data of any physical QPU.
4. **Landing Page Double-Slit Experiment**
   - Uses a documented Fraunhofer far-field optical wave approximation with visibility parameter $V \in \{0, 1\}$ to illustrate wave interference and which-path complementarity, rather than a full multi-particle QED simulation.
5. **OpenQASM 2.0 Subset**
   - Custom `gate` and `opaque` subroutine declarations are not supported and are explicitly rejected by the parser.
6. **Local Browser Persistence**
   - Projects, notebooks, experiments, and Academy progress live in browser IndexedDB (or `localStorage` fallback). Clearing browser site data removes saved state unless exported to JSON/QASM/PDF.
7. **Qiskit Export**
   - Python/Qiskit export generates a reproducible script file for external Python execution; Psi does not run a Python runtime in the browser.
