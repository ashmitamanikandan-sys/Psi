import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Copy,
  Download,
  Eraser,
  Link2,
  MoveLeft,
  MoveRight,
  Play,
  Plus,
  Redo2,
  Save,
  Square,
  Trash2,
  Undo2,
  Upload,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { usePsi } from '../context/PsiContext';
import {
  CircuitOperation,
  MAX_IDEAL_QUBITS,
  QuantumCircuit,
  computeCircuitDepth,
  createOperationId,
  sortOperationsByColumn,
} from '../engine/circuit';
import { GATE_DEFINITIONS, GATE_IDS, GateId } from '../engine/gates';
import { circuitToOpenQASM, parseOpenQASM } from '../engine/qasm';
import {
  encodeCircuitShareFragment,
  parseImportedProjectJSON,
} from '../storage/db';
import { ProbabilityChart } from '../components/ProbabilityChart';
import { QuantumMicroscope } from '../components/QuantumMicroscope';
import { QuantumTimeline } from '../components/QuantumTimeline';
import { formatKetNotation } from '../engine/analysis';

const PALETTE_GROUPS: Array<{ title: string; gates: GateId[] }> = [
  { title: 'Pauli & Clifford', gates: ['I', 'X', 'Y', 'Z', 'H', 'S', 'SDG'] },
  { title: 'Phase & Rotation', gates: ['T', 'TDG', 'RX', 'RY', 'RZ', 'U1', 'U2', 'U3'] },
  { title: 'Multi-Qubit', gates: ['CX', 'CZ', 'CY', 'CH', 'SWAP', 'CP', 'CCX', 'CSWAP'] },
  { title: 'Operations', gates: ['MEASURE', 'RESET', 'BARRIER'] },
];

const GUIDED_STARTERS: Array<{ label: string; desc: string; circuit: QuantumCircuit }> = [
  {
    label: 'Superposition',
    desc: 'Put q[0] into equal superposition (|0⟩+|1⟩)/√2',
    circuit: {
      id: 'starter_sup',
      name: 'Single-Qubit Superposition',
      numQubits: 1,
      numClassicalBits: 1,
      seed: 42,
      operations: [{ id: 's1', gate: 'H', qubits: [0], column: 0 }],
    },
  },
  {
    label: 'Bell State',
    desc: 'Entangle two qubits into |Φ⁺⟩',
    circuit: {
      id: 'starter_bell',
      name: 'Bell State (Φ⁺)',
      numQubits: 2,
      numClassicalBits: 2,
      seed: 42,
      operations: [
        { id: 'b1', gate: 'H', qubits: [0], column: 0 },
        { id: 'b2', gate: 'CX', qubits: [0, 1], column: 1 },
      ],
    },
  },
  {
    label: 'Interference (H-Z-H)',
    desc: 'See how a Z phase flip reverses Hadamard interference',
    circuit: {
      id: 'starter_int',
      name: 'Quantum Interference',
      numQubits: 1,
      numClassicalBits: 1,
      seed: 42,
      operations: [
        { id: 'i1', gate: 'H', qubits: [0], column: 0 },
        { id: 'i2', gate: 'Z', qubits: [0], column: 1 },
        { id: 'i3', gate: 'H', qubits: [0], column: 2 },
      ],
    },
  },
  {
    label: '3-Qubit GHZ',
    desc: 'Three-way entanglement across q[0], q[1], q[2]',
    circuit: {
      id: 'starter_ghz',
      name: 'GHZ State',
      numQubits: 3,
      numClassicalBits: 3,
      seed: 42,
      operations: [
        { id: 'g1', gate: 'H', qubits: [0], column: 0 },
        { id: 'g2', gate: 'CX', qubits: [0, 1], column: 1 },
        { id: 'g3', gate: 'CX', qubits: [1, 2], column: 2 },
      ],
    },
  },
];

