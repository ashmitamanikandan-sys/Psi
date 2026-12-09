import React, { useMemo, useState } from 'react';
import { usePsi } from '../context/PsiContext';
import {
  computeAllBlochVectors,
  computeBipartitionEntropy,
  extractAmplitudeEntries,
  formatKetNotation,
} from '../engine/analysis';
import { formatComplex } from '../engine/complex';
import { BlochSphere3D } from '../components/BlochSphere3D';
import { ProbabilityChart } from '../components/ProbabilityChart';

export const StatePage: React.FC = () => {
  const { circuit, idealResult, noisyResult, preferences } = usePsi();
  const reducedMotion = preferences.reducedMotion === 'reduce';

  const [showZeroAmps, setShowZeroAmps] = useState(false);
  const [page, setPage] = useState(0);
  const [blochStart, setBlochStart] = useState(0);
  const [subsystemA, setSubsystemA] = useState<number[]>([0]);

  const pageSize = 16;

  const stateData = idealResult?.finalState;
  const numQubits = idealResult?.numQubits ?? circuit.numQubits;

  const blochVectors = useMemo(() => {
    if (!stateData) return [];
    return computeAllBlochVectors(stateData, numQubits);
  }, [stateData, numQubits]);

  const allEntries = useMemo(() => {
    if (!stateData) return [];
    return extractAmplitudeEntries(stateData, numQubits, showZeroAmps ? 0 : 1e-6);
  }, [stateData, numQubits, showZeroAmps]);

  const totalPages = Math.max(1, Math.ceil(allEntries.length / pageSize));
  const clampedPage = Math.min(page, totalPages - 1);
  const visibleEntries = allEntries.slice(clampedPage * pageSize, (clampedPage + 1) * pageSize);

  const entanglement = useMemo(() => {
    if (!stateData) return null;
    return computeBipartitionEntropy(stateData, numQubits, subsystemA);
  }, [stateData, numQubits, subsystemA]);

  const toggleSubsystemQubit = (q: number) => {
    setSubsystemA((prev) =>
      prev.includes(q) ? prev.filter((x) => x !== q) : [...prev, q].sort((a, b) => a - b)
    );
  };

  const chartData = useMemo(() => {
    if (!idealResult) return [];
    if (idealResult.exactProbabilities && !idealResult.hasMidCircuitMeasurement) {
      return Array.from(idealResult.exactProbabilities)
        .map((p, idx) => {
          const label = idx.toString(2).padStart(numQubits, '0');
          const noisyP =
            noisyResult && noisyResult.numQubits === numQubits
              ? noisyResult.noisyReadoutProbabilities[idx]
              : undefined;
          return {
            label,
            ideal: p,
            noisy: noisyP,
            count: idealResult.counts[label] ?? 0,
          };
        })
        .filter((d) => d.ideal > 1e-4 || (d.noisy ?? 0) > 1e-4 || numQubits <= 3)
        .slice(0, 16);
    }
    return Object.entries(idealResult.counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16)
      .map(([label, c]) => ({
        label,
        ideal: c / Math.max(1, idealResult.shots),
        count: c,
      }));
  }, [idealResult, noisyResult, numQubits]);

  if (!idealResult || !stateData) {
    return (
      <div className="psi-panel psi-panel-body">
        Run a circuit in Composer or Terminal to inspect its quantum state.
      </div>
    );
  }

  const visibleBloch = blochVectors.slice(blochStart, blochStart + 4);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Ket Notation & Normalisation Summary */}
      <div className="psi-panel">
        <div className="psi-panel-header">
          <div>
            <h1 className="font-serif" style={{ fontSize: 24 }}>
              Quantum State Explorer
            </h1>
            <span style={{ fontSize: 12.5, color: 'var(--psi-text-secondary)' }}>
              Inspect reduced single-qubit Bloch vectors, complex amplitudes, relative phases, and entanglement entropy.
            </span>
          </div>
          <div className="font-mono" style={{ fontSize: 12, textAlign: 'right' }}>
            <div style={{ color: idealResult.normError < 1e-9 ? 'var(--psi-accent-sage)' : 'var(--psi-accent-coral)' }}>
              Normalisation: ‖ψ‖² = {(1 - idealResult.normError).toFixed(12)}
            </div>
            <div style={{ color: 'var(--psi-text-muted)' }}>
              Dimension 2^{numQubits} = {1 << numQubits} amplitudes
            </div>
          </div>
        </div>
        <div className="psi-panel-body">
          <div className="font-mono" style={{ fontSize: 13.5, color: 'var(--psi-accent-gold)', wordBreak: 'break-word' }}>
            |ψ⟩ = {formatKetNotation(stateData, numQubits, 1e-4, 20)}
          </div>
        </div>
      </div>

      {/* Interactive 3D Bloch Spheres */}
      <div className="psi-panel">
        <div className="psi-panel-header">
          <div>
            <span style={{ fontSize: 13, fontWeight: 500 }}>
              Reduced Single-Qubit Bloch Spheres (ρ_q = Tr_&#123;≠q&#125;(|ψ⟩⟨ψ|))
            </span>
            <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
              Entangled or mixed qubits shrink inside the sphere (|r| &lt; 1); pure separable qubits lie on the surface (|r| = 1).
            </div>
          </div>
          {numQubits > 4 && (
            <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
              <button
                type="button"
                className="psi-btn psi-btn-sm"
                disabled={blochStart === 0}
                onClick={() => setBlochStart((s) => Math.max(0, s - 4))}
              >
                Prev 4
              </button>
              <span className="font-mono" style={{ fontSize: 11.5 }}>
                q[{blochStart}..{Math.min(numQubits - 1, blochStart + 3)}]
              </span>
              <button
                type="button"
                className="psi-btn psi-btn-sm"
                disabled={blochStart + 4 >= numQubits}
                onClick={() => setBlochStart((s) => s + 4)}
              >
                Next 4
              </button>
            </div>
          )}
        </div>
        <div
          className="psi-panel-body"
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
            gap: 14,
          }}
        >
          {visibleBloch.map((b, offset) => {
            const qIdx = blochStart + offset;
            return (
              <div key={qIdx} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <BlochSphere3D
                  bloch={b}
                  label={`q[${qIdx}]`}
                  size={215}
                  reducedMotion={reducedMotion}
                />
                {preferences.mode === 'advanced' && (
                  <div className="psi-panel-elevated font-mono" style={{ padding: '8px 10px', fontSize: 11 }}>
                    <div style={{ color: 'var(--psi-text-muted)', marginBottom: 3 }}>Reduced ρ_{qIdx}</div>
                    <div>
                      [{b.rho00.toFixed(3)}, {formatComplex(b.rho01, 3)}]
                    </div>
                    <div>
                      [{formatComplex({ re: b.rho01.re, im: -b.rho01.im }, 3)}, {b.rho11.toFixed(3)}]
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      {/* Entanglement & Probability Histogram */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
        <div className="psi-panel">
          <div className="psi-panel-header">
            <span style={{ fontSize: 13, fontWeight: 500 }}>
              Bipartite Entanglement Entropy S(ρ_A)
            </span>
            {entanglement && entanglement.supported && (
              <span className="font-mono" style={{ fontSize: 12.5, color: 'var(--psi-accent-gold)' }}>
                S = {entanglement.entropy.toFixed(4)} ebits
              </span>
            )}
          </div>
          <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ fontSize: 12.5, color: 'var(--psi-text-secondary)' }}>
              Select qubits belonging to subsystem A (remaining qubits form B):
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
              {Array.from({ length: numQubits }, (_, q) => {
                const selected = subsystemA.includes(q);
                return (
                  <button
                    key={q}
                    type="button"
                    className={`psi-btn psi-btn-sm font-mono ${selected ? 'psi-btn-primary' : ''}`}
                    onClick={() => toggleSubsystemQubit(q)}
                  >
                    q[{q}] {selected ? '∈ A' : '∈ B'}
                  </button>
                );
              })}
            </div>
            {entanglement && (
              <div className="psi-panel-elevated font-mono" style={{ padding: 10, fontSize: 12 }}>
                {entanglement.supported ? (
                  <>
                    <div>Von Neumann Entropy S(ρ_A) = −Tr(ρ_A log₂ ρ_A) = {entanglement.entropy.toFixed(4)} bits</div>
                    <div style={{ color: 'var(--psi-text-muted)', marginTop: 4 }}>
                      Subsystem Purity Tr(ρ_A²) = {entanglement.purity.toFixed(4)} ·{' '}
                      {entanglement.entropy > 1e-3 ? 'Entangled across cut A|B' : 'Separable across cut A|B'}
                    </div>
                  </>
                ) : (
                  <div style={{ color: 'var(--psi-text-muted)' }}>
                    Select a bipartition where min(|A|, |B|) ≤ 5 qubits for exact Jacobi diagonalization.
                  </div>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="psi-panel">
          <div className="psi-panel-header">
            <span style={{ fontSize: 13, fontWeight: 500 }}>Probability &amp; Shot Histogram</span>
            <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
              {idealResult.shots} shots
            </span>
          </div>
          <div className="psi-panel-body">
            <ProbabilityChart data={chartData} showCounts height={210} />
          </div>
        </div>
      </div>

      {/* Complex Amplitude Table with Phase Visualization & Pagination */}
      <div className="psi-panel">
        <div className="psi-panel-header">
          <div>
            <span style={{ fontSize: 13, fontWeight: 500 }}>Complex State-Vector Amplitudes</span>
            <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', marginLeft: 10 }}>
              Showing {visibleEntries.length} of {allEntries.length} states
            </span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <input
                type="checkbox"
                checked={showZeroAmps}
                onChange={(e) => {
                  setShowZeroAmps(e.target.checked);
                  setPage(0);
                }}
              />
              Include zero-amplitude basis states
            </label>
            <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
              <button
                type="button"
                className="psi-btn psi-btn-sm"
                disabled={clampedPage === 0}
                onClick={() => setPage((p) => Math.max(0, p - 1))}
              >
                Prev
              </button>
              <span className="font-mono" style={{ fontSize: 11.5 }}>
                {clampedPage + 1}/{totalPages}
              </span>
              <button
                type="button"
                className="psi-btn psi-btn-sm"
                disabled={clampedPage >= totalPages - 1}
                onClick={() => setPage((p) => Math.min(totalPages - 1, p + 1))}
              >
                Next
              </button>
            </div>
          </div>
        </div>
        <div className="psi-panel-body" style={{ overflowX: 'auto' }}>
          <table className="psi-table font-mono" style={{ fontSize: 12 }}>
            <thead>
              <tr>
                <th>Basis State</th>
                <th>Amplitude (a + bi)</th>
                <th>Magnitude |α|</th>
                <th>Probability |α|²</th>
                <th>Phase arg(α)</th>
              </tr>
            </thead>
            <tbody>
              {visibleEntries.map((row) => (
                <tr key={row.bitstring}>
                  <td>|{row.bitstring}⟩</td>
                  <td>{formatComplex({ re: row.re, im: row.im }, 4)}</td>
                  <td>{row.magnitude.toFixed(4)}</td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div
                        style={{
                          width: 90,
                          height: 7,
                          background: 'var(--psi-bg-primary)',
                          border: '1px solid var(--psi-border)',
                        }}
                      >
                        <div
                          style={{
                            width: `${Math.min(100, row.probability * 100)}%`,
                            height: '100%',
                            background: '#F1E9D8',
                          }}
                        />
                      </div>
                      <span>{(row.probability * 100).toFixed(2)}%</span>
                    </div>
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <svg width={20} height={20} viewBox="-10 -10 20 20" aria-hidden="true">
                        <circle cx={0} cy={0} r={8} fill="none" stroke="#3B3935" strokeWidth={1} />
                        <line
                          x1={0}
                          y1={0}
                          x2={Math.cos(row.phase) * 7.5}
                          y2={-Math.sin(row.phase) * 7.5}
                          stroke="#D4B475"
                          strokeWidth={1.6}
                        />
                      </svg>
                      <span>{row.phase.toFixed(3)} rad</span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
