import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, Play } from 'lucide-react';
import { LAB_EXPERIMENTS } from '../data/labExperiments';
import { usePsi } from '../context/PsiContext';
import { simulateCircuit } from '../engine/statevector';
import { computeAllBlochVectors } from '../engine/analysis';
import { MathTex } from '../components/MathTex';
import { CircuitDiagramSvg } from '../components/CircuitDiagramSvg';
import { ProbabilityChart } from '../components/ProbabilityChart';

export const LabPage: React.FC = () => {
  const navigate = useNavigate();
  const { setCircuit, preferences } = usePsi();
  const [selectedId, setSelectedId] = useState(LAB_EXPERIMENTS[0].id);
  const activeExp = useMemo(
    () => LAB_EXPERIMENTS.find((e) => e.id === selectedId) ?? LAB_EXPERIMENTS[0],
    [selectedId]
  );

  const [paramVal, setParamVal] = useState<string>(activeExp.param?.defaultValue ?? '');
  const [seed, setSeed] = useState<string>('42');
  const [shots, setShots] = useState<number>(preferences.defaultShots || 1024);

  useEffect(() => {
    setParamVal(activeExp.param?.defaultValue ?? '');
  }, [activeExp]);

  const circuit = useMemo(() => activeExp.buildCircuit(paramVal), [activeExp, paramVal]);

  const result = useMemo(
    () => simulateCircuit(circuit, { shots, seed }),
    [circuit, shots, seed]
  );

  const bloch = useMemo(
    () => computeAllBlochVectors(result.finalState, result.numQubits),
    [result]
  );

  const chartData = useMemo(() => {
    const entries = Object.entries(result.counts)
      .sort((a, b) => a[0].localeCompare(b[0]))
      .slice(0, 16)
      .map(([label, count]) => ({
        label,
        ideal: count / Math.max(1, result.shots),
        count,
      }));
    return entries;
  }, [result]);

  const handleOpenInComposer = () => {
    setCircuit(circuit, true);
    navigate('/composer');
  };

  return (
    <div className="psi-split-sidebar">
      {/* Experiment Catalog Sidebar */}
      <div className="psi-panel">
        <div className="psi-panel-header">
          <span style={{ fontSize: 13, fontWeight: 500 }}>12 Curated Experiments</span>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {LAB_EXPERIMENTS.map((exp) => {
            const active = exp.id === activeExp.id;
            return (
              <button
                key={exp.id}
                type="button"
                onClick={() => setSelectedId(exp.id)}
                style={{
                  textAlign: 'left',
                  padding: '10px 14px',
                  border: 'none',
                  borderBottom: '1px solid var(--psi-border)',
                  borderLeft: active ? '2px solid var(--psi-accent-gold)' : '2px solid transparent',
                  background: active ? 'var(--psi-bg-elevated)' : 'transparent',
                  color: active ? 'var(--psi-text-primary)' : 'var(--psi-text-secondary)',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                <span className="font-mono" style={{ fontSize: 10.5, color: 'var(--psi-text-muted)' }}>
                  {String(exp.number).padStart(2, '0')} · {exp.category}
                </span>
                <span style={{ fontSize: 13, fontWeight: active ? 500 : 400 }}>{exp.title}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Experiment Bench */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
        <div className="psi-panel">
          <div className="psi-panel-header">
            <div>
              <div className="font-mono" style={{ fontSize: 11, color: 'var(--psi-accent-gold)', textTransform: 'uppercase' }}>
                Experiment {String(activeExp.number).padStart(2, '0')} · {activeExp.category}
              </div>
              <h1 className="font-serif" style={{ fontSize: 28 }}>
                {activeExp.title}
              </h1>
            </div>
            <button type="button" className="psi-btn psi-btn-primary psi-btn-sm" onClick={handleOpenInComposer}>
              Edit in Composer <ArrowUpRight size={14} />
            </button>
          </div>

          <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
                Scientific Objective
              </div>
              <p style={{ margin: 0, fontSize: 14 }}>{activeExp.objective}</p>
            </div>

            <div>
              <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 4 }}>
                Accessible Explanation
              </div>
              <p style={{ margin: 0, color: 'var(--psi-text-secondary)' }}>{activeExp.accessibleExplanation}</p>
            </div>

            <div className="psi-panel-elevated" style={{ padding: '12px 16px', overflowX: 'auto' }}>
              <div style={{ fontSize: 11, color: 'var(--psi-text-muted)', marginBottom: 6 }}>Mathematical Formulation</div>
              <MathTex math={activeExp.mathLatex} display />
            </div>
          </div>
        </div>

        {/* Interactive Parameter & Execution Controls */}
        <div
          className="psi-panel"
          style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
            {activeExp.param && (
              <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, fontSize: 12.5 }}>
                <span style={{ color: 'var(--psi-text-secondary)' }}>{activeExp.param.label}:</span>
                <select
                  className="psi-select"
                  value={paramVal}
                  onChange={(e) => setParamVal(e.target.value)}
                >
                  {activeExp.param.options.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </select>
              </label>
            )}

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
              <span style={{ color: 'var(--psi-text-muted)' }}>Shots:</span>
              <input
                type="number"
                className="psi-input font-mono"
                style={{ width: 84, padding: '4px 8px' }}
                min={1}
                max={50000}
                value={shots}
                onChange={(e) => setShots(Math.min(50000, Math.max(1, Number(e.target.value) || 1024)))}
              />
            </label>

            <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12.5 }}>
              <span style={{ color: 'var(--psi-text-muted)' }}>Seed:</span>
              <input
                type="text"
                className="psi-input font-mono"
                style={{ width: 84, padding: '4px 8px' }}
                value={seed}
                onChange={(e) => setSeed(e.target.value)}
              />
            </label>
          </div>

          <button
            type="button"
            className="psi-btn psi-btn-sm"
            onClick={() => setSeed((s) => String((Number(s) || 42) + 1))}
          >
            <Play size={13} /> Resample Seed
          </button>
        </div>

        {/* Circuit & Simulated Output */}
        <div className="psi-panel">
          <div className="psi-panel-header">
            <span style={{ fontSize: 13, fontWeight: 500 }}>Circuit Structure</span>
            <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
              {circuit.numQubits} qubits · Depth {result.depth} · {result.executionTimeMs.toFixed(2)} ms
            </span>
          </div>
          <div className="psi-panel-body">
            <CircuitDiagramSvg circuit={circuit} />
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: 16 }}>
          <div className="psi-panel">
            <div className="psi-panel-header">
              <span style={{ fontSize: 13, fontWeight: 500 }}>Simulated Measurement Results</span>
            </div>
            <div className="psi-panel-body">
              <ProbabilityChart data={chartData} showCounts height={200} />
            </div>
          </div>

          <div className="psi-panel">
            <div className="psi-panel-header">
              <span style={{ fontSize: 13, fontWeight: 500 }}>Theory vs. Interpretation</span>
            </div>
            <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12, fontSize: 13 }}>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--psi-accent-gold)', marginBottom: 3 }}>Expected Theoretical Behaviour</div>
                <div style={{ color: 'var(--psi-text-secondary)' }}>{activeExp.expectedTheory}</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--psi-accent-sage)', marginBottom: 3 }}>Interpretation of Simulated Data</div>
                <div style={{ color: 'var(--psi-text-secondary)' }}>{activeExp.interpretationGuide}</div>
              </div>
              <div>
                <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', marginBottom: 3 }}>Suggested Modifications</div>
                <ul style={{ margin: 0, paddingLeft: 18, color: 'var(--psi-text-secondary)' }}>
                  {activeExp.suggestedModifications.map((m, i) => (
                    <li key={i}>{m}</li>
                  ))}
                </ul>
              </div>
              <div className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
                Per-qubit purity:{' '}
                {bloch.map((b, qi) => `q[${qi}]=${b.purity.toFixed(2)}`).join(' · ')}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
