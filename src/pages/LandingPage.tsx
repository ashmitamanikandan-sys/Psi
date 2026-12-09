import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Play, RotateCcw, Sparkles } from 'lucide-react';
import { MathTex } from '../components/MathTex';
import { BlochSphere3D } from '../components/BlochSphere3D';
import { ProbabilityChart } from '../components/ProbabilityChart';
import { StateVector, simulateCircuit } from '../engine/statevector';
import { computeReducedSingleQubitDensity, countsToProbabilities } from '../engine/analysis';
import { QuantumCircuit } from '../engine/circuit';
import { formatComplex } from '../engine/complex';
import { usePsi } from '../context/PsiContext';

type ExperimentTab = 'double-slit' | 'superposition' | 'entanglement';

const WaveCanvasBackground: React.FC<{ reducedMotion: boolean }> = ({ reducedMotion }) => {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const systemReduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const isReduced = reducedMotion || systemReduced;

    let rafId = 0;
    let width = 0;
    let height = 0;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener('resize', resize);

    let t = 0;
    const draw = () => {
      ctx.clearRect(0, 0, width, height);

      // Draw subtle harmonic wavefunction superpositions (real & imaginary envelopes)
      const waves = [
        { amp: 28, freq: 0.011, speed: 0.018, color: 'rgba(241, 233, 216, 0.14)', phase: 0 },
        { amp: 20, freq: 0.017, speed: -0.014, color: 'rgba(212, 180, 117, 0.16)', phase: 1.4 },
        { amp: 14, freq: 0.025, speed: 0.022, color: 'rgba(123, 156, 181, 0.12)', phase: 2.7 },
      ];

      const cy = height * 0.56;
      for (const w of waves) {
        ctx.beginPath();
        for (let x = 0; x <= width; x += 6) {
          const env = Math.exp(-Math.pow((x - width * 0.5) / (width * 0.42), 2));
          const y =
            cy +
            env *
              (w.amp * Math.sin(x * w.freq + t * w.speed + w.phase) +
                (w.amp * 0.45) * Math.cos(x * w.freq * 1.618 - t * w.speed * 0.8));
          if (x === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        }
        ctx.strokeStyle = w.color;
        ctx.lineWidth = 1.15;
        ctx.stroke();
      }

      // Subtle interference nodes along center axis
      for (let i = 0; i < 36; i++) {
        const px = (width / 35) * i;
        const env = Math.exp(-Math.pow((px - width * 0.5) / (width * 0.36), 2));
        const val = 0.5 + 0.5 * Math.cos(i * 0.65 - t * 0.03);
        ctx.fillStyle = `rgba(212, 180, 117, ${(0.04 + 0.16 * val) * env})`;
        ctx.beginPath();
        ctx.arc(px, cy, 1.5 + val * 1.4, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!isReduced) {
        t += 1;
        rafId = requestAnimationFrame(draw);
      }
    };

    draw();

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener('resize', resize);
    };
  }, [reducedMotion]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      style={{
        position: 'absolute',
        inset: 0,
        width: '100%',
        height: '100%',
        pointerEvents: 'none',
      }}
    />
  );
};

