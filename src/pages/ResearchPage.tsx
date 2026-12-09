import React, { useMemo, useRef, useState } from 'react';
import { jsPDF } from 'jspdf';
import { Download, FileText, Play, Plus, Save, Trash2 } from 'lucide-react';
import { usePsi } from '../context/PsiContext';
import {
  MAX_NOISY_QUBITS,
  QuantumCircuit,
  computeCircuitDepth,
  createOperationId,
} from '../engine/circuit';
import {
  DEFAULT_IDEAL_NOISE_CONFIG,
  DensityMatrix,
  NoiseModelConfig,
  simulateNoisyCircuit,
} from '../engine/density';
import { simulateCircuit } from '../engine/statevector';
import { compareDistributions, countsToProbabilities, formatKetNotation } from '../engine/analysis';
import { parseOpenQASM, circuitToOpenQASM } from '../engine/qasm';
import { ExperimentSweepPoint, NotebookCell, SavedExperiment, SavedNotebook } from '../storage/db';
import { ProbabilityChart } from '../components/ProbabilityChart';
import { MathTex } from '../components/MathTex';

type ResearchTab = 'sweeps' | 'notebook' | 'benchmarks';
type SweepParam =
  | 'depolarizingProb'
  | 'amplitudeDamping'
  | 'phaseDamping'
  | 'bitFlipProb'
  | 'readoutError'
  | 'gateAngle'
  | 'shots';

interface BenchmarkRow {
  mode: 'Ideal (StateVector)' | 'Noisy (DensityMatrix)';
  qubits: number;
  gateCount: number;
  depth: number;
  execTimeMs: number;
  memoryKB: number;
  numericalError: number;
}

