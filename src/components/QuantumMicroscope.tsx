import React, { useMemo } from 'react';
import { QuantumCircuit, sortOperationsByColumn } from '../engine/circuit';
import { GATE_DEFINITIONS, getGateMatrix } from '../engine/gates';
import { TimelineResult } from '../engine/statevector';
import { formatComplex, matGet } from '../engine/complex';
import { MathTex } from './MathTex';

interface QuantumMicroscopeProps {
  circuit: QuantumCircuit;
  timeline: TimelineResult | null;
  selectedOpId: string | null;
  onSelectOp: (id: string) => void;
  showMathDetail?: boolean;
}

export const QuantumMicroscope: React.FC<QuantumMicroscopeProps> = ({
  circuit,
  timeline,
  selectedOpId,
  onSelectOp,
  showMathDetail = true,
}) => {
  const ops = useMemo(() => sortOperationsByColumn(circuit.operations), [circuit.operations]);

  const inspection = useMemo(() => {
    if (!timeline || ops.length === 0) return null;
    const opIdx = ops.findIndex((o) => o.id === selectedOpId);
    const resolvedIdx = opIdx >= 0 ? opIdx : 0;
    const stepBefore = timeline.steps[resolvedIdx];
    const stepAfter = timeline.steps[resolvedIdx + 1];
    if (!stepBefore || !stepAfter || !stepAfter.operation) return null;

    const op = stepAfter.operation;
    const def = GATE_DEFINITIONS[op.gate];
    const dim = 1 << circuit.numQubits;

    const changes: Array<{
      bitstring: string;
      beforeRe: number;
      beforeIm: number;
      afterRe: number;
      afterIm: number;
      probBefore: number;
      probAfter: number;
      deltaProb: number;
      phaseBefore: number;
      phaseAfter: number;
    }> = [];

    for (let i = 0; i < dim; i++) {
      const bRe = stepBefore.stateAfter[2 * i];
      const bIm = stepBefore.stateAfter[2 * i + 1];
      const aRe = stepAfter.stateAfter[2 * i];
      const aIm = stepAfter.stateAfter[2 * i + 1];
      const pB = bRe * bRe + bIm * bIm;
      const pA = aRe * aRe + aIm * aIm;
      if (pB > 1e-6 || pA > 1e-6) {
        changes.push({
          bitstring: i.toString(2).padStart(circuit.numQubits, '0'),
          beforeRe: bRe,
          beforeIm: bIm,
          afterRe: aRe,
          afterIm: aIm,
          probBefore: pB,
          probAfter: pA,
          deltaProb: pA - pB,
          phaseBefore: Math.atan2(bIm, bRe),
          phaseAfter: Math.atan2(aIm, aRe),
        });
      }
    }

    const matrix = def.isUnitary ? getGateMatrix(op.gate, op.params) : null;

    return {
      op,
      def,
      stepBefore,
      stepAfter,
      changes: changes.slice(0, 24),
      totalNonZero: changes.length,
      matrix,
    };
  }, [timeline, ops, selectedOpId, circuit.numQubits]);

  if (ops.length === 0) {
    return (
      <div style={{ color: 'var(--psi-text-muted)', fontSize: 13 }}>
        Add gates to the circuit to inspect individual gate transformations with the Quantum Microscope.
      </div>
    );
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Gate selector strip */}
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, alignItems: 'center' }}>
        <span style={{ fontSize: 12, color: 'var(--psi-text-muted)', marginRight: 4 }}>
          Inspect gate:
        </span>
        {ops.map((op, idx) => {
          const active = inspection?.op.id === op.id;
          return (
            <button
              key={op.id}
              type="button"
              className={`psi-btn psi-btn-sm font-mono ${active ? 'psi-btn-primary' : ''}`}
              onClick={() => onSelectOp(op.id)}
            >
              #{idx + 1} {op.gate}({op.qubits.join(',')})
            </button>
          );
        })}
      </div>

      {inspection && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 16 }}>
          {/* Explanation + Gate Matrix */}
          <div className="psi-panel-elevated" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <strong className="font-serif" style={{ fontSize: 18 }}>
                {inspection.def.name}
              </strong>
              <span className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-accent-gold)' }}>
                Qubits: q[{inspection.op.qubits.join(', ')}]
              </span>
            </div>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--psi-text-secondary)' }}>
              {inspection.def.explanation}
            </p>
            {inspection.op.params && inspection.op.params.length > 0 && (
              <div className="font-mono" style={{ fontSize: 12, color: 'var(--psi-text-primary)' }}>
                Parameters:{' '}
                {inspection.op.params
                  .map((p, idx) => `${inspection.def.paramNames[idx] ?? `p${idx}`} = ${p.toFixed(4)} rad`)
                  .join(', ')}
              </div>
            )}
            {showMathDetail && (
              <div style={{ borderTop: '1px solid var(--psi-border)', paddingTop: 10 }}>
                <MathTex math={inspection.def.latex} display />
                {inspection.matrix && inspection.matrix.rows <= 4 && (
                  <div style={{ marginTop: 8, overflowX: 'auto' }}>
                    <div style={{ fontSize: 11, color: 'var(--psi-text-muted)', marginBottom: 4 }}>
                      Numerical Unitary Matrix ({inspection.matrix.rows}×{inspection.matrix.cols})
                    </div>
                    <table className="psi-table font-mono" style={{ fontSize: 11 }}>
                      <tbody>
                        {Array.from({ length: inspection.matrix.rows }, (_, r) => (
                          <tr key={r}>
                            {Array.from({ length: inspection.matrix!.cols }, (__, col) => (
                              <td key={col} style={{ padding: '4px 8px' }}>
                                {formatComplex(matGet(inspection.matrix!, r, col), 3)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Before vs After State Comparison */}
          <div className="psi-panel-elevated" style={{ padding: 14, overflowX: 'auto' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
              <span style={{ fontSize: 12.5, fontWeight: 500 }}>
                Amplitude, Probability &amp; Phase Transition
              </span>
              <span className="font-mono" style={{ fontSize: 11, color: 'var(--psi-text-muted)' }}>
                {inspection.stepAfter.applied ? 'Applied' : 'Skipped (condition false)'}
              </span>
            </div>

            <table className="psi-table font-mono" style={{ fontSize: 11.5 }}>
              <thead>
                <tr>
                  <th>Basis</th>
                  <th>Before</th>
                  <th>After</th>
                  <th>ΔP</th>
                  <th>ΔPhase</th>
                </tr>
              </thead>
              <tbody>
                {inspection.changes.map((row) => {
                  const dPhase = row.phaseAfter - row.phaseBefore;
                  return (
                    <tr key={row.bitstring}>
                      <td>|{row.bitstring}⟩</td>
                      <td>{formatComplex({ re: row.beforeRe, im: row.beforeIm }, 3)}</td>
                      <td>{formatComplex({ re: row.afterRe, im: row.afterIm }, 3)}</td>
                      <td
                        style={{
                          color:
                            Math.abs(row.deltaProb) < 1e-4
                              ? 'var(--psi-text-muted)'
                              : row.deltaProb > 0
                                ? 'var(--psi-accent-sage)'
                                : 'var(--psi-accent-coral)',
                        }}
                      >
                        {row.deltaProb >= 0 ? '+' : ''}
                        {(row.deltaProb * 100).toFixed(1)}%
                      </td>
                      <td style={{ color: 'var(--psi-text-secondary)' }}>
                        {Math.abs(dPhase) < 1e-3 ? '0' : `${dPhase >= 0 ? '+' : ''}${dPhase.toFixed(2)} rad`}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            {inspection.totalNonZero > inspection.changes.length && (
              <div style={{ fontSize: 11, color: 'var(--psi-text-muted)', marginTop: 8 }}>
                Showing first {inspection.changes.length} of {inspection.totalNonZero} active basis states.
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
