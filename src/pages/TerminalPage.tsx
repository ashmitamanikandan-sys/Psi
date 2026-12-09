import React, { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowRightLeft, CheckCircle2, Code2, Copy, Download, Play, Square, AlertCircle } from 'lucide-react';
import { usePsi } from '../context/PsiContext';
import { circuitToOpenQASM, circuitToQiskitPython, parseOpenQASM } from '../engine/qasm';
import { CircuitDiagramSvg } from '../components/CircuitDiagramSvg';
import { ProbabilityChart } from '../components/ProbabilityChart';
import { formatKetNotation } from '../engine/analysis';

const QASM_EXAMPLES: Array<{ label: string; code: string }> = [
  {
    label: 'Bell State',
    code: `OPENQASM 2.0;
include "qelib1.inc";
qreg q[2];
creg c[2];

// Prepare maximally entangled Bell state |Φ+⟩
h q[0];
cx q[0], q[1];
measure q[0] -> c[0];
measure q[1] -> c[1];`,
  },
  {
    label: 'Quantum Teleportation',
    code: `OPENQASM 2.0;
include "qelib1.inc";
qreg q[3];
creg c[3];

// Prepare message state on q[0]
ry(1.1) q[0];
// Shared Bell pair between q[1] and q[2]
h q[1];
cx q[1], q[2];
// Bell measurement on q[0], q[1]
cx q[0], q[1];
h q[0];
measure q[0] -> c[0];
measure q[1] -> c[1];
// Classical feed-forward corrections on q[2]
if (c[1] == 1) x q[2];
if (c[0] == 1) z q[2];
measure q[2] -> c[2];`,
  },
  {
    label: 'Bernstein-Vazirani (s = 101)',
    code: `OPENQASM 2.0;
include "qelib1.inc";
qreg q[4];
creg c[3];

// Ancilla q[3] in |-> state
x q[3];
h q[3];
// Hadamard layer on input qubits
h q[0];
h q[1];
h q[2];
// Phase oracle for secret s = 101 (q[0] and q[2])
cx q[0], q[3];
cx q[2], q[3];
// Decode secret via Hadamards
h q[0];
h q[1];
h q[2];
measure q[0] -> c[0];
measure q[1] -> c[1];
measure q[2] -> c[2];`,
  },
  {
    label: 'Grover 2-Qubit (Target |11⟩)',
    code: `OPENQASM 2.0;
include "qelib1.inc";
qreg q[2];
creg c[2];

// Uniform superposition
h q[0];
h q[1];
// Oracle marks |11> with phase -1
cz q[0], q[1];
// Diffusion operator
h q[0];
h q[1];
x q[0];
x q[1];
cz q[0], q[1];
x q[0];
x q[1];
h q[0];
h q[1];
measure q[0] -> c[0];
measure q[1] -> c[1];`,
  },
];

const COMPLETION_SNIPPETS = [
  'h q[0];',
  'cx q[0], q[1];',
  'rx(pi/2) q[0];',
  'ry(pi/4) q[0];',
  'rz(pi/2) q[0];',
  'cz q[0], q[1];',
  'ccx q[0], q[1], q[2];',
  'measure q[0] -> c[0];',
  'if (c[0] == 1) x q[1];',
];