export const LandingPage: React.FC = () => {
  const { preferences, setActiveModal } = usePsi();
  const reducedMotion = preferences.reducedMotion === 'reduce';

  const [activeExp, setActiveExp] = useState<ExperimentTab>('double-slit');

  // Interactive Hero Mini-Preview state
  const [previewGate, setPreviewGate] = useState<'bell' | 'ghz' | 'super'>('bell');
  const previewResult = useMemo(() => {
    const circ: QuantumCircuit =
      previewGate === 'bell'
        ? {
            id: 'prev_bell',
            name: 'Bell Preview',
            numQubits: 2,
            numClassicalBits: 2,
            operations: [
              { id: '1', gate: 'H', qubits: [0], column: 0 },
              { id: '2', gate: 'CX', qubits: [0, 1], column: 1 },
            ],
          }
        : previewGate === 'ghz'
          ? {
              id: 'prev_ghz',
              name: 'GHZ Preview',
              numQubits: 3,
              numClassicalBits: 3,
              operations: [
                { id: '1', gate: 'H', qubits: [0], column: 0 },
                { id: '2', gate: 'CX', qubits: [0, 1], column: 1 },
                { id: '3', gate: 'CX', qubits: [1, 2], column: 2 },
              ],
            }
          : {
              id: 'prev_super',
              name: 'Uniform Superposition',
              numQubits: 2,
              numClassicalBits: 2,
              operations: [
                { id: '1', gate: 'H', qubits: [0], column: 0 },
                { id: '2', gate: 'H', qubits: [1], column: 0 },
              ],
            };
    return simulateCircuit(circ, { shots: 1024, seed: 42 });
  }, [previewGate]);

  // Experiment A: Double-slit interference state
  const [slitSepUm, setSlitSepUm] = useState(40); // d in micrometers
  const [wavelengthNm, setWavelengthNm] = useState(550); // lambda in nm
  const [screenDistM, setScreenDistM] = useState(1.2); // L in meters
  const [twoSlits, setTwoSlits] = useState(true);
  const [whichPathDetector, setWhichPathDetector] = useState(false);

  const doubleSlitProfile = useMemo(() => {
    const slitWidthM = 8e-6; // a = 8 um
    const dM = slitSepUm * 1e-6;
    const lamM = wavelengthNm * 1e-9;
    const points: Array<{ xMm: number; intensity: number }> = [];
    const maxXMm = 35;
    const steps = 160;
    const visibility = twoSlits ? (whichPathDetector ? 0 : 1) : 0;

    for (let i = 0; i <= steps; i++) {
      const xMm = -maxXMm + (2 * maxXMm * i) / steps;
      const xM = xMm * 1e-3;
      const alpha = (Math.PI * slitWidthM * xM) / (lamM * screenDistM);
      const sinc = Math.abs(alpha) < 1e-7 ? 1 : Math.sin(alpha) / alpha;
      const envelope = sinc * sinc;
      let intensity: number;
      if (!twoSlits) {
        intensity = envelope;
      } else {
        const delta = (Math.PI * dM * xM) / (lamM * screenDistM);
        intensity = envelope * 0.5 * (1 + visibility * Math.cos(2 * delta));
      }
      points.push({ xMm, intensity });
    }
    return points;
  }, [slitSepUm, wavelengthNm, screenDistM, twoSlits, whichPathDetector]);

  // Experiment B: Quantum Superposition
  const [theta, setTheta] = useState(Math.PI / 2);
  const [phi, setPhi] = useState(0);
  const superpositionState = useMemo(() => {
    const circ: QuantumCircuit = {
      id: 'exp_super',
      name: 'Single Qubit',
      numQubits: 1,
      numClassicalBits: 1,
      operations: [{ id: 'u3', gate: 'U3', qubits: [0], params: [theta, phi, 0], column: 0 }],
    };
    const res = simulateCircuit(circ, { shots: 1024, seed: 7 });
    const sv = new StateVector(1, res.finalState);
    const bloch = computeReducedSingleQubitDensity(sv.data, 1, 0);
    return { res, sv, bloch };
  }, [theta, phi]);

  const applyPresetSuperposition = (preset: '0' | '1' | 'plus' | 'minus' | 'plusI') => {
    if (preset === '0') {
      setTheta(0);
      setPhi(0);
    } else if (preset === '1') {
      setTheta(Math.PI);
      setPhi(0);
    } else if (preset === 'plus') {
      setTheta(Math.PI / 2);
      setPhi(0);
    } else if (preset === 'minus') {
      setTheta(Math.PI / 2);
      setPhi(Math.PI);
    } else {
      setTheta(Math.PI / 2);
      setPhi(Math.PI / 2);
    }
  };

  // Experiment C: Quantum Entanglement
  const [entMode, setEntMode] = useState<'bell' | 'separable'>('bell');
  const [entStep, setEntStep] = useState<0 | 1 | 2>(2); // 0: |00>, 1: H on q0, 2: CX (or H on q1)
  const [entSeed, setEntSeed] = useState(101);
  const [singleShotOutcome, setSingleShotOutcome] = useState<string | null>(null);

  const entanglementData = useMemo(() => {
    const ops: QuantumCircuit['operations'][number][] = [];
    if (entStep >= 1) {
      ops.push({ id: 'h0', gate: 'H', qubits: [0], column: 0 });
    }
    if (entStep >= 2) {
      if (entMode === 'bell') {
        ops.push({ id: 'cx', gate: 'CX', qubits: [0, 1], column: 1 });
      } else {
        ops.push({ id: 'h1', gate: 'H', qubits: [1], column: 1 });
      }
    }
    const circ: QuantumCircuit = {
      id: 'exp_ent',
      name: entMode === 'bell' ? 'Bell State' : 'Separable Superposition',
      numQubits: 2,
      numClassicalBits: 2,
      operations: ops,
    };
    const res = simulateCircuit(circ, { shots: 512, seed: entSeed });
    const b0 = computeReducedSingleQubitDensity(res.finalState, 2, 0);
    const b1 = computeReducedSingleQubitDensity(res.finalState, 2, 1);
    const probs = countsToProbabilities(res.counts);
    return { circ, res, b0, b1, probs };
  }, [entMode, entStep, entSeed]);

  const triggerSingleShot = () => {
    const nextSeed = entSeed + 1;
    setEntSeed(nextSeed);
    const r = simulateCircuit(entanglementData.circ, { shots: 1, seed: nextSeed });
    const key = Object.keys(r.counts)[0] ?? '00';
    setSingleShotOutcome(key);
  };

  return (
    <div style={{ minHeight: '100vh', background: 'var(--psi-bg-primary)', color: 'var(--psi-text-primary)' }}>
      {/* Top minimal navigation bar */}
      <header
        style={{
          borderBottom: '1px solid var(--psi-border)',
          padding: '14px 24px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '12px 18px',
          background: 'var(--psi-bg-secondary)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 14 }}>
          <span className="font-serif" style={{ fontSize: 30, lineHeight: 1, color: 'var(--psi-text-primary)' }}>
            ψ
          </span>
          <span style={{ fontSize: 12, letterSpacing: '0.12em', textTransform: 'uppercase', color: 'var(--psi-text-muted)' }}>
            Psi Quantum Environment
          </span>
        </div>

        <nav style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 14 }}>
          <Link to="/academy" style={{ color: 'var(--psi-text-secondary)', textDecoration: 'none', fontSize: 13 }}>
            Academy
          </Link>
          <Link to="/lab" style={{ color: 'var(--psi-text-secondary)', textDecoration: 'none', fontSize: 13 }}>
            Experiments
          </Link>
          <a
            href="https://github.com/ashmitamanikandan-sys/psi"
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--psi-text-secondary)', textDecoration: 'none', fontSize: 13 }}
          >
            GitHub
          </a>
          <button
            type="button"
            className="psi-btn psi-btn-ghost psi-btn-sm"
            onClick={() => setActiveModal('docs')}
          >
            Docs
          </button>
          <Link to="/composer" className="psi-btn psi-btn-primary psi-btn-sm" style={{ textDecoration: 'none' }}>
            Enter Laboratory <ArrowRight size={14} />
          </Link>
        </nav>
      </header>

      {/* Hero Section */}
      <section
        style={{
          position: 'relative',
          borderBottom: '1px solid var(--psi-border)',
          padding: '72px 32px 64px',
          overflow: 'hidden',
        }}
      >
        <WaveCanvasBackground reducedMotion={reducedMotion} />

        <div
          style={{
            position: 'relative',
            zIndex: 1,
            maxWidth: 1200,
            margin: '0 auto',
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))',
            gap: 44,
            alignItems: 'center',
          }}
        >
          <div>
            <div
              className="font-serif"
              style={{
                fontSize: 64,
                lineHeight: 0.9,
                color: 'var(--psi-accent-gold)',
                marginBottom: 16,
              }}
              aria-hidden="true"
            >
              ψ
            </div>
            <h1 className="font-serif" style={{ fontSize: 48, lineHeight: 1.08, marginBottom: 14 }}>
              The science of possibility.
            </h1>
            <p
              className="font-mono"
              style={{
                fontSize: 13,
                letterSpacing: '0.1em',
                textTransform: 'uppercase',
                color: 'var(--psi-accent-gold)',
                margin: '0 0 18px',
              }}
            >
              Construct. Observe. Understand.
            </p>
            <p style={{ fontSize: 15, color: 'var(--psi-text-secondary)', maxWidth: 520, margin: '0 0 28px' }}>
              Psi is an open-source, locally executed quantum computing laboratory. Build circuits up to 12 qubits, inspect quantum states in three dimensions, write OpenQASM 2.0, simulate realistic noise channels, and learn quantum mechanics from first principles.
            </p>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12 }}>
              <Link to="/composer" className="psi-btn psi-btn-primary" style={{ textDecoration: 'none', padding: '10px 20px' }}>
                Enter the Laboratory <ArrowRight size={15} />
              </Link>
              <Link to="/academy" className="psi-btn" style={{ textDecoration: 'none', padding: '10px 18px' }}>
                Start Quantum Academy
              </Link>
            </div>
          </div>

          {/* Live Interactive Simulator Preview */}
          <div className="psi-panel" style={{ background: 'rgba(25, 25, 24, 0.94)' }}>
            <div className="psi-panel-header">
              <div>
                <div style={{ fontSize: 12, color: 'var(--psi-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                  Live Local State-Vector Preview
                </div>
                <div className="font-serif" style={{ fontSize: 19 }}>
                  Real-Time Quantum Execution
                </div>
              </div>
              <div className="psi-segmented">
                <button
                  type="button"
                  className={previewGate === 'bell' ? 'active' : ''}
                  onClick={() => setPreviewGate('bell')}
                >
                  Bell |Φ⁺⟩
                </button>
                <button
                  type="button"
                  className={previewGate === 'super' ? 'active' : ''}
                  onClick={() => setPreviewGate('super')}
                >
                  H⊗H
                </button>
                <button
                  type="button"
                  className={previewGate === 'ghz' ? 'active' : ''}
                  onClick={() => setPreviewGate('ghz')}
                >
                  3q GHZ
                </button>
              </div>
            </div>
            <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              <ProbabilityChart
                data={Array.from(previewResult.exactProbabilities ?? []).map((p, idx) => ({
                  label: idx.toString(2).padStart(previewResult.numQubits, '0'),
                  ideal: p,
                  count: previewResult.counts[idx.toString(2).padStart(previewResult.numQubits, '0')] ?? 0,
                }))}
                height={155}
              />
              <div
                className="font-mono"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: 11.5,
                  color: 'var(--psi-text-muted)',
                }}
              >
                <span>Local float64 statevector · 1,024 shots</span>
                <span>{previewResult.executionTimeMs.toFixed(2)} ms</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Three Interactive Experiments Section */}
      <section style={{ maxWidth: 1200, margin: '0 auto', padding: '56px 32px' }}>
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'flex-end',
            gap: 16,
            marginBottom: 24,
          }}
        >
          <div>
            <div style={{ fontSize: 11.5, letterSpacing: '0.1em', textTransform: 'uppercase', color: 'var(--psi-accent-gold)', marginBottom: 6 }}>
              Interactive Investigations
            </div>
            <h2 className="font-serif" style={{ fontSize: 32 }}>
              Three Foundational Quantum Phenomena
            </h2>
          </div>

          <div className="psi-segmented" role="tablist" aria-label="Interactive landing experiments">
            <button
              type="button"
              role="tab"
              aria-selected={activeExp === 'double-slit'}
              className={activeExp === 'double-slit' ? 'active' : ''}
              onClick={() => setActiveExp('double-slit')}
            >
              A. Double-Slit Interference
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeExp === 'superposition'}
              className={activeExp === 'superposition' ? 'active' : ''}
              onClick={() => setActiveExp('superposition')}
            >
              B. Quantum Superposition
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeExp === 'entanglement'}
              className={activeExp === 'entanglement' ? 'active' : ''}
              onClick={() => setActiveExp('entanglement')}
            >
              C. Quantum Entanglement
            </button>
          </div>
        </div>

        {/* Experiment A: Double-slit */}
        {activeExp === 'double-slit' && (
          <div className="psi-panel psi-fade-in">
            <div className="psi-panel-header">
              <div>
                <h3 className="font-serif" style={{ fontSize: 22 }}>
                  Experiment A — Double-Slit Wave Interference &amp; Complementarity
                </h3>
                <span style={{ fontSize: 12.5, color: 'var(--psi-text-secondary)' }}>
                  Explore how path indistinguishability creates interference fringes and how which-path measurement destroys them.
                </span>
              </div>
              <MathTex math="I(x) = I_0\,\operatorname{sinc}^2\!\left(\frac{\pi a x}{\lambda L}\right)\left[1 + V\cos\!\left(\frac{2\pi d x}{\lambda L}\right)\right]" />
            </div>

            <div
              className="psi-panel-body"
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(290px, 1fr))', gap: 24 }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span>Slit separation (d)</span>
                    <span className="font-mono">{slitSepUm} μm</span>
                  </div>
                  <input
                    type="range"
                    className="psi-range"
                    min={15}
                    max={90}
                    value={slitSepUm}
                    onChange={(e) => setSlitSepUm(Number(e.target.value))}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span>Wavelength (λ)</span>
                    <span className="font-mono">{wavelengthNm} nm</span>
                  </div>
                  <input
                    type="range"
                    className="psi-range"
                    min={380}
                    max={750}
                    value={wavelengthNm}
                    onChange={(e) => setWavelengthNm(Number(e.target.value))}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span>Screen distance (L)</span>
                    <span className="font-mono">{screenDistM.toFixed(2)} m</span>
                  </div>
                  <input
                    type="range"
                    className="psi-range"
                    min={0.5}
                    max={2.5}
                    step={0.05}
                    value={screenDistM}
                    onChange={(e) => setScreenDistM(Number(e.target.value))}
                  />
                </label>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                  <div className="psi-segmented">
                    <button
                      type="button"
                      className={!twoSlits ? 'active' : ''}
                      onClick={() => setTwoSlits(false)}
                    >
                      1 Slit
                    </button>
                    <button
                      type="button"
                      className={twoSlits ? 'active' : ''}
                      onClick={() => setTwoSlits(true)}
                    >
                      2 Slits
                    </button>
                  </div>

                  <button
                    type="button"
                    className={`psi-btn psi-btn-sm ${whichPathDetector ? 'psi-btn-primary' : ''}`}
                    disabled={!twoSlits}
                    onClick={() => setWhichPathDetector((v) => !v)}
                  >
                    Which-Path Detector: {whichPathDetector ? 'ON (V = 0)' : 'OFF (V = 1)'}
                  </button>
                </div>

                <div
                  style={{
                    fontSize: 12,
                    color: 'var(--psi-text-muted)',
                    borderLeft: '2px solid var(--psi-border)',
                    paddingLeft: 10,
                  }}
                >
                  Model note: Uses the documented Fraunhofer far-field optical wave approximation with slit width a = 8 μm. When the which-path detector is active, path distinguishability sets fringe visibility V = 0, eliminating interference while keeping the single-slit diffraction envelope.
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                {/* Simulated detector screen strip */}
                <div>
                  <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', marginBottom: 6 }}>
                    Simulated Detection Screen Intensity
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: `repeat(${doubleSlitProfile.length}, 1fr)`,
                      height: 46,
                      border: '1px solid var(--psi-border)',
                      borderRadius: 3,
                      overflow: 'hidden',
                    }}
                  >
                    {doubleSlitProfile.map((pt, i) => (
                      <div
                        key={i}
                        style={{
                          background: `rgba(241, 233, 216, ${Math.min(1, pt.intensity).toFixed(3)})`,
                        }}
                      />
                    ))}
                  </div>
                </div>

                {/* SVG intensity curve */}
                <svg
                  viewBox="0 0 480 180"
                  style={{
                    width: '100%',
                    height: 185,
                    border: '1px solid var(--psi-border)',
                    background: 'var(--psi-bg-primary)',
                    borderRadius: 3,
                  }}
                  aria-label="Double-slit intensity distribution curve"
                >
                  <line x1={20} y1={155} x2={460} y2={155} stroke="#3B3935" />
                  <line x1={240} y1={16} x2={240} y2={155} stroke="#3B3935" strokeDasharray="3 3" />
                  <path
                    d={doubleSlitProfile
                      .map((pt, i) => {
                        const x = 20 + (i / (doubleSlitProfile.length - 1)) * 440;
                        const y = 155 - pt.intensity * 130;
                        return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                      })
                      .join(' ')}
                    fill="none"
                    stroke="#D4B475"
                    strokeWidth={2}
                  />
                  <text x={24} y={170} fill="#AAA69D" fontSize={10} fontFamily="JetBrains Mono, monospace">
                    -35 mm
                  </text>
                  <text x={233} y={170} fill="#AAA69D" fontSize={10} fontFamily="JetBrains Mono, monospace">
                    0
                  </text>
                  <text x={422} y={170} fill="#AAA69D" fontSize={10} fontFamily="JetBrains Mono, monospace">
                    +35 mm
                  </text>
                </svg>
              </div>
            </div>
          </div>
        )}

        {/* Experiment B: Quantum Superposition */}
        {activeExp === 'superposition' && (
          <div className="psi-panel psi-fade-in">
            <div className="psi-panel-header">
              <div>
                <h3 className="font-serif" style={{ fontSize: 22 }}>
                  Experiment B — Single-Qubit Superposition &amp; Phase
                </h3>
                <span style={{ fontSize: 12.5, color: 'var(--psi-text-secondary)' }}>
                  Rotate a real qubit state across the Bloch sphere and observe amplitudes, relative phase, and Born probabilities.
                </span>
              </div>
              <MathTex math="|\psi\rangle = \cos(\theta/2)|0\rangle + e^{i\phi}\sin(\theta/2)|1\rangle" />
            </div>

            <div
              className="psi-panel-body"
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 24, alignItems: 'start' }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span>Polar angle θ (probability balance)</span>
                    <span className="font-mono">{(theta / Math.PI).toFixed(2)}π rad</span>
                  </div>
                  <input
                    type="range"
                    className="psi-range"
                    min={0}
                    max={Math.PI}
                    step={0.02}
                    value={theta}
                    onChange={(e) => setTheta(Number(e.target.value))}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5 }}>
                    <span>Azimuthal relative phase φ</span>
                    <span className="font-mono">{(phi / Math.PI).toFixed(2)}π rad</span>
                  </div>
                  <input
                    type="range"
                    className="psi-range"
                    min={0}
                    max={2 * Math.PI}
                    step={0.02}
                    value={phi}
                    onChange={(e) => setPhi(Number(e.target.value))}
                  />
                </label>

                <div>
                  <div style={{ fontSize: 12, color: 'var(--psi-text-muted)', marginBottom: 8 }}>
                    Quick Basis &amp; Gate Presets
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                    <button type="button" className="psi-btn psi-btn-sm" onClick={() => applyPresetSuperposition('0')}>
                      Reset |0⟩
                    </button>
                    <button type="button" className="psi-btn psi-btn-sm" onClick={() => applyPresetSuperposition('plus')}>
                      H |0⟩ = |+⟩
                    </button>
                    <button type="button" className="psi-btn psi-btn-sm" onClick={() => applyPresetSuperposition('1')}>
                      X |0⟩ = |1⟩
                    </button>
                    <button type="button" className="psi-btn psi-btn-sm" onClick={() => applyPresetSuperposition('minus')}>
                      Z |+⟩ = |−⟩
                    </button>
                    <button type="button" className="psi-btn psi-btn-sm" onClick={() => applyPresetSuperposition('plusI')}>
                      S |+⟩ = |+i⟩
                    </button>
                  </div>
                </div>

                <div className="psi-panel-elevated" style={{ padding: 12 }}>
                  <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', marginBottom: 6 }}>
                    Exact Complex Amplitudes
                  </div>
                  <div className="font-mono" style={{ fontSize: 12.5, display: 'flex', flexDirection: 'column', gap: 4 }}>
                    <span>α (|0⟩): {formatComplex(superpositionState.sv.getAmplitude(0), 4)}</span>
                    <span>β (|1⟩): {formatComplex(superpositionState.sv.getAmplitude(1), 4)}</span>
                    <span style={{ color: 'var(--psi-accent-gold)' }}>
                      Relative phase arg(β) − arg(α): {(phi % (2 * Math.PI)).toFixed(3)} rad
                    </span>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'center' }}>
                <BlochSphere3D bloch={superpositionState.bloch} label="q₀" size={235} reducedMotion={reducedMotion} />
              </div>

              <div>
                <ProbabilityChart
                  title="Measurement Distribution (1,024 shots)"
                  data={[
                    {
                      label: '0',
                      ideal: superpositionState.res.exactProbabilities![0],
                      count: superpositionState.res.counts['0'] ?? 0,
                    },
                    {
                      label: '1',
                      ideal: superpositionState.res.exactProbabilities![1],
                      count: superpositionState.res.counts['1'] ?? 0,
                    },
                  ]}
                  height={210}
                />
              </div>
            </div>
          </div>
        )}

        {/* Experiment C: Quantum Entanglement */}
        {activeExp === 'entanglement' && (
          <div className="psi-panel psi-fade-in">
            <div className="psi-panel-header">
              <div>
                <h3 className="font-serif" style={{ fontSize: 22 }}>
                  Experiment C — Bell Entanglement vs. Separable Superposition
                </h3>
                <span style={{ fontSize: 12.5, color: 'var(--psi-text-secondary)' }}>
                  Construct a Bell pair step-by-step and compare correlated outcomes against two independent qubits.
                </span>
              </div>
              <MathTex math="|\Phi^+\rangle = \frac{|00\rangle + |11\rangle}{\sqrt{2}}" />
            </div>

            <div
              className="psi-panel-body"
              style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 24 }}
            >
              <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  <span style={{ fontSize: 12, color: 'var(--psi-text-muted)' }}>State Preparation Mode</span>
                  <div className="psi-segmented">
                    <button
                      type="button"
                      className={entMode === 'bell' ? 'active' : ''}
                      onClick={() => {
                        setEntMode('bell');
                        setEntStep(2);
                      }}
                    >
                      Entangled (H + CX)
                    </button>
                    <button
                      type="button"
                      className={entMode === 'separable' ? 'active' : ''}
                      onClick={() => {
                        setEntMode('separable');
                        setEntStep(2);
                      }}
                    >
                      Separable (H ⊗ H)
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                  <button
                    type="button"
                    className={`psi-btn psi-btn-sm ${entStep === 0 ? 'psi-btn-primary' : ''}`}
                    onClick={() => setEntStep(0)}
                  >
                    1. Reset |00⟩
                  </button>
                  <button
                    type="button"
                    className={`psi-btn psi-btn-sm ${entStep === 1 ? 'psi-btn-primary' : ''}`}
                    onClick={() => setEntStep(1)}
                  >
                    2. Apply H on q₀
                  </button>
                  <button
                    type="button"
                    className={`psi-btn psi-btn-sm ${entStep === 2 ? 'psi-btn-primary' : ''}`}
                    onClick={() => setEntStep(2)}
                  >
                    3. {entMode === 'bell' ? 'Apply CX(q₀ → q₁)' : 'Apply H on q₁'}
                  </button>
                </div>

                <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                  <button type="button" className="psi-btn psi-btn-primary psi-btn-sm" onClick={triggerSingleShot}>
                    <Sparkles size={13} /> Measure 1 Shot
                  </button>
                  <button
                    type="button"
                    className="psi-btn psi-btn-sm"
                    onClick={() => setEntSeed((s) => s + 7)}
                  >
                    <Play size={13} /> Re-sample 512 Shots
                  </button>
                  <button
                    type="button"
                    className="psi-btn psi-btn-ghost psi-btn-sm"
                    onClick={() => {
                      setEntStep(0);
                      setSingleShotOutcome(null);
                    }}
                  >
                    <RotateCcw size={13} />
                  </button>
                </div>

                {singleShotOutcome && (
                  <div className="psi-panel-elevated font-mono" style={{ padding: 10, fontSize: 12.5 }}>
                    Single-shot outcome: <strong style={{ color: 'var(--psi-accent-gold)' }}>|{singleShotOutcome}⟩</strong>{' '}
                    (q₀={singleShotOutcome[0]}, q₁={singleShotOutcome[1]})
                  </div>
                )}

                <div className="psi-panel-elevated" style={{ padding: 12, fontSize: 12.5 }}>
                  <div>
                    Reduced qubit purity: q₀ = <strong className="font-mono">{entanglementData.b0.purity.toFixed(2)}</strong>, q₁ ={' '}
                    <strong className="font-mono">{entanglementData.b1.purity.toFixed(2)}</strong>
                  </div>
                  <p style={{ margin: '6px 0 0', color: 'var(--psi-text-muted)', fontSize: 12 }}>
                    Note: Entanglement yields perfect correlation between measurement outcomes (00 or 11), yet each local qubit remains completely random (50/50) on its own — it does not allow faster-than-light communication.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <ProbabilityChart
                  title="Joint Outcome Distribution (512 shots)"
                  showCounts
                  data={['00', '01', '10', '11'].map((bits, idx) => ({
                    label: bits,
                    ideal: entanglementData.res.exactProbabilities![idx],
                    count: entanglementData.res.counts[bits] ?? 0,
                  }))}
                  height={215}
                />
              </div>
            </div>
          </div>
        )}
      </section>

      {/* Minimal Scientific Footer */}
      <footer
        style={{
          borderTop: '1px solid var(--psi-border)',
          padding: '24px 32px',
          background: 'var(--psi-bg-secondary)',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 14,
          fontSize: 12.5,
          color: 'var(--psi-text-muted)',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span className="font-serif" style={{ fontSize: 20, color: 'var(--psi-text-primary)' }}>
            ψ
          </span>
          <span>Psi — Open-source local quantum computing simulator.</span>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <button
            type="button"
            className="psi-btn psi-btn-ghost psi-btn-sm"
            onClick={() => setActiveModal('docs')}
          >
            Documentation
          </button>
          <a
            href="https://github.com/ashmitamanikandan-sys/psi"
            target="_blank"
            rel="noreferrer"
            style={{ color: 'var(--psi-text-secondary)', textDecoration: 'none' }}
          >
            GitHub
          </a>
          <span>MIT Licence</span>
        </div>
      </footer>
    </div>
  );
};