export const ComposerPage: React.FC = () => {
  const {
    circuit,
    setCircuit,
    undo,
    redo,
    canUndo,
    canRedo,
    selectedOpId,
    setSelectedOpId,
    idealResult,
    timelineResult,
    isRunning,
    runSimulation,
    runTimeline,
    cancelSimulation,
    preferences,
    updatePreferences,
    saveProject,
    setActiveModal,
  } = usePsi();

  const [armedGate, setArmedGate] = useState<GateId | null>('H');
  const [minCols, setMinCols] = useState(8);
  const [zoom, setZoom] = useState(1);
  const [inspectorTab, setInspectorTab] = useState<'distribution' | 'microscope' | 'timeline'>('distribution');
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const maxOpCol = useMemo(
    () => circuit.operations.reduce((m, o) => Math.max(m, o.column ?? 0), 0),
    [circuit.operations]
  );
  const numCols = Math.max(minCols, maxOpCol + 2);
  const depth = useMemo(() => computeCircuitDepth(circuit), [circuit]);

  const selectedOp = useMemo(
    () => circuit.operations.find((o) => o.id === selectedOpId) ?? null,
    [circuit.operations, selectedOpId]
  );

  // Keep timeline updated when Microscope or Timeline tab is open
  useEffect(() => {
    if (inspectorTab === 'microscope' || inspectorTab === 'timeline') {
      void runTimeline(circuit);
    }
  }, [circuit, inspectorTab, runTimeline]);

  // Keyboard shortcuts for Undo/Redo
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
        if (e.shiftKey) {
          e.preventDefault();
          redo();
        } else {
          e.preventDefault();
          undo();
        }
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [undo, redo]);

  const flashNotice = (msg: string) => {
    setStatusNotice(msg);
    window.setTimeout(() => setStatusNotice((cur) => (cur === msg ? null : cur)), 3200);
  };

  const placeGateAt = (gateId: GateId, qubit: number, col: number) => {
    const def = GATE_DEFINITIONS[gateId];
    if (circuit.numQubits < def.numQubits) {
      flashNotice(`${def.name} requires at least ${def.numQubits} qubits. Increase qubit count first.`);
      return;
    }

    // Build default distinct qubit list starting from target `qubit`
    const qubits: number[] = [];
    if (def.numQubits === 1) {
      qubits.push(qubit);
    } else if (def.numQubits === 2) {
      const other = qubit + 1 < circuit.numQubits ? qubit + 1 : qubit - 1;
      // Place control above or at clicked qubit
      qubits.push(qubit, other);
    } else if (def.numQubits === 3) {
      const candidates = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].filter((q) => q < circuit.numQubits);
      const picked = [qubit, ...candidates.filter((c) => c !== qubit)].slice(0, 3);
      qubits.push(...picked);
    }

    // Remove existing operations occupying the same column & overlapping qubits
    const filtered = circuit.operations.filter((op) => {
      if ((op.column ?? 0) !== col) return true;
      return !op.qubits.some((q) => qubits.includes(q));
    });

    const newOp: CircuitOperation = {
      id: createOperationId('op'),
      gate: gateId,
      qubits,
      params: def.defaultParams.length > 0 ? [...def.defaultParams] : undefined,
      clbit: gateId === 'MEASURE' ? Math.min(qubit, Math.max(0, circuit.numClassicalBits - 1)) : undefined,
      column: col,
    };

    setCircuit({
      ...circuit,
      operations: sortOperationsByColumn([...filtered, newOp]),
    });
    setSelectedOpId(newOp.id);
  };

  const updateSelectedOp = (patch: Partial<CircuitOperation>) => {
    if (!selectedOp) return;
    const nextOps = circuit.operations.map((o) => (o.id === selectedOp.id ? { ...o, ...patch } : o));
    setCircuit({ ...circuit, operations: sortOperationsByColumn(nextOps) });
  };

  const deleteOp = (id: string) => {
    setCircuit({
      ...circuit,
      operations: circuit.operations.filter((o) => o.id !== id),
    });
    if (selectedOpId === id) setSelectedOpId(null);
  };

  const duplicateSelectedOp = () => {
    if (!selectedOp) return;
    const nextCol = (selectedOp.column ?? 0) + 1;
    const copy: CircuitOperation = {
      ...selectedOp,
      id: createOperationId('op'),
      column: nextCol,
    };
    setCircuit({
      ...circuit,
      operations: sortOperationsByColumn([...circuit.operations, copy]),
    });
    setSelectedOpId(copy.id);
  };

  const shiftSelectedOpColumn = (delta: number) => {
    if (!selectedOp) return;
    const targetCol = Math.max(0, (selectedOp.column ?? 0) + delta);
    const conflict = circuit.operations.some(
      (o) =>
        o.id !== selectedOp.id &&
        (o.column ?? 0) === targetCol &&
        o.qubits.some((q) => selectedOp.qubits.includes(q))
    );
    if (conflict) {
      flashNotice(`Column ${targetCol + 1} already has a gate on one of those qubits.`);
      return;
    }
    updateSelectedOp({ column: targetCol });
  };

  const insertColumnAt = (colIndex: number) => {
    const shifted = circuit.operations.map((op) =>
      (op.column ?? 0) >= colIndex ? { ...op, column: (op.column ?? 0) + 1 } : op
    );
    setCircuit({ ...circuit, operations: shifted });
    setMinCols((c) => c + 1);
  };

  const removeLastEmptyColumn = () => {
    if (minCols > Math.max(4, maxOpCol + 2)) {
      setMinCols((c) => Math.max(4, c - 1));
    } else {
      flashNotice('Cannot remove a column containing gates.');
    }
  };

  const setQubitCount = (nextN: number) => {
    const clamped = Math.max(1, Math.min(MAX_IDEAL_QUBITS, nextN));
    const keptOps = circuit.operations.filter((op) => op.qubits.every((q) => q < clamped));
    setCircuit({
      ...circuit,
      numQubits: clamped,
      numClassicalBits: clamped,
      operations: keptOps,
    });
  };

  const handleShareLink = async () => {
    const fragment = encodeCircuitShareFragment(circuit);
    const base = window.location.href.split('#')[0];
    const shareUrl = `${base}#/composer?share=${fragment}`;
    window.location.hash = `/composer?share=${fragment}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      flashNotice('Shareable circuit link copied to clipboard.');
    } catch {
      flashNotice('Shareable link placed in URL bar.');
    }
  };

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify({ version: 1, circuit }, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${circuit.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'psi-circuit'}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleExportQASM = () => {
    const qasm = circuitToOpenQASM(circuit);
    const blob = new Blob([qasm], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${circuit.name.toLowerCase().replace(/[^a-z0-9]+/g, '-') || 'psi-circuit'}.qasm`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const text = await file.text();
    if (file.name.endsWith('.qasm')) {
      const parsed = parseOpenQASM(text, file.name.replace(/\.qasm$/, ''));
      if (parsed.success && parsed.circuit) {
        setCircuit(parsed.circuit, true);
        flashNotice(`Imported OpenQASM circuit "${parsed.circuit.name}".`);
      } else {
        flashNotice(`OpenQASM import failed: ${parsed.errors[0]?.message ?? 'Syntax error'}`);
      }
      return;
    }
    const res = parseImportedProjectJSON(text);
    if (res.circuit) {
      setCircuit(res.circuit, true);
      flashNotice(`Imported circuit "${res.circuit.name}".`);
    } else {
      flashNotice(res.error ?? 'Import failed.');
    }
  };

  const distributionData = useMemo(() => {
    if (!idealResult) return [];
    if (idealResult.exactProbabilities && !idealResult.hasMidCircuitMeasurement) {
      const entries = Array.from(idealResult.exactProbabilities).map((p, idx) => {
        const label = idx.toString(2).padStart(idealResult.numQubits, '0');
        return {
          label,
          ideal: p,
          count: idealResult.counts[label] ?? 0,
        };
      });
      const active = entries.filter((e) => e.ideal > 1e-4 || e.count > 0);
      return (active.length > 0 ? active : entries).slice(0, 16);
    }
    return Object.entries(idealResult.counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 16)
      .map(([label, count]) => ({
        label,
        ideal: count / Math.max(1, idealResult.shots),
        count,
      }));
  }, [idealResult]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
      {/* Top Toolbar */}
      <div
        className="psi-panel"
        style={{
          padding: '10px 14px',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <input
            type="text"
            aria-label="Circuit name"
            className="psi-input font-serif"
            style={{ fontSize: 17, width: 210, padding: '4px 10px' }}
            value={circuit.name}
            onChange={(e) => setCircuit({ ...circuit, name: e.target.value }, false)}
          />

          <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
            <button
              type="button"
              className="psi-btn psi-btn-sm"
              disabled={circuit.numQubits <= 1}
              onClick={() => setQubitCount(circuit.numQubits - 1)}
              aria-label="Remove qubit"
            >
              −q
            </button>
            <span className="font-mono" style={{ fontSize: 12, padding: '0 6px' }}>
              {circuit.numQubits} / {MAX_IDEAL_QUBITS} qubits
            </span>
            <button
              type="button"
              className="psi-btn psi-btn-sm"
              disabled={circuit.numQubits >= MAX_IDEAL_QUBITS}
              onClick={() => setQubitCount(circuit.numQubits + 1)}
              aria-label="Add qubit"
            >
              +q
            </button>
          </div>

          <button type="button" className="psi-btn psi-btn-sm" onClick={undo} disabled={!canUndo} title="Undo (Ctrl+Z)">
            <Undo2 size={14} />
          </button>
          <button type="button" className="psi-btn psi-btn-sm" onClick={redo} disabled={!canRedo} title="Redo (Ctrl+Y)">
            <Redo2 size={14} />
          </button>
          <button
            type="button"
            className="psi-btn psi-btn-sm"
            onClick={() => setZoom((z) => Math.max(0.7, Number((z - 0.1).toFixed(2))))}
            title="Zoom out"
            aria-label="Zoom out"
          >
            <ZoomOut size={14} />
          </button>
          <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
            {Math.round(zoom * 100)}%
          </span>
          <button
            type="button"
            className="psi-btn psi-btn-sm"
            onClick={() => setZoom((z) => Math.min(1.4, Number((z + 0.1).toFixed(2))))}
            title="Zoom in"
            aria-label="Zoom in"
          >
            <ZoomIn size={14} />
          </button>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
            <span style={{ color: 'var(--psi-text-muted)' }}>Shots</span>
            <input
              type="number"
              className="psi-input font-mono"
              style={{ width: 82, padding: '4px 8px', fontSize: 12 }}
              min={1}
              max={100000}
              value={preferences.defaultShots}
              onChange={(e) =>
                updatePreferences({
                  defaultShots: Math.min(100000, Math.max(1, Number(e.target.value) || 1024)),
                })
              }
            />
          </label>

          <button
            type="button"
            className="psi-btn psi-btn-sm"
            onClick={() => {
              void saveProject().then(() => flashNotice('Saved circuit locally to IndexedDB.'));
            }}
          >
            <Save size={13} /> Save
          </button>
          <button type="button" className="psi-btn psi-btn-sm" onClick={() => setActiveModal('projects')}>
            Open
          </button>
          <button type="button" className="psi-btn psi-btn-sm" onClick={() => fileInputRef.current?.click()}>
            <Upload size={13} /> Import
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,.qasm"
            style={{ display: 'none' }}
            onChange={(e) => void handleImportFile(e)}
          />
          <button type="button" className="psi-btn psi-btn-sm" onClick={handleExportJSON}>
            <Download size={13} /> JSON
          </button>
          <button type="button" className="psi-btn psi-btn-sm" onClick={handleExportQASM}>
            <Download size={13} /> QASM
          </button>
          <button type="button" className="psi-btn psi-btn-sm" onClick={() => void handleShareLink()}>
            <Link2 size={13} /> Share
          </button>
          <button
            type="button"
            className="psi-btn psi-btn-sm"
            onClick={() => {
              setCircuit({ ...circuit, operations: [] });
              setSelectedOpId(null);
            }}
          >
            <Eraser size={13} /> Clear
          </button>
          {isRunning ? (
            <button type="button" className="psi-btn psi-btn-sm" onClick={cancelSimulation}>
              <Square size={12} /> Stop
            </button>
          ) : (
            <button type="button" className="psi-btn psi-btn-primary psi-btn-sm" onClick={() => void runSimulation()}>
              <Play size={12} /> Run
            </button>
          )}
        </div>
      </div>

      {statusNotice && (
        <div
          className="psi-panel-elevated"
          style={{ padding: '8px 14px', fontSize: 12.5, borderColor: 'var(--psi-accent-gold)', color: 'var(--psi-accent-gold)' }}
        >
          {statusNotice}
        </div>
      )}

      {/* Beginner Guided Starters */}
      {preferences.mode === 'beginner' && (
        <div
          className="psi-panel"
          style={{ padding: '10px 14px', display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 10 }}
        >
          <span style={{ fontSize: 12, color: 'var(--psi-text-muted)' }}>Guided Starters:</span>
          {GUIDED_STARTERS.map((st) => (
            <button
              key={st.label}
              type="button"
              className="psi-btn psi-btn-sm"
              title={st.desc}
              onClick={() => {
                setCircuit(st.circuit, true);
                setSelectedOpId(st.circuit.operations[0]?.id ?? null);
              }}
            >
              {st.label}
            </button>
          ))}
          <span style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', marginLeft: 'auto' }}>
            Tip: Select or drag a gate below, then click any wire cell to place it.
          </span>
        </div>
      )}

      {/* Main Composer Grid: Palette + Circuit Canvas + Inspector */}
      <div className="psi-split-sidebar">
        {/* Gate Palette */}
        <div className="psi-panel">
          <div className="psi-panel-header">
            <span style={{ fontSize: 12.5, fontWeight: 500 }}>Quantum Gates</span>
            {armedGate && (
              <span className="font-mono" style={{ fontSize: 11, color: 'var(--psi-accent-gold)' }}>
                Armed: {armedGate}
              </span>
            )}
          </div>
          <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {PALETTE_GROUPS.map((grp) => (
              <div key={grp.title}>
                <div style={{ fontSize: 11, color: 'var(--psi-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 6 }}>
                  {grp.title}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
                  {grp.gates.map((gId) => {
                    const def = GATE_DEFINITIONS[gId];
                    const active = armedGate === gId;
                    return (
                      <button
                        key={gId}
                        type="button"
                        draggable
                        onDragStart={(e) => {
                          e.dataTransfer.setData('text/psi-gate', gId);
                          setArmedGate(gId);
                        }}
                        onClick={() => setArmedGate((prev) => (prev === gId ? null : gId))}
                        title={`${def.name}: ${def.shortDesc}`}
                        className={`psi-btn psi-btn-sm font-mono ${active ? 'psi-btn-primary' : ''}`}
                        style={{ padding: '7px 4px', fontSize: 12 }}
                      >
                        {def.symbol}
                      </button>
                    );
                  })}
                </div>
              </div>
            ))}

            {armedGate && (
              <div className="psi-panel-elevated" style={{ padding: 10, fontSize: 12 }}>
                <div style={{ fontWeight: 500, marginBottom: 3 }}>{GATE_DEFINITIONS[armedGate].name}</div>
                <div style={{ color: 'var(--psi-text-secondary)' }}>{GATE_DEFINITIONS[armedGate].shortDesc}</div>
              </div>
            )}
          </div>
        </div>

        {/* Interactive Circuit Grid + Selected Gate Editor */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14, minWidth: 0 }}>
          <div className="psi-panel">
            <div className="psi-panel-header">
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 12.5, fontWeight: 500 }}>Circuit Canvas</span>
                <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
                  Depth: {depth} · Gates: {circuit.operations.length}
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="psi-btn psi-btn-sm"
                  onClick={() => setMinCols((c) => c + 1)}
                  title="Add column"
                >
                  <Plus size={13} /> Column
                </button>
                <button
                  type="button"
                  className="psi-btn psi-btn-sm"
                  onClick={removeLastEmptyColumn}
                  title="Remove trailing empty column"
                >
                  − Column
                </button>
              </div>
            </div>

            <div style={{ overflow: 'auto', padding: 14 }}>
              <div
                style={{
                  transform: `scale(${zoom})`,
                  transformOrigin: 'top left',
                  width: 'fit-content',
                }}
              >
                {/* Column header actions */}
                <div style={{ display: 'flex', marginLeft: 56, marginBottom: 6 }}>
                  {Array.from({ length: numCols }, (_, col) => (
                    <div
                      key={col}
                      style={{
                        width: 58,
                        textAlign: 'center',
                        fontSize: 10.5,
                        color: 'var(--psi-text-muted)',
                      }}
                      className="font-mono"
                    >
                      <button
                        type="button"
                        className="psi-btn psi-btn-ghost psi-btn-sm"
                        style={{ padding: '1px 5px', fontSize: 10.5 }}
                        title={`Insert column before step ${col + 1}`}
                        onClick={() => insertColumnAt(col)}
                      >
                        c{col + 1}
                      </button>
                    </div>
                  ))}
                </div>

                {/* Qubit wire rows */}
                {Array.from({ length: circuit.numQubits }, (_, q) => (
                  <div
                    key={q}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      height: 48,
                      position: 'relative',
                    }}
                  >
                    <div
                      className="font-mono"
                      style={{
                        width: 56,
                        flexShrink: 0,
                        fontSize: 12,
                        color: 'var(--psi-text-secondary)',
                      }}
                    >
                      q[{q}] |0⟩
                    </div>

                    <div style={{ display: 'flex', position: 'relative' }}>
                      {/* Wire line */}
                      <div
                        style={{
                          position: 'absolute',
                          left: 0,
                          right: 0,
                          top: '50%',
                          height: 1,
                          background: 'var(--psi-border)',
                          pointerEvents: 'none',
                        }}
                      />

                      {Array.from({ length: numCols }, (__, col) => {
                        const opHere = circuit.operations.find(
                          (o) => (o.column ?? 0) === col && o.qubits.includes(q)
                        );
                        const def = opHere ? GATE_DEFINITIONS[opHere.gate] : null;
                        const roleIdx = opHere ? opHere.qubits.indexOf(q) : -1;
                        const isControl = Boolean(def && roleIdx >= 0 && roleIdx < def.numControls);
                        const isSelected = Boolean(opHere && opHere.id === selectedOpId);

                        return (
                          <div
                            key={col}
                            onDragOver={(e) => e.preventDefault()}
                            onDrop={(e) => {
                              e.preventDefault();
                              const draggedOpId = e.dataTransfer.getData('text/psi-move-op');
                              if (draggedOpId) {
                                const moving = circuit.operations.find((o) => o.id === draggedOpId);
                                if (moving) {
                                  const conflict = circuit.operations.some(
                                    (o) =>
                                      o.id !== moving.id &&
                                      (o.column ?? 0) === col &&
                                      o.qubits.some((mq) => moving.qubits.includes(mq))
                                  );
                                  if (!conflict) {
                                    setCircuit({
                                      ...circuit,
                                      operations: sortOperationsByColumn(
                                        circuit.operations.map((o) =>
                                          o.id === moving.id ? { ...o, column: col } : o
                                        )
                                      ),
                                    });
                                  }
                                }
                                return;
                              }
                              const g = e.dataTransfer.getData('text/psi-gate') as GateId;
                              if (g && GATE_IDS.includes(g)) {
                                placeGateAt(g, q, col);
                              }
                            }}
                            onClick={() => {
                              if (opHere) {
                                setSelectedOpId(opHere.id);
                              } else if (armedGate) {
                                placeGateAt(armedGate, q, col);
                              }
                            }}
                            style={{
                              width: 58,
                              height: 48,
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              position: 'relative',
                              zIndex: 1,
                              cursor: opHere || armedGate ? 'pointer' : 'default',
                            }}
                          >
                            {opHere && def ? (
                              <div
                                draggable
                                onDragStart={(e) => {
                                  e.dataTransfer.setData('text/psi-move-op', opHere.id);
                                  setSelectedOpId(opHere.id);
                                }}
                                title={`${def.name} (click to configure, drag to move)`}
                                style={{
                                  width: isControl ? 16 : 38,
                                  height: isControl ? 16 : 32,
                                  borderRadius: isControl ? '50%' : 3,
                                  background: isControl
                                    ? 'var(--psi-accent-gold)'
                                    : opHere.gate === 'BARRIER'
                                      ? 'transparent'
                                      : 'var(--psi-bg-elevated)',
                                  border:
                                    opHere.gate === 'BARRIER'
                                      ? '1px dashed var(--psi-text-muted)'
                                      : isSelected
                                        ? '1.5px solid var(--psi-accent-gold)'
                                        : '1px solid #6b655a',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontSize: 12,
                                  color: isControl ? '#141413' : 'var(--psi-text-primary)',
                                  fontFamily: 'var(--psi-font-mono)',
                                  userSelect: 'none',
                                }}
                              >
                                {isControl
                                  ? ''
                                  : opHere.gate === 'CX' || opHere.gate === 'CCX'
                                    ? '⊕'
                                    : opHere.gate === 'SWAP' || opHere.gate === 'CSWAP'
                                      ? '×'
                                      : def.symbol}
                              </div>
                            ) : (
                              <div
                                style={{
                                  width: 24,
                                  height: 24,
                                  borderRadius: 3,
                                  border: '1px dashed transparent',
                                }}
                              />
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>

          {/* Selected Operation Configuration Strip */}
          {selectedOp && (
            <div
              className="psi-panel-elevated"
              style={{
                padding: '12px 16px',
                display: 'flex',
                flexWrap: 'wrap',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 12 }}>
                <span className="font-mono" style={{ fontSize: 12.5, color: 'var(--psi-accent-gold)' }}>
                  {GATE_DEFINITIONS[selectedOp.gate].name}
                </span>

                {/* Qubit wiring controls */}
                {selectedOp.qubits.map((qVal, idx) => {
                  const def = GATE_DEFINITIONS[selectedOp.gate];
                  const label =
                    idx < def.numControls
                      ? `Control ${idx + 1}`
                      : def.numQubits > 1
                        ? `Target ${idx - def.numControls + 1}`
                        : 'Qubit';
                  return (
                    <label key={idx} style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                      <span style={{ color: 'var(--psi-text-muted)' }}>{label}</span>
                      <select
                        className="psi-select font-mono"
                        style={{ padding: '3px 6px', fontSize: 12 }}
                        value={qVal}
                        onChange={(e) => {
                          const nextQ = Number(e.target.value);
                          if (selectedOp.qubits.includes(nextQ)) {
                            flashNotice('Control and target qubits must be distinct.');
                            return;
                          }
                          const updated = [...selectedOp.qubits];
                          updated[idx] = nextQ;
                          updateSelectedOp({ qubits: updated });
                        }}
                      >
                        {Array.from({ length: circuit.numQubits }, (_, qi) => (
                          <option key={qi} value={qi}>
                            q[{qi}]
                          </option>
                        ))}
                      </select>
                    </label>
                  );
                })}

                {/* Classical bit selector for MEASURE */}
                {selectedOp.gate === 'MEASURE' && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                    <span style={{ color: 'var(--psi-text-muted)' }}>→ c</span>
                    <select
                      className="psi-select font-mono"
                      style={{ padding: '3px 6px', fontSize: 12 }}
                      value={selectedOp.clbit ?? selectedOp.qubits[0]}
                      onChange={(e) => updateSelectedOp({ clbit: Number(e.target.value) })}
                    >
                      {Array.from({ length: Math.max(1, circuit.numClassicalBits) }, (_, ci) => (
                        <option key={ci} value={ci}>
                          c[{ci}]
                        </option>
                      ))}
                    </select>
                  </label>
                )}

                {/* Continuous parameter controls */}
                {GATE_DEFINITIONS[selectedOp.gate].paramNames.map((pName, pIdx) => {
                  const val = selectedOp.params?.[pIdx] ?? 0;
                  return (
                    <label key={pName} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 12 }}>
                      <span className="font-mono" style={{ color: 'var(--psi-text-muted)' }}>
                        {pName} (rad)
                      </span>
                      <input
                        type="number"
                        step={0.1}
                        className="psi-input font-mono"
                        style={{ width: 78, padding: '3px 6px', fontSize: 12 }}
                        value={Number(val.toFixed(4))}
                        onChange={(e) => {
                          const nextParams = [...(selectedOp.params ?? [])];
                          nextParams[pIdx] = Number(e.target.value) || 0;
                          updateSelectedOp({ params: nextParams });
                        }}
                      />
                    </label>
                  );
                })}

                {/* Optional Classical Condition */}
                {selectedOp.gate !== 'BARRIER' && selectedOp.gate !== 'MEASURE' && (
                  <label style={{ display: 'inline-flex', alignItems: 'center', gap: 5, fontSize: 12 }}>
                    <span style={{ color: 'var(--psi-text-muted)' }}>If</span>
                    <select
                      className="psi-select font-mono"
                      style={{ padding: '3px 6px', fontSize: 12 }}
                      value={
                        selectedOp.condition?.kind === 'bit'
                          ? `${selectedOp.condition.clbit}`
                          : 'none'
                      }
                      onChange={(e) => {
                        if (e.target.value === 'none') {
                          updateSelectedOp({ condition: undefined });
                        } else {
                          updateSelectedOp({
                            condition: {
                              kind: 'bit',
                              clbit: Number(e.target.value),
                              value: 1,
                            },
                          });
                        }
                      }}
                    >
                      <option value="none">Always</option>
                      {Array.from({ length: Math.max(1, circuit.numClassicalBits) }, (_, ci) => (
                        <option key={ci} value={ci}>
                          c[{ci}] == 1
                        </option>
                      ))}
                    </select>
                  </label>
                )}
              </div>

              <div style={{ display: 'flex', gap: 6 }}>
                <button
                  type="button"
                  className="psi-btn psi-btn-sm"
                  onClick={() => shiftSelectedOpColumn(-1)}
                  title="Move gate earlier"
                >
                  <MoveLeft size={13} />
                </button>
                <button
                  type="button"
                  className="psi-btn psi-btn-sm"
                  onClick={() => shiftSelectedOpColumn(1)}
                  title="Move gate later"
                >
                  <MoveRight size={13} />
                </button>
                <button type="button" className="psi-btn psi-btn-sm" onClick={duplicateSelectedOp} title="Duplicate gate">
                  <Copy size={13} />
                </button>
                <button
                  type="button"
                  className="psi-btn psi-btn-sm"
                  style={{ color: 'var(--psi-accent-coral)' }}
                  onClick={() => deleteOp(selectedOp.id)}
                  title="Delete gate"
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Bottom Analysis & Signature Tools Panel */}
      <div className="psi-panel">
        <div className="psi-panel-header">
          <div className="psi-segmented">
            <button
              type="button"
              className={inspectorTab === 'distribution' ? 'active' : ''}
              onClick={() => setInspectorTab('distribution')}
            >
              Output &amp; Statistics
            </button>
            <button
              type="button"
              className={inspectorTab === 'microscope' ? 'active' : ''}
              onClick={() => setInspectorTab('microscope')}
            >
              Quantum Microscope
            </button>
            <button
              type="button"
              className={inspectorTab === 'timeline' ? 'active' : ''}
              onClick={() => setInspectorTab('timeline')}
            >
              Quantum Timeline
            </button>
          </div>

          {idealResult && (
            <div className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
              ‖ψ‖² error: {idealResult.normError.toExponential(2)} · Seed: {String(idealResult.seed)}
            </div>
          )}
        </div>

        <div className="psi-panel-body">
          {inspectorTab === 'distribution' && idealResult && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="psi-panel-elevated" style={{ padding: 12 }}>
                <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', marginBottom: 4 }}>
                  State-Vector Ket Representation (Wire Order |q₀…qₙ₋₁⟩)
                </div>
                <div className="font-mono" style={{ fontSize: 13, color: 'var(--psi-accent-gold)', wordBreak: 'break-word' }}>
                  |ψ⟩ = {formatKetNotation(idealResult.finalState, idealResult.numQubits)}
                </div>
              </div>

              <ProbabilityChart
                title={`Measurement Probabilities & Counts (${idealResult.shots} shots)`}
                data={distributionData}
                showCounts
                height={200}
              />
            </div>
          )}

          {inspectorTab === 'microscope' && (
            <QuantumMicroscope
              circuit={circuit}
              timeline={timelineResult}
              selectedOpId={selectedOpId}
              onSelectOp={setSelectedOpId}
              showMathDetail={preferences.mode === 'advanced'}
            />
          )}

          {inspectorTab === 'timeline' && (
            <QuantumTimeline
              timeline={timelineResult}
              numQubits={circuit.numQubits}
              onStepChange={(opId) => {
                if (opId) setSelectedOpId(opId);
              }}
            />
          )}
        </div>
      </div>
    </div>
  );
};