function highlightQasmLine(line: string): React.ReactNode {
  const commentIdx = line.indexOf('//');
  const codePart = commentIdx >= 0 ? line.slice(0, commentIdx) : line;
  const commentPart = commentIdx >= 0 ? line.slice(commentIdx) : '';

  const tokens = codePart.split(/(\b(?:OPENQASM|include|qreg|creg|measure|reset|barrier|if|pi|id|x|y|z|h|s|sdg|t|tdg|rx|ry|rz|u1|u2|u3|cx|cy|cz|ch|swap|cp|cu1|ccx|cswap)\b)/g);

  return (
    <>
      {tokens.map((tok, i) => {
        if (/^(OPENQASM|include|qreg|creg|measure|reset|barrier|if)$/.test(tok)) {
          return (
            <span key={i} style={{ color: '#D4B475' }}>
              {tok}
            </span>
          );
        }
        if (/^(id|x|y|z|h|s|sdg|t|tdg|rx|ry|rz|u1|u2|u3|cx|cy|cz|ch|swap|cp|cu1|ccx|cswap)$/.test(tok)) {
          return (
            <span key={i} style={{ color: '#7B9CB5' }}>
              {tok}
            </span>
          );
        }
        if (tok === 'pi') {
          return (
            <span key={i} style={{ color: '#A28DB8' }}>
              {tok}
            </span>
          );
        }
        return <span key={i}>{tok}</span>;
      })}
      {commentPart && <span style={{ color: '#78746B', fontStyle: 'italic' }}>{commentPart}</span>}
    </>
  );
}