export const ResearchPage: React.FC = () => {
  const {
    circuit,
    preferences,
    experiments,
    saveExperimentRecord,
    deleteExperimentRecord,
    notebooks,
    saveNotebookRecord,
    deleteNotebookRecord,
  } = usePsi();

  const [tab, setTab] = useState<ResearchTab>('sweeps');

  // --- TAB 1: PARAMETER SWEEPS ---
  const [expTitle, setExpTitle] = useState(`${circuit.name} — Parameter Study`);
  const [expNotes, setExpNotes] = useState(
    'Investigating fidelity and total variation distance under controlled parameter variation.'
  );
  const [sweepParam, setSweepParam] = useState<SweepParam>('depolarizingProb');
  const [sweepMin, setSweepMin] = useState(0);
  const [sweepMax, setSweepMax] = useState(0.2);
  const [sweepSteps, setSweepSteps] = useState(9);
  const [sweepShots, setSweepShots] = useState(1024);
  const [sweepSeed, setSweepSeed] = useState('42');
  const [sweepResults, setSweepResults] = useState<ExperimentSweepPoint[]>([]);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const sweepSvgRef = useRef<SVGSVGElement>(null);

  const runParameterSweep = () => {
    const steps = Math.max(2, Math.min(25, Math.floor(sweepSteps)));
    const points: ExperimentSweepPoint[] = [];

    for (let i = 0; i < steps; i++) {
      const val = sweepMin + ((sweepMax - sweepMin) * i) / (steps - 1);
      let activeCircuit = circuit;
      let activeNoise: NoiseModelConfig = { ...preferences.noiseConfig, enabled: true };
      let activeShots = sweepShots;

      if (sweepParam === 'shots') {
        activeShots = Math.max(10, Math.round(val));
      } else if (sweepParam === 'gateAngle') {
        // Vary the first parameterized gate in circuit, or wrap circuit with RY(val) if none exists
        const idx = circuit.operations.findIndex((o) => o.params && o.params.length > 0);
        if (idx >= 0) {
          activeCircuit = {
            ...circuit,
            operations: circuit.operations.map((o, k) =>
              k === idx ? { ...o, params: [val, ...(o.params?.slice(1) ?? [])] } : o
            ),
          };
        } else {
          activeCircuit = {
            ...circuit,
            operations: [
              { id: 'sw_ry', gate: 'RY', qubits: [0], params: [val], column: 0 },
              ...circuit.operations.map((o) => ({ ...o, column: (o.column ?? 0) + 1 })),
            ],
          };
        }
      } else if (sweepParam === 'readoutError') {
        activeNoise = {
          ...DEFAULT_IDEAL_NOISE_CONFIG,
          enabled: true,
          readoutError0to1: val,
          readoutError1to0: val,
        };
      } else {
        activeNoise = {
          ...DEFAULT_IDEAL_NOISE_CONFIG,
          enabled: true,
          [sweepParam]: val,
        };
      }

      const ideal = simulateCircuit(activeCircuit, { shots: activeShots, seed: sweepSeed });
      const idealExact: Record<string, number> = {};
      if (ideal.exactProbabilities) {
        for (let k = 0; k < ideal.exactProbabilities.length; k++) {
          idealExact[k.toString(2).padStart(activeCircuit.numQubits, '0')] = ideal.exactProbabilities[k];
        }
      }

      let noisyProbs: Record<string, number> | undefined;
      let tvd: number | undefined;
      let fidelity: number | undefined;
      let purity: number | undefined;
      let execMs = ideal.executionTimeMs;

      if (activeCircuit.numQubits <= MAX_NOISY_QUBITS) {
        const noisy = simulateNoisyCircuit(activeCircuit, activeNoise, {
          shots: activeShots,
          seed: sweepSeed,
        });
        execMs += noisy.executionTimeMs;
        noisyProbs = countsToProbabilities(noisy.counts);
        const noisyExact: Record<string, number> = {};
        for (let k = 0; k < noisy.noisyReadoutProbabilities.length; k++) {
          noisyExact[k.toString(2).padStart(activeCircuit.numQubits, '0')] =
            noisy.noisyReadoutProbabilities[k];
        }
        tvd = compareDistributions(
          Object.keys(idealExact).length > 0 ? idealExact : countsToProbabilities(ideal.counts),
          noisyExact
        ).tvd;
        purity = noisy.purity;
        if (!ideal.hasMidCircuitMeasurement) {
          const dm = new DensityMatrix(activeCircuit.numQubits, noisy.densityMatrix);
          fidelity = dm.fidelityWithPureState(ideal.finalState);
        }
      }

      points.push({
        paramValue: val,
        idealProbs: Object.keys(idealExact).length > 0 ? idealExact : countsToProbabilities(ideal.counts),
        noisyProbs,
        tvd,
        fidelity,
        purity,
        execTimeMs: execMs,
      });
    }

    setSweepResults(points);
    setStatusMsg(`Executed ${points.length}-point parameter sweep locally.`);
  };

  const handleSaveExperiment = async () => {
    const now = Date.now();
    const record: SavedExperiment = {
      id: createOperationId('exp'),
      title: expTitle || 'Untitled Experiment',
      notes: expNotes,
      circuit,
      noiseConfig: preferences.noiseConfig,
      sweepParameter: sweepParam,
      sweepRange: [sweepMin, sweepMax, sweepSteps],
      shots: sweepShots,
      seed: sweepSeed,
      results: sweepResults,
      createdAt: now,
      updatedAt: now,
    };
    await saveExperimentRecord(record);
    setStatusMsg('Experiment configuration and sweep results saved locally.');
  };

  const exportCSV = () => {
    if (sweepResults.length === 0) return;
    const header = [
      sweepParam,
      'fidelity',
      'purity',
      'tvd',
      'ideal_p00_or_0',
      'noisy_shot_p00_or_0',
      'exec_ms',
    ];
    const rows = sweepResults.map((pt) => {
      const zeroKey = '0'.repeat(circuit.numQubits);
      return [
        pt.paramValue.toFixed(6),
        pt.fidelity !== undefined ? pt.fidelity.toFixed(6) : '',
        pt.purity !== undefined ? pt.purity.toFixed(6) : '',
        pt.tvd !== undefined ? pt.tvd.toFixed(6) : '',
        (pt.idealProbs[zeroKey] ?? 0).toFixed(6),
        pt.noisyProbs ? (pt.noisyProbs[zeroKey] ?? 0).toFixed(6) : '',
        pt.execTimeMs.toFixed(3),
      ].join(',');
    });
    const csv = [header.join(','), ...rows].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'psi-research-sweep.csv';
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportJSON = () => {
    const payload = {
      simulator: 'Psi (ψ) Quantum Computing Simulator',
      version: '0.1.0',
      exportedAt: new Date().toISOString(),
      title: expTitle,
      notes: expNotes,
      seed: sweepSeed,
      shots: sweepShots,
      sweepParameter: sweepParam,
      circuit,
      noiseConfig: preferences.noiseConfig,
      results: sweepResults,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'psi-research-experiment.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  const exportSVG = () => {
    if (!sweepSvgRef.current) return;
    const xml = new XMLSerializer().serializeToString(sweepSvgRef.current);
    const blob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'psi-research-plot.svg';
    a.click();
    URL.revokeObjectURL(url);
  };

  const renderSweepSvgToCanvasDataUrl = (): Promise<string | null> => {
    return new Promise((resolve) => {
      if (!sweepSvgRef.current) {
        resolve(null);
        return;
      }
      const xml = new XMLSerializer().serializeToString(sweepSvgRef.current);
      const svgBlob = new Blob([xml], { type: 'image/svg+xml;charset=utf-8' });
      const url = URL.createObjectURL(svgBlob);
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = 1120;
        canvas.height = 460;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#141413';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/png'));
        } else {
          resolve(null);
        }
        URL.revokeObjectURL(url);
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        resolve(null);
      };
      img.src = url;
    });
  };

  const exportPNG = async () => {
    const dataUrl = await renderSweepSvgToCanvasDataUrl();
    if (!dataUrl) return;
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = 'psi-research-plot.png';
    a.click();
  };

  const exportPDF = async () => {
    const doc = new jsPDF({ unit: 'pt', format: 'a4' });
    let y = 46;
    const margin = 44;

    doc.setFont('times', 'bold');
    doc.setFontSize(18);
    doc.text(`Psi Quantum Research Report: ${expTitle}`, margin, y);
    y += 22;

    doc.setFont('courier', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `Simulator: Psi v0.1.0 | Generated: ${new Date().toISOString()} | Seed: ${sweepSeed} | Shots: ${sweepShots}`,
      margin,
      y
    );
    y += 18;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(10.5);
    const noteLines = doc.splitTextToSize(`Research Notes: ${expNotes}`, 505);
    doc.text(noteLines, margin, y);
    y += noteLines.length * 14 + 10;

    doc.setFont('helvetica', 'bold');
    doc.text('Circuit Configuration', margin, y);
    y += 15;
    doc.setFont('courier', 'normal');
    doc.setFontSize(9.5);
    doc.text(
      `Name: ${circuit.name} | Qubits: ${circuit.numQubits} | Operations: ${circuit.operations.length} | Depth: ${computeCircuitDepth(circuit)}`,
      margin,
      y
    );
    y += 14;
    const qasmLines = doc.splitTextToSize(circuitToOpenQASM(circuit), 505).slice(0, 14);
    doc.text(qasmLines, margin, y);
    y += qasmLines.length * 11 + 12;

    const plotPng = await renderSweepSvgToCanvasDataUrl();
    if (plotPng && y < 560) {
      doc.addImage(plotPng, 'PNG', margin, y, 505, 205);
      y += 220;
    }

    if (sweepResults.length > 0) {
      if (y > 680) {
        doc.addPage();
        y = 46;
      }
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.text(`Parameter Sweep Data (${sweepParam})`, margin, y);
      y += 14;
      doc.setFont('courier', 'normal');
      doc.setFontSize(9);
      doc.text('Param        Fidelity    Purity      TVD         Exec(ms)', margin, y);
      y += 12;
      for (const row of sweepResults.slice(0, 18)) {
        const line = `${row.paramValue.toFixed(4).padEnd(13)}${(row.fidelity !== undefined ? row.fidelity.toFixed(4) : 'N/A').padEnd(12)}${(row.purity !== undefined ? row.purity.toFixed(4) : 'N/A').padEnd(12)}${(row.tvd !== undefined ? row.tvd.toFixed(4) : 'N/A').padEnd(12)}${row.execTimeMs.toFixed(2)}`;
        doc.text(line, margin, y);
        y += 11;
      }
    }

    if (y > 700) {
      doc.addPage();
      y = 46;
    }
    y += 12;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10);
    doc.text('Methodology & Limitations', margin, y);
    y += 13;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const meth = doc.splitTextToSize(
      'Ideal states are computed via double-precision (Float64) local state-vector simulation (max 12 qubits). Noisy simulations use synthetic Kraus-operator density matrices (max 6 qubits) and do not represent calibrated physical quantum hardware. Finite-shot histograms reflect seeded pseudo-random sampling and differ from exact theoretical probabilities by O(1/sqrt(shots)).',
      505
    );
    doc.text(meth, margin, y);

    doc.save('psi-research-report.pdf');
    setStatusMsg('Exported PDF scientific report.');
  };

  // --- TAB 2: QUANTUM NOTEBOOK ---
  const [nbTitle, setNbTitle] = useState('Quantum Interference & Decoherence Notes');
  const [cells, setCells] = useState<NotebookCell[]>([
    {
      id: 'cell_1',
      kind: 'markdown',
      content:
        'Objective: Verify phase-sensitive quantum interference ($H \\cdot Z \\cdot H|0\\rangle = |1\\rangle$) and document observed counts.',
    },
    {
      id: 'cell_2',
      kind: 'circuit',
      content: `OPENQASM 2.0;\ninclude "qelib1.inc";\nqreg q[1];\ncreg c[1];\nh q[0];\nz q[0];\nh q[0];\nmeasure q[0] -> c[0];`,
    },
  ]);

  const runNotebookCell = (cellId: string) => {
    setCells((prev) =>
      prev.map((c) => {
        if (c.id !== cellId || c.kind !== 'circuit') return c;
        const parsed = parseOpenQASM(c.content, 'Notebook Cell');
        if (!parsed.success || !parsed.circuit) {
          return { ...c, lastNote: `Parse error: ${parsed.errors[0]?.message ?? 'Invalid OpenQASM'}` };
        }
        const res = simulateCircuit(parsed.circuit, { shots: 1024, seed: 42 });
        const ket = formatKetNotation(res.finalState, res.numQubits);
        return {
          ...c,
          circuit: parsed.circuit,
          lastCounts: res.counts,
          lastNote: `${res.executionTimeMs.toFixed(2)} ms · ${ket}`,
        };
      })
    );
  };

  const handleSaveNotebook = async () => {
    const now = Date.now();
    const nb: SavedNotebook = {
      id: createOperationId('nb'),
      title: nbTitle || 'Untitled Notebook',
      cells,
      createdAt: now,
      updatedAt: now,
    };
    await saveNotebookRecord(nb);
    setStatusMsg('Quantum Notebook saved locally.');
  };

  // --- TAB 3: QUANTUM BENCHMARKS ---
  const [benchRows, setBenchRows] = useState<BenchmarkRow[]>([]);
  const [benchRunning, setBenchRunning] = useState(false);

  const runRealBenchmarks = () => {
    setBenchRunning(true);
    const rows: BenchmarkRow[] = [];

    // Benchmark ideal statevector for 2, 4, 6, 8, 10, 12 qubits
    for (const n of [2, 4, 6, 8, 10, 12]) {
      const ops: QuantumCircuit['operations'][number][] = [
        { id: 'bh0', gate: 'H', qubits: [0], column: 0 },
      ];
      for (let q = 0; q < n - 1; q++) {
        ops.push({ id: `bcx${q}`, gate: 'CX', qubits: [q, q + 1], column: q + 1 });
      }
      for (let q = 0; q < n; q++) {
        ops.push({ id: `bry${q}`, gate: 'RY', qubits: [q], params: [0.4], column: n });
      }
      const circ: QuantumCircuit = {
        id: `bench_${n}`,
        name: `GHZ+Rot ${n}q`,
        numQubits: n,
        numClassicalBits: n,
        operations: ops,
      };
      const res = simulateCircuit(circ, { shots: 512, seed: 42 });
      rows.push({
        mode: 'Ideal (StateVector)',
        qubits: n,
        gateCount: res.gateCount,
        depth: res.depth,
        execTimeMs: res.executionTimeMs,
        memoryKB: ((1 << n) * 16) / 1024,
        numericalError: res.normError,
      });
    }

    // Benchmark noisy density matrix for 2, 4, 6 qubits
    for (const n of [2, 4, 6]) {
      const ops: QuantumCircuit['operations'][number][] = [
        { id: 'nh0', gate: 'H', qubits: [0], column: 0 },
      ];
      for (let q = 0; q < n - 1; q++) {
        ops.push({ id: `ncx${q}`, gate: 'CX', qubits: [q, q + 1], column: q + 1 });
      }
      const circ: QuantumCircuit = {
        id: `nbench_${n}`,
        name: `Noisy GHZ ${n}q`,
        numQubits: n,
        numClassicalBits: n,
        operations: ops,
      };
      const res = simulateNoisyCircuit(
        circ,
        { ...DEFAULT_IDEAL_NOISE_CONFIG, enabled: true, depolarizingProb: 0.02 },
        { shots: 512, seed: 42 }
      );
      rows.push({
        mode: 'Noisy (DensityMatrix)',
        qubits: n,
        gateCount: ops.length,
        depth: res.depth,
        execTimeMs: res.executionTimeMs,
        memoryKB: ((1 << (2 * n)) * 16) / 1024,
        numericalError: Math.abs(1 - res.trace),
      });
    }

    setBenchRows(rows);
    setBenchRunning(false);
  };

  const renderMarkdownWithInlineMath = (text: string) => {
    const parts = text.split(/(\$[^$]+\$)/g);
    return parts.map((p, idx) =>
      p.startsWith('$') && p.endsWith('$') && p.length > 2 ? (
        <MathTex key={idx} math={p.slice(1, -1)} />
      ) : (
        <span key={idx}>{p}</span>
      )
    );
  };

  const zeroKey = useMemo(() => '0'.repeat(circuit.numQubits), [circuit.numQubits]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      <div
        className="psi-panel"
        style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}
      >
        <div>
          <h1 className="font-serif" style={{ fontSize: 24 }}>
            Psi Research — Experiments, Notebook &amp; Benchmarks
          </h1>
          <span style={{ fontSize: 12.5, color: 'var(--psi-text-secondary)' }}>
            Reproducible parameter sweeps, scientific notebooks, and real-time device performance measurements.
          </span>
        </div>

        <div className="psi-segmented">
          <button type="button" className={tab === 'sweeps' ? 'active' : ''} onClick={() => setTab('sweeps')}>
            Parameter Sweeps &amp; Exports
          </button>
          <button type="button" className={tab === 'notebook' ? 'active' : ''} onClick={() => setTab('notebook')}>
            Quantum Notebook
          </button>
          <button type="button" className={tab === 'benchmarks' ? 'active' : ''} onClick={() => setTab('benchmarks')}>
            Quantum Benchmarks
          </button>
        </div>
      </div>

      {statusMsg && (
        <div
          className="psi-panel-elevated"
          style={{ padding: '8px 14px', fontSize: 12.5, borderColor: 'var(--psi-accent-sage)', color: 'var(--psi-accent-sage)' }}
        >
          {statusMsg}
        </div>
      )}

      {/* TAB 1: PARAMETER SWEEPS */}
      {tab === 'sweeps' && (
        <div className="psi-split-sidebar-wide">
          <div className="psi-panel">
            <div className="psi-panel-header">
              <span style={{ fontSize: 13, fontWeight: 500 }}>Experiment Setup</span>
            </div>
            <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span>Title</span>
                <input
                  type="text"
                  className="psi-input"
                  value={expTitle}
                  onChange={(e) => setExpTitle(e.target.value)}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span>Research Notes</span>
                <textarea
                  className="psi-textarea"
                  rows={3}
                  value={expNotes}
                  onChange={(e) => setExpNotes(e.target.value)}
                />
              </label>

              <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12 }}>
                <span>Sweep Parameter</span>
                <select
                  className="psi-select"
                  value={sweepParam}
                  onChange={(e) => setSweepParam(e.target.value as SweepParam)}
                >
                  <option value="depolarizingProb">Depolarizing Probability (p)</option>
                  <option value="amplitudeDamping">Amplitude Damping (γ)</option>
                  <option value="phaseDamping">Phase Damping (λ)</option>
                  <option value="bitFlipProb">Bit-Flip Probability</option>
                  <option value="readoutError">Symmetric Readout Error</option>
                  <option value="gateAngle">Rotation Gate Angle θ (rad)</option>
                  <option value="shots">Measurement Shot Count</option>
                </select>
              </label>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                  <span>Min</span>
                  <input
                    type="number"
                    step={0.05}
                    className="psi-input font-mono"
                    value={sweepMin}
                    onChange={(e) => setSweepMin(Number(e.target.value))}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                  <span>Max</span>
                  <input
                    type="number"
                    step={0.05}
                    className="psi-input font-mono"
                    value={sweepMax}
                    onChange={(e) => setSweepMax(Number(e.target.value))}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                  <span>Steps</span>
                  <input
                    type="number"
                    min={2}
                    max={25}
                    className="psi-input font-mono"
                    value={sweepSteps}
                    onChange={(e) => setSweepSteps(Number(e.target.value) || 5)}
                  />
                </label>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                  <span>Shots</span>
                  <input
                    type="number"
                    className="psi-input font-mono"
                    value={sweepShots}
                    onChange={(e) => setSweepShots(Math.max(10, Number(e.target.value) || 1024))}
                  />
                </label>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 11.5 }}>
                  <span>Seed</span>
                  <input
                    type="text"
                    className="psi-input font-mono"
                    value={sweepSeed}
                    onChange={(e) => setSweepSeed(e.target.value)}
                  />
                </label>
              </div>

              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="psi-btn psi-btn-primary" style={{ flex: 1 }} onClick={runParameterSweep}>
                  <Play size={13} /> Run Sweep
                </button>
                <button type="button" className="psi-btn" onClick={() => void handleSaveExperiment()}>
                  <Save size={13} /> Save
                </button>
              </div>

              {experiments.length > 0 && (
                <div style={{ borderTop: '1px solid var(--psi-border)', paddingTop: 10 }}>
                  <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', marginBottom: 6 }}>
                    Saved Experiment History ({experiments.length})
                  </div>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 160, overflowY: 'auto' }}>
                    {experiments.map((ex) => (
                      <div
                        key={ex.id}
                        className="psi-panel-elevated"
                        style={{ padding: '6px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12 }}
                      >
                        <button
                          type="button"
                          className="psi-btn-ghost"
                          style={{ border: 'none', background: 'transparent', color: 'var(--psi-text-primary)', cursor: 'pointer', textAlign: 'left', padding: 0 }}
                          onClick={() => {
                            setExpTitle(ex.title);
                            setExpNotes(ex.notes);
                            setSweepResults([...ex.results]);
                          }}
                        >
                          {ex.title}
                        </button>
                        <button
                          type="button"
                          className="psi-btn psi-btn-ghost psi-btn-sm"
                          onClick={() => void deleteExperimentRecord(ex.id)}
                          aria-label="Delete experiment"
                        >
                          <Trash2 size={12} />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
            <div className="psi-panel">
              <div className="psi-panel-header">
                <span style={{ fontSize: 13, fontWeight: 500 }}>Sweep Visualization &amp; Scientific Export</span>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <button type="button" className="psi-btn psi-btn-sm" disabled={sweepResults.length === 0} onClick={exportCSV}>
                    <Download size={12} /> CSV
                  </button>
                  <button type="button" className="psi-btn psi-btn-sm" disabled={sweepResults.length === 0} onClick={exportJSON}>
                    <Download size={12} /> JSON
                  </button>
                  <button type="button" className="psi-btn psi-btn-sm" disabled={sweepResults.length === 0} onClick={exportSVG}>
                    <Download size={12} /> SVG
                  </button>
                  <button type="button" className="psi-btn psi-btn-sm" disabled={sweepResults.length === 0} onClick={() => void exportPNG()}>
                    <Download size={12} /> PNG
                  </button>
                  <button type="button" className="psi-btn psi-btn-primary psi-btn-sm" onClick={() => void exportPDF()}>
                    <FileText size={12} /> PDF Report
                  </button>
                </div>
              </div>
              <div className="psi-panel-body">
                {sweepResults.length === 0 ? (
                  <p style={{ color: 'var(--psi-text-muted)', fontSize: 13, margin: 0 }}>
                    Click "Run Sweep" to evaluate {circuit.name} across the configured parameter range.
                  </p>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                    <svg
                      ref={sweepSvgRef}
                      viewBox="0 0 560 230"
                      style={{
                        width: '100%',
                        height: 230,
                        background: '#141413',
                        border: '1px solid #3B3935',
                        borderRadius: 3,
                      }}
                    >
                      <line x1={48} y1={190} x2={535} y2={190} stroke="#3B3935" />
                      <line x1={48} y1={20} x2={48} y2={190} stroke="#3B3935" />
                      {[0, 0.5, 1].map((tick) => {
                        const y = 190 - tick * 160;
                        return (
                          <g key={tick}>
                            <line x1={48} y1={y} x2={535} y2={y} stroke="#242422" strokeDasharray="3 3" />
                            <text x={14} y={y + 4} fill="#AAA69D" fontSize={10} fontFamily="JetBrains Mono, monospace">
                              {tick.toFixed(1)}
                            </text>
                          </g>
                        );
                      })}

                      {/* Fidelity curve (gold) */}
                      {sweepResults[0].fidelity !== undefined && (
                        <path
                          d={sweepResults
                            .map((pt, i) => {
                              const x = 48 + (i / Math.max(1, sweepResults.length - 1)) * 480;
                              const y = 190 - (pt.fidelity ?? 0) * 160;
                              return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                            })
                            .join(' ')}
                          fill="none"
                          stroke="#D4B475"
                          strokeWidth={2}
                        />
                      )}

                      {/* Purity curve (sage) */}
                      {sweepResults[0].purity !== undefined && (
                        <path
                          d={sweepResults
                            .map((pt, i) => {
                              const x = 48 + (i / Math.max(1, sweepResults.length - 1)) * 480;
                              const y = 190 - (pt.purity ?? 0) * 160;
                              return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                            })
                            .join(' ')}
                          fill="none"
                          stroke="#7CA382"
                          strokeWidth={1.8}
                        />
                      )}

                      {/* TVD curve (coral) */}
                      {sweepResults[0].tvd !== undefined && (
                        <path
                          d={sweepResults
                            .map((pt, i) => {
                              const x = 48 + (i / Math.max(1, sweepResults.length - 1)) * 480;
                              const y = 190 - (pt.tvd ?? 0) * 160;
                              return `${i === 0 ? 'M' : 'L'} ${x.toFixed(1)} ${y.toFixed(1)}`;
                            })
                            .join(' ')}
                          fill="none"
                          stroke="#C96A5B"
                          strokeWidth={1.8}
                        />
                      )}

                      <text x={54} y={214} fill="#AAA69D" fontSize={10} fontFamily="JetBrains Mono, monospace">
                        {sweepParam}: {sweepResults[0].paramValue.toFixed(3)} → {sweepResults[sweepResults.length - 1].paramValue.toFixed(3)}
                      </text>
                      <text x={350} y={22} fill="#D4B475" fontSize={10} fontFamily="JetBrains Mono, monospace">
                        — Fidelity
                      </text>
                      <text x={425} y={22} fill="#7CA382" fontSize={10} fontFamily="JetBrains Mono, monospace">
                        — Purity
                      </text>
                      <text x={488} y={22} fill="#C96A5B" fontSize={10} fontFamily="JetBrains Mono, monospace">
                        — TVD
                      </text>
                    </svg>

                    <div style={{ overflowX: 'auto' }}>
                      <table className="psi-table font-mono" style={{ fontSize: 12 }}>
                        <thead>
                          <tr>
                            <th>{sweepParam}</th>
                            <th>Fidelity ⟨ψ|ρ|ψ⟩</th>
                            <th>Purity Tr(ρ²)</th>
                            <th>TVD</th>
                            <th>Exact P(|{zeroKey}⟩)</th>
                            <th>Noisy Shot Est.</th>
                            <th>Time (ms)</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sweepResults.map((pt, idx) => (
                            <tr key={idx}>
                              <td>{pt.paramValue.toFixed(4)}</td>
                              <td>{pt.fidelity !== undefined ? pt.fidelity.toFixed(4) : '—'}</td>
                              <td>{pt.purity !== undefined ? pt.purity.toFixed(4) : '—'}</td>
                              <td>{pt.tvd !== undefined ? pt.tvd.toFixed(4) : '—'}</td>
                              <td>{((pt.idealProbs[zeroKey] ?? 0) * 100).toFixed(2)}%</td>
                              <td>{pt.noisyProbs ? `${((pt.noisyProbs[zeroKey] ?? 0) * 100).toFixed(2)}%` : '—'}</td>
                              <td>{pt.execTimeMs.toFixed(2)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: QUANTUM NOTEBOOK */}
      {tab === 'notebook' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="psi-panel" style={{ padding: '12px 16px', display: 'flex', flexWrap: 'wrap', justifyContent: 'space-between', alignItems: 'center', gap: 12 }}>
            <input
              type="text"
              aria-label="Notebook title"
              className="psi-input font-serif"
              style={{ fontSize: 18, width: 340 }}
              value={nbTitle}
              onChange={(e) => setNbTitle(e.target.value)}
            />
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              <button
                type="button"
                className="psi-btn psi-btn-sm"
                onClick={() =>
                  setCells((prev) => [
                    ...prev,
                    { id: createOperationId('cell'), kind: 'markdown', content: 'Observation: ' },
                  ])
                }
              >
                <Plus size={13} /> Text/Math Cell
              </button>
              <button
                type="button"
                className="psi-btn psi-btn-sm"
                onClick={() =>
                  setCells((prev) => [
                    ...prev,
                    {
                      id: createOperationId('cell'),
                      kind: 'circuit',
                      content: circuitToOpenQASM(circuit),
                    },
                  ])
                }
              >
                <Plus size={13} /> Executable Circuit Cell
              </button>
              <button type="button" className="psi-btn psi-btn-primary psi-btn-sm" onClick={() => void handleSaveNotebook()}>
                <Save size={13} /> Save Notebook
              </button>
              <button
                type="button"
                className="psi-btn psi-btn-sm"
                onClick={() => {
                  const blob = new Blob([JSON.stringify({ title: nbTitle, cells }, null, 2)], {
                    type: 'application/json',
                  });
                  const url = URL.createObjectURL(blob);
                  const a = document.createElement('a');
                  a.href = url;
                  a.download = 'psi-notebook.json';
                  a.click();
                  URL.revokeObjectURL(url);
                }}
              >
                <Download size={13} /> Export JSON
              </button>
            </div>
          </div>

          {notebooks.length > 0 && (
            <div className="psi-panel" style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center' }}>
              <span style={{ fontSize: 12, color: 'var(--psi-text-muted)' }}>Saved Notebooks:</span>
              {notebooks.map((nb) => (
                <div key={nb.id} style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <button
                    type="button"
                    className="psi-btn psi-btn-sm"
                    onClick={() => {
                      setNbTitle(nb.title);
                      setCells([...nb.cells]);
                    }}
                  >
                    {nb.title}
                  </button>
                  <button
                    type="button"
                    className="psi-btn psi-btn-ghost psi-btn-sm"
                    onClick={() => void deleteNotebookRecord(nb.id)}
                    aria-label={`Delete ${nb.title}`}
                  >
                    <Trash2 size={12} />
                  </button>
                </div>
              ))}
            </div>
          )}

          {cells.map((cell, idx) => (
            <div key={cell.id} className="psi-panel">
              <div className="psi-panel-header">
                <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
                  Cell [{idx + 1}] · {cell.kind === 'markdown' ? 'Scientific Text & LaTeX' : 'Executable OpenQASM 2.0'}
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  {cell.kind === 'circuit' && (
                    <button
                      type="button"
                      className="psi-btn psi-btn-primary psi-btn-sm"
                      onClick={() => runNotebookCell(cell.id)}
                    >
                      <Play size={12} /> Run Cell
                    </button>
                  )}
                  <button
                    type="button"
                    className="psi-btn psi-btn-ghost psi-btn-sm"
                    onClick={() => setCells((prev) => prev.filter((x) => x.id !== cell.id))}
                    aria-label="Remove cell"
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
              <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <textarea
                  className={`psi-textarea ${cell.kind === 'circuit' ? 'font-mono' : ''}`}
                  rows={cell.kind === 'circuit' ? 6 : 3}
                  value={cell.content}
                  onChange={(e) =>
                    setCells((prev) =>
                      prev.map((x) => (x.id === cell.id ? { ...x, content: e.target.value } : x))
                    )
                  }
                />
                {cell.kind === 'markdown' && (
                  <div className="psi-panel-elevated" style={{ padding: 10, fontSize: 13.5 }}>
                    {renderMarkdownWithInlineMath(cell.content)}
                  </div>
                )}
                {cell.kind === 'circuit' && cell.lastNote && (
                  <div className="psi-panel-elevated font-mono" style={{ padding: 10, fontSize: 12 }}>
                    {cell.lastNote}
                  </div>
                )}
                {cell.kind === 'circuit' && cell.lastCounts && (
                  <ProbabilityChart
                    data={Object.entries(cell.lastCounts).map(([label, count]) => ({
                      label,
                      ideal: count / 1024,
                      count,
                    }))}
                    showCounts
                    height={150}
                  />
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* TAB 3: QUANTUM BENCHMARKS */}
      {tab === 'benchmarks' && (
        <div className="psi-panel">
          <div className="psi-panel-header">
            <div>
              <h2 className="font-serif" style={{ fontSize: 21 }}>
                Live Simulator Performance Benchmarks
              </h2>
              <span style={{ fontSize: 12, color: 'var(--psi-text-muted)' }}>
                Device-dependent measurements executed directly on your CPU/browser via performance.now(). No synthetic numbers.
              </span>
            </div>
            <button
              type="button"
              className="psi-btn psi-btn-primary psi-btn-sm"
              disabled={benchRunning}
              onClick={runRealBenchmarks}
            >
              <Play size={13} /> {benchRunning ? 'Benchmarking…' : 'Run Live Suite (2–12 Qubits)'}
            </button>
          </div>
          <div className="psi-panel-body">
            {benchRows.length === 0 ? (
              <p style={{ color: 'var(--psi-text-muted)', fontSize: 13, margin: 0 }}>
                Click "Run Live Suite" to benchmark Psi&apos;s StateVector (2–12 qubits) and DensityMatrix (2–6 qubits) engines on this device.
              </p>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table className="psi-table font-mono" style={{ fontSize: 12 }}>
                  <thead>
                    <tr>
                      <th>Engine</th>
                      <th>Qubits</th>
                      <th>Gates</th>
                      <th>Depth</th>
                      <th>Execution Time</th>
                      <th>Est. State Memory</th>
                      <th>Numerical Error</th>
                    </tr>
                  </thead>
                  <tbody>
                    {benchRows.map((r, i) => (
                      <tr key={i}>
                        <td>{r.mode}</td>
                        <td>{r.qubits}</td>
                        <td>{r.gateCount}</td>
                        <td>{r.depth}</td>
                        <td style={{ color: 'var(--psi-accent-gold)' }}>{r.execTimeMs.toFixed(2)} ms</td>
                        <td>{r.memoryKB < 1024 ? `${r.memoryKB.toFixed(2)} KB` : `${(r.memoryKB / 1024).toFixed(2)} MB`}</td>
                        <td>{r.numericalError.toExponential(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
