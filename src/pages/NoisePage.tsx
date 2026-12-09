import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Play, RotateCcw } from 'lucide-react';
import { usePsi } from '../context/PsiContext';
import { MAX_NOISY_QUBITS } from '../engine/circuit';
import {
  DEFAULT_IDEAL_NOISE_CONFIG,
  DEFAULT_REALISTIC_NOISE_CONFIG,
  DensityMatrix,
  NoiseModelConfig,
  simulateNoisyCircuit,
} from '../engine/density';
import { simulateCircuit } from '../engine/statevector';
import { compareDistributions, countsToProbabilities } from '../engine/analysis';
import { ProbabilityChart } from '../components/ProbabilityChart';
import { BlochSphere3D } from '../components/BlochSphere3D';

export const NoisePage: React.FC = () => {
  const navigate = useNavigate();
  const {
    circuit,
    preferences,
    updateNoiseConfig,
    idealResult,
    noisyResult,
    runNoisyComparison,
  } = usePsi();

  const noise = preferences.noiseConfig;
  const tooManyQubits = circuit.numQubits > MAX_NOISY_QUBITS;
  const [trialCount, setTrialCount] = useState(5);

  useEffect(() => {
    if (!tooManyQubits) {
      void runNoisyComparison(circuit, noise);
    }
  }, [circuit, noise, tooManyQubits, runNoisyComparison]);

  const metrics = useMemo(() => {
    if (!idealResult || !noisyResult || tooManyQubits) return null;
    const dm = new DensityMatrix(circuit.numQubits, noisyResult.densityMatrix);
    const stateFidelity = !idealResult.hasMidCircuitMeasurement
      ? dm.fidelityWithPureState(idealResult.finalState)
      : null;

    const idealExactMap: Record<string, number> = {};
    const noisyExactMap: Record<string, number> = {};
    const dim = 1 << circuit.numQubits;
    for (let i = 0; i < dim; i++) {
      const k = i.toString(2).padStart(circuit.numQubits, '0');
      idealExactMap[k] = idealResult.exactProbabilities ? idealResult.exactProbabilities[i] : 0;
      noisyExactMap[k] = noisyResult.noisyReadoutProbabilities[i];
    }
    const distCmp = compareDistributions(idealExactMap, noisyExactMap);
    return {
      stateFidelity,
      distCmp,
    };
  }, [idealResult, noisyResult, tooManyQubits, circuit.numQubits]);

  const repeatedTrials = useMemo(() => {
    if (tooManyQubits) return [];
    const rows: Array<{ trial: number; seed: string; tvdFromIdeal: number; counts: Record<string, number> }> = [];
    const idealBase = simulateCircuit(circuit, { shots: preferences.defaultShots, seed: preferences.defaultSeed });
    const idealProbs = countsToProbabilities(idealBase.counts);

    for (let t = 0; t < trialCount; t++) {
      const trialSeed = `${preferences.defaultSeed}_t${t + 1}`;
      const r = simulateNoisyCircuit(circuit, noise, {
        shots: preferences.defaultShots,
        seed: trialSeed,
      });
      const noisyProbs = countsToProbabilities(r.counts);
      const cmp = compareDistributions(idealProbs, noisyProbs);
      rows.push({
        trial: t + 1,
        seed: trialSeed,
        tvdFromIdeal: cmp.tvd,
        counts: r.counts,
      });
    }
    return rows;
  }, [circuit, noise, trialCount, tooManyQubits, preferences.defaultShots, preferences.defaultSeed]);

  const applyPreset = (preset: NoiseModelConfig) => {
    updateNoiseConfig(preset);
  };

  const chartData = useMemo(() => {
    if (!idealResult || !noisyResult || tooManyQubits) return [];
    const dim = 1 << circuit.numQubits;
    const rows: Array<{ label: string; ideal: number; noisy: number; count: number; noisyCount: number }> = [];
    for (let i = 0; i < dim; i++) {
      const label = i.toString(2).padStart(circuit.numQubits, '0');
      const idealP = idealResult.exactProbabilities
        ? idealResult.exactProbabilities[i]
        : (idealResult.counts[label] ?? 0) / Math.max(1, idealResult.shots);
      const noisyP = noisyResult.noisyReadoutProbabilities[i];
      if (idealP > 1e-4 || noisyP > 1e-4 || dim <= 8) {
        rows.push({
          label,
          ideal: idealP,
          noisy: noisyP,
          count: idealResult.counts[label] ?? 0,
          noisyCount: noisyResult.counts[label] ?? 0,
        });
      }
    }
    return rows.slice(0, 16);
  }, [idealResult, noisyResult, tooManyQubits, circuit.numQubits]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Header */}
      <div
        className="psi-panel"
        style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
      >
        <div>
          <h1 className="font-serif" style={{ fontSize: 24 }}>
            Psi Noise — Density-Matrix Simulator &amp; Reality vs. Ideal
          </h1>
          <span style={{ fontSize: 12.5, color: 'var(--psi-text-secondary)' }}>
            Synthetic Kraus-operator noise channels (up to {MAX_NOISY_QUBITS} qubits). Distinct from physical hardware calibration data.
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="psi-btn psi-btn-sm" onClick={() => applyPreset(DEFAULT_IDEAL_NOISE_CONFIG)}>
            Zero Noise (Ideal)
          </button>
          <button type="button" className="psi-btn psi-btn-sm" onClick={() => applyPreset(DEFAULT_REALISTIC_NOISE_CONFIG)}>
            <RotateCcw size={13} /> Typical Noisy
          </button>
          <button
            type="button"
            className="psi-btn psi-btn-sm"
            onClick={() =>
              applyPreset({
                ...DEFAULT_REALISTIC_NOISE_CONFIG,
                depolarizingProb: 0.08,
                amplitudeDamping: 0.06,
                phaseDamping: 0.08,
                readoutError0to1: 0.05,
                readoutError1to0: 0.07,
              })
            }
          >
            High Decoherence
          </button>
          {!tooManyQubits && (
            <button
              type="button"
              className="psi-btn psi-btn-primary psi-btn-sm"
              onClick={() => void runNoisyComparison(circuit, noise)}
            >
              <Play size={12} /> Recompute ρ
            </button>
          )}
        </div>
      </div>

      {tooManyQubits && (
        <div className="psi-panel" style={{ padding: 20, borderColor: 'var(--psi-accent-coral)' }}>
          <h2 className="font-serif" style={{ fontSize: 20, marginBottom: 6 }}>
            Circuit exceeds {MAX_NOISY_QUBITS}-qubit density-matrix capacity
          </h2>
          <p style={{ margin: '0 0 12px', color: 'var(--psi-text-secondary)', fontSize: 13 }}>
            Full density matrices scale as 4ⁿ complex numbers (for {circuit.numQubits} qubits, a{' '}
            {1 << circuit.numQubits}×{1 << circuit.numQubits} matrix). To preserve accuracy and responsive browser execution, reduce the active circuit to 1–{MAX_NOISY_QUBITS} qubits in Composer.
          </p>
          <button type="button" className="psi-btn psi-btn-sm" onClick={() => navigate('/composer')}>
            Adjust Qubits in Composer
          </button>
        </div>
      )}

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: 16 }}>
        {/* Noise Model Parameters */}
        <div className="psi-panel">
          <div className="psi-panel-header">
            <span style={{ fontSize: 13, fontWeight: 500 }}>Kraus Channel Parameters</span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <input
                type="checkbox"
                checked={noise.enabled}
                onChange={(e) => updateNoiseConfig({ enabled: e.target.checked })}
              />
              Enable Noise
            </label>
          </div>
          <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            {[
              { key: 'bitFlipProb' as const, label: 'Bit-Flip (X error probability)', max: 0.5 },
              { key: 'phaseFlipProb' as const, label: 'Phase-Flip (Z error probability)', max: 0.5 },
              { key: 'depolarizingProb' as const, label: 'Depolarizing Channel (p)', max: 0.5 },
              { key: 'amplitudeDamping' as const, label: 'Amplitude Damping (γ, energy relaxation)', max: 1.0 },
              { key: 'phaseDamping' as const, label: 'Phase Damping (λ, dephasing)', max: 1.0 },
              { key: 'readoutError0to1' as const, label: 'Readout Error P(measure 1 | 0)', max: 0.25 },
              { key: 'readoutError1to0' as const, label: 'Readout Error P(measure 0 | 1)', max: 0.25 },
            ].map((item) => (
              <label key={item.key} style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                  <span>{item.label}</span>
                  <span className="font-mono">{(noise[item.key] * 100).toFixed(2)}%</span>
                </div>
                <input
                  type="range"
                  className="psi-range"
                  min={0}
                  max={item.max}
                  step={0.005}
                  disabled={!noise.enabled}
                  value={noise[item.key]}
                  onChange={(e) => updateNoiseConfig({ [item.key]: Number(e.target.value) })}
                />
              </label>
            ))}

            <div style={{ borderTop: '1px solid var(--psi-border)', paddingTop: 10 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12.5, marginBottom: 8 }}>
                <input
                  type="checkbox"
                  checked={noise.useThermalModel}
                  onChange={(e) => updateNoiseConfig({ useThermalModel: e.target.checked })}
                />
                Use T₁ / T₂ Thermal Relaxation (t₁q = {noise.singleQubitGateUs} μs, t₂q = {noise.twoQubitGateUs} μs)
              </label>

              {noise.useThermalModel && (
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>T₁ (μs)</span>
                    <input
                      type="number"
                      className="psi-input font-mono"
                      min={0.5}
                      step={5}
                      value={noise.t1Us}
                      onChange={(e) => {
                        const t1 = Math.max(0.5, Number(e.target.value) || 80);
                        updateNoiseConfig({ t1Us: t1, t2Us: Math.min(noise.t2Us, 2 * t1) });
                      }}
                    />
                  </label>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                    <span>T₂ (μs, ≤ 2T₁)</span>
                    <input
                      type="number"
                      className="psi-input font-mono"
                      min={0.5}
                      max={2 * noise.t1Us}
                      step={5}
                      value={noise.t2Us}
                      onChange={(e) =>
                        updateNoiseConfig({
                          t2Us: Math.min(2 * noise.t1Us, Math.max(0.5, Number(e.target.value) || 60)),
                        })
                      }
                    />
                  </label>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Reality vs Ideal Dashboard */}
        {!tooManyQubits && noisyResult && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="psi-panel">
              <div className="psi-panel-header">
                <span style={{ fontSize: 13, fontWeight: 500 }}>Reality vs. Ideal Comparison</span>
                <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
                  {noisyResult.executionTimeMs.toFixed(2)} ms
                </span>
              </div>
              <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <ProbabilityChart data={chartData} showCounts height={210} />

                <div
                  className="font-mono"
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
                    gap: 10,
                  }}
                >
                  <div className="psi-panel-elevated" style={{ padding: 10 }}>
                    <div style={{ fontSize: 10.5, color: 'var(--psi-text-muted)' }}>State Fidelity ⟨ψ|ρ|ψ⟩</div>
                    <div style={{ fontSize: 17, color: 'var(--psi-accent-gold)' }}>
                      {metrics?.stateFidelity !== null && metrics?.stateFidelity !== undefined
                        ? `${(metrics.stateFidelity * 100).toFixed(2)}%`
                        : 'N/A (mid-meas)'}
                    </div>
                  </div>
                  <div className="psi-panel-elevated" style={{ padding: 10 }}>
                    <div style={{ fontSize: 10.5, color: 'var(--psi-text-muted)' }}>Density Purity Tr(ρ²)</div>
                    <div style={{ fontSize: 17 }}>{noisyResult.purity.toFixed(4)}</div>
                  </div>
                  <div className="psi-panel-elevated" style={{ padding: 10 }}>
                    <div style={{ fontSize: 10.5, color: 'var(--psi-text-muted)' }}>Total Variation Dist.</div>
                    <div style={{ fontSize: 17, color: 'var(--psi-accent-coral)' }}>
                      {metrics ? metrics.distCmp.tvd.toFixed(4) : '—'}
                    </div>
                  </div>
                  <div className="psi-panel-elevated" style={{ padding: 10 }}>
                    <div style={{ fontSize: 10.5, color: 'var(--psi-text-muted)' }}>Trace / Hermiticity</div>
                    <div style={{ fontSize: 13, color: 'var(--psi-accent-sage)' }}>
                      Tr={noisyResult.trace.toFixed(6)} · ΔH={noisyResult.hermError.toExponential(1)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Noisy Bloch Spheres (first 2 qubits) */}
            <div className="psi-panel">
              <div className="psi-panel-header">
                <span style={{ fontSize: 13, fontWeight: 500 }}>Noisy Reduced Bloch Vectors (Shrinking under Decoherence)</span>
              </div>
              <div
                className="psi-panel-body"
                style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: 12 }}
              >
                {noisyResult.blochVectors.slice(0, 2).map((b, qi) => (
                  <BlochSphere3D
                    key={qi}
                    bloch={b}
                    label={`Noisy q[${qi}]`}
                    size={195}
                    reducedMotion={preferences.reducedMotion === 'reduce'}
                  />
                ))}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Repeated Trials Table */}
      {!tooManyQubits && (
        <div className="psi-panel">
          <div className="psi-panel-header">
            <span style={{ fontSize: 13, fontWeight: 500 }}>Repeated Seeded Noisy Trials</span>
            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
              <span>Trials:</span>
              <input
                type="number"
                className="psi-input font-mono"
                style={{ width: 62, padding: '3px 6px' }}
                min={1}
                max={20}
                value={trialCount}
                onChange={(e) => setTrialCount(Math.min(20, Math.max(1, Number(e.target.value) || 5)))}
              />
            </label>
          </div>
          <div className="psi-panel-body" style={{ overflowX: 'auto' }}>
            <table className="psi-table font-mono" style={{ fontSize: 12 }}>
              <thead>
                <tr>
                  <th>Trial</th>
                  <th>Seed</th>
                  <th>TVD vs Ideal Shots</th>
                  <th>Top Observed Counts</th>
                </tr>
              </thead>
              <tbody>
                {repeatedTrials.map((row) => {
                  const top = Object.entries(row.counts)
                    .sort((a, b) => b[1] - a[1])
                    .slice(0, 4)
                    .map(([k, v]) => `${k}: ${v}`)
                    .join(' · ');
                  return (
                    <tr key={row.trial}>
                      <td>#{row.trial}</td>
                      <td>{row.seed}</td>
                      <td>{row.tvdFromIdeal.toFixed(4)}</td>
                      <td>{top}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