export const TerminalPage: React.FC = () => {
  const navigate = useNavigate();
  const { circuit, setCircuit, idealResult, isRunning, runSimulation, cancelSimulation } = usePsi();

  const [code, setCode] = useState<string>(() => circuitToOpenQASM(circuit));
  const [showQiskit, setShowQiskit] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState<string | null>(null);

  const parsed = useMemo(() => parseOpenQASM(code, 'Terminal OpenQASM Circuit'), [code]);

  const qiskitCode = useMemo(() => {
    const target = parsed.circuit ?? circuit;
    return circuitToQiskitPython(target);
  }, [parsed.circuit, circuit]);

  const lines = useMemo(() => code.split(/\r?\n/), [code]);

  const handleRunCode = async () => {
    if (!parsed.success || !parsed.circuit) return;
    setCircuit(parsed.circuit, true);
    await runSimulation(parsed.circuit);
  };

  const handleSyncFromComposer = () => {
    setCode(circuitToOpenQASM(circuit));
  };

  const handleOpenInComposer = () => {
    if (!parsed.success || !parsed.circuit) return;
    setCircuit(parsed.circuit, true);
    navigate('/composer');
  };

  const handleInsertSnippet = (snippet: string) => {
    setCode((prev) => `${prev.trimEnd()}\n${snippet}`);
  };

  const handleCopyQiskit = async () => {
    try {
      await navigator.clipboard.writeText(qiskitCode);
      setCopiedNotice('Copied Qiskit code to clipboard.');
      setTimeout(() => setCopiedNotice(null), 2400);
    } catch {
      setCopiedNotice('Use the download button to save the .py file.');
    }
  };

  const handleDownloadQiskit = () => {
    const blob = new Blob([qiskitCode], { type: 'text/x-python;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'psi_circuit_qiskit.py';
    a.click();
    URL.revokeObjectURL(url);
  };

  const chartData = useMemo(() => {
    if (!idealResult) return [];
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
      {/* Header & Controls */}
      <div
        className="psi-panel"
        style={{
          padding: '12px 16px',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div>
          <h1 className="font-serif" style={{ fontSize: 24 }}>
            Psi Terminal — OpenQASM 2.0
          </h1>
          <span style={{ fontSize: 12.5, color: 'var(--psi-text-secondary)' }}>
            Standard OpenQASM 2.0 subset with bidirectional visual circuit sync and Python/Qiskit export.
          </span>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
          <button type="button" className="psi-btn psi-btn-sm" onClick={handleSyncFromComposer}>
            <ArrowRightLeft size={13} /> Pull from Composer
          </button>
          <button
            type="button"
            className="psi-btn psi-btn-sm"
            disabled={!parsed.success}
            onClick={handleOpenInComposer}
          >
            Push to Composer
          </button>
          <button
            type="button"
            className={`psi-btn psi-btn-sm ${showQiskit ? 'psi-btn-primary' : ''}`}
            onClick={() => setShowQiskit((v) => !v)}
          >
            <Code2 size={13} /> Qiskit Export
          </button>
          {isRunning ? (
            <button type="button" className="psi-btn psi-btn-sm" onClick={cancelSimulation}>
              <Square size={12} /> Stop
            </button>
          ) : (
            <button
              type="button"
              className="psi-btn psi-btn-primary psi-btn-sm"
              disabled={!parsed.success}
              onClick={() => void handleRunCode()}
            >
              <Play size={12} /> Execute OpenQASM
            </button>
          )}
        </div>
      </div>

      {/* Examples & Autocomplete Snippets */}
      <div
        className="psi-panel"
        style={{ padding: '10px 16px', display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}
      >
        <span style={{ fontSize: 12, color: 'var(--psi-text-muted)' }}>Examples:</span>
        {QASM_EXAMPLES.map((ex) => (
          <button
            key={ex.label}
            type="button"
            className="psi-btn psi-btn-sm"
            onClick={() => setCode(ex.code)}
          >
            {ex.label}
          </button>
        ))}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: 16 }}>
        {/* Left: Line-numbered Syntax-Highlighted Editor */}
        <div className="psi-panel" style={{ display: 'flex', flexDirection: 'column' }}>
          <div className="psi-panel-header">
            <span className="font-mono" style={{ fontSize: 12 }}>
              circuit.qasm
            </span>
            <span
              className="font-mono"
              style={{
                fontSize: 11.5,
                display: 'inline-flex',
                alignItems: 'center',
                gap: 5,
                color: parsed.success ? 'var(--psi-accent-sage)' : 'var(--psi-accent-coral)',
              }}
            >
              {parsed.success ? (
                <>
                  <CheckCircle2 size={13} /> Valid OpenQASM 2.0 ({parsed.circuit?.operations.length} ops)
                </>
              ) : (
                <>
                  <AlertCircle size={13} /> {parsed.errors.length} syntax error(s)
                </>
              )}
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: '44px 1fr',
              background: 'var(--psi-bg-primary)',
              minHeight: 330,
              fontFamily: 'var(--psi-font-mono)',
              fontSize: 13,
              lineHeight: '22px',
              position: 'relative',
            }}
          >
            {/* Line numbers */}
            <div
              aria-hidden="true"
              style={{
                padding: '12px 8px',
                borderRight: '1px solid var(--psi-border)',
                color: 'var(--psi-text-muted)',
                textAlign: 'right',
                userSelect: 'none',
                background: 'var(--psi-bg-secondary)',
              }}
            >
              {lines.map((_, idx) => (
                <div key={idx}>{idx + 1}</div>
              ))}
            </div>

            {/* Highlighted backing + editable transparent textarea */}
            <div style={{ position: 'relative', overflow: 'auto' }}>
              <pre
                aria-hidden="true"
                style={{
                  margin: 0,
                  padding: '12px 14px',
                  fontFamily: 'inherit',
                  fontSize: 'inherit',
                  lineHeight: 'inherit',
                  whiteSpace: 'pre',
                  pointerEvents: 'none',
                }}
              >
                {lines.map((ln, idx) => (
                  <div key={idx}>{ln.length > 0 ? highlightQasmLine(ln) : ' '}</div>
                ))}
              </pre>
              <textarea
                aria-label="OpenQASM 2.0 source editor"
                spellCheck={false}
                value={code}
                onChange={(e) => setCode(e.target.value)}
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  padding: '12px 14px',
                  background: 'transparent',
                  color: 'transparent',
                  caretColor: '#F1E9D8',
                  border: 'none',
                  resize: 'none',
                  fontFamily: 'inherit',
                  fontSize: 'inherit',
                  lineHeight: 'inherit',
                  whiteSpace: 'pre',
                  overflow: 'auto',
                  outline: 'none',
                }}
              />
            </div>
          </div>

          {/* Quick statement completion chips */}
          <div
            style={{
              padding: '8px 12px',
              borderTop: '1px solid var(--psi-border)',
              display: 'flex',
              flexWrap: 'wrap',
              gap: 6,
              alignItems: 'center',
            }}
          >
            <span style={{ fontSize: 11, color: 'var(--psi-text-muted)' }}>Insert:</span>
            {COMPLETION_SNIPPETS.map((snip) => (
              <button
                key={snip}
                type="button"
                className="psi-btn psi-btn-sm font-mono"
                style={{ fontSize: 11, padding: '2px 7px' }}
                onClick={() => handleInsertSnippet(snip)}
              >
                {snip}
              </button>
            ))}
          </div>

          {/* Validation Errors & Warnings */}
          {(parsed.errors.length > 0 || parsed.warnings.length > 0) && (
            <div
              style={{
                padding: '10px 14px',
                borderTop: '1px solid var(--psi-border)',
                background: 'var(--psi-bg-elevated)',
                fontSize: 12,
                display: 'flex',
                flexDirection: 'column',
                gap: 4,
              }}
            >
              {parsed.errors.map((err, i) => (
                <div key={i} className="font-mono" style={{ color: '#f2b8ae' }}>
                  Line {err.line}: {err.message}
                </div>
              ))}
              {parsed.warnings.map((w, i) => (
                <div key={i} className="font-mono" style={{ color: 'var(--psi-accent-gold)' }}>
                  {w}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Circuit Visualization, Measurement Output & Numerical Results */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {parsed.circuit && (
            <div className="psi-panel">
              <div className="psi-panel-header">
                <span style={{ fontSize: 12.5, fontWeight: 500 }}>Parsed Circuit Preview</span>
                <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
                  {parsed.circuit.numQubits}q · {parsed.circuit.numClassicalBits}c
                </span>
              </div>
              <div className="psi-panel-body">
                <CircuitDiagramSvg circuit={parsed.circuit} />
              </div>
            </div>
          )}

          {idealResult && (
            <div className="psi-panel">
              <div className="psi-panel-header">
                <span style={{ fontSize: 12.5, fontWeight: 500 }}>
                  Execution Results ({idealResult.shots} shots)
                </span>
                <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
                  {idealResult.executionTimeMs.toFixed(2)} ms
                </span>
              </div>
              <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <ProbabilityChart data={chartData} showCounts height={180} />
                <div className="psi-panel-elevated font-mono" style={{ padding: 10, fontSize: 12, wordBreak: 'break-word' }}>
                  |ψ⟩ = {formatKetNotation(idealResult.finalState, idealResult.numQubits)}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Python / Qiskit Export Panel */}
      {showQiskit && (
        <div className="psi-panel psi-fade-in">
          <div className="psi-panel-header">
            <div>
              <span style={{ fontSize: 13, fontWeight: 500 }}>Python / Qiskit Reproducibility Export</span>
              <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>
                Run locally in Python with Qiskit installed (does not require an in-browser Python runtime).
              </div>
            </div>
            <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
              {copiedNotice && (
                <span style={{ fontSize: 12, color: 'var(--psi-accent-sage)' }}>{copiedNotice}</span>
              )}
              <button type="button" className="psi-btn psi-btn-sm" onClick={() => void handleCopyQiskit()}>
                <Copy size={13} /> Copy
              </button>
              <button type="button" className="psi-btn psi-btn-sm" onClick={handleDownloadQiskit}>
                <Download size={13} /> Download .py
              </button>
            </div>
          </div>
          <div className="psi-panel-body">
            <pre
              className="font-mono"
              style={{
                margin: 0,
                padding: 14,
                background: 'var(--psi-bg-primary)',
                border: '1px solid var(--psi-border)',
                borderRadius: 3,
                fontSize: 12,
                overflowX: 'auto',
                color: 'var(--psi-text-secondary)',
              }}
            >
              {qiskitCode}
            </pre>
          </div>
        </div>
      )}
    </div>
  );
};
