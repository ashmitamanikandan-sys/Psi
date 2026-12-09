import React from 'react';
import { QuantumCircuit, sortOperationsByColumn } from '../engine/circuit';
import { GATE_DEFINITIONS } from '../engine/gates';

interface CircuitDiagramSvgProps {
  circuit: QuantumCircuit;
  highlightOpId?: string | null;
  onSelectOp?: (opId: string) => void;
}

export const CircuitDiagramSvg: React.FC<CircuitDiagramSvgProps> = ({
  circuit,
  highlightOpId,
  onSelectOp,
}) => {
  const ops = sortOperationsByColumn(circuit.operations);
  const maxCol = ops.reduce((m, o) => Math.max(m, o.column ?? 0), 0);
  const numCols = Math.max(1, maxCol + 1);
  const colW = 58;
  const rowH = 42;
  const leftPad = 48;
  const topPad = 24;
  const width = Math.max(360, leftPad + numCols * colW + 24);
  const height = topPad + circuit.numQubits * rowH + 16;

  return (
    <div style={{ overflowX: 'auto', border: '1px solid var(--psi-border)', background: 'var(--psi-bg-primary)', borderRadius: 3 }}>
      <svg
        width={width}
        height={height}
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`Quantum circuit diagram: ${circuit.name}`}
      >
        {/* Qubit wires */}
        {Array.from({ length: circuit.numQubits }, (_, q) => {
          const y = topPad + q * rowH + rowH / 2;
          return (
            <g key={q}>
              <text
                x={12}
                y={y + 4}
                fill="#B8B0A1"
                fontSize={12}
                fontFamily="JetBrains Mono, monospace"
              >
                q[{q}]
              </text>
              <line x1={leftPad} y1={y} x2={width - 14} y2={y} stroke="#3B3935" strokeWidth={1.2} />
            </g>
          );
        })}

        {/* Operations */}
        {ops.map((op) => {
          const col = op.column ?? 0;
          const x = leftPad + col * colW + colW / 2;
          const def = GATE_DEFINITIONS[op.gate];
          const isSelected = highlightOpId === op.id;

          if (op.gate === 'BARRIER') {
            const minQ = Math.min(...op.qubits);
            const maxQ = Math.max(...op.qubits);
            const y1 = topPad + minQ * rowH + 8;
            const y2 = topPad + maxQ * rowH + rowH - 8;
            return (
              <line
                key={op.id}
                x1={x}
                y1={y1}
                x2={x}
                y2={y2}
                stroke="#AAA69D"
                strokeWidth={1.5}
                strokeDasharray="4 4"
              />
            );
          }

          const minQ = Math.min(...op.qubits);
          const maxQ = Math.max(...op.qubits);
          const yTop = topPad + minQ * rowH + rowH / 2;
          const yBot = topPad + maxQ * rowH + rowH / 2;

          return (
            <g
              key={op.id}
              onClick={onSelectOp ? () => onSelectOp(op.id) : undefined}
              style={{ cursor: onSelectOp ? 'pointer' : 'default' }}
            >
              {op.qubits.length > 1 && (
                <line x1={x} y1={yTop} x2={x} y2={yBot} stroke="#B8B0A1" strokeWidth={1.4} />
              )}

              {op.gate === 'SWAP' || op.gate === 'CSWAP' ? (
                op.qubits.map((q, idx) => {
                  const y = topPad + q * rowH + rowH / 2;
                  if (op.gate === 'CSWAP' && idx === 0) {
                    return <circle key={q} cx={x} cy={y} r={4.5} fill="#D4B475" />;
                  }
                  return (
                    <g key={q} stroke={isSelected ? '#D4B475' : '#F1E9D8'} strokeWidth={1.8}>
                      <line x1={x - 6} y1={y - 6} x2={x + 6} y2={y + 6} />
                      <line x1={x + 6} y1={y - 6} x2={x - 6} y2={y + 6} />
                    </g>
                  );
                })
              ) : (
                op.qubits.map((q, idx) => {
                  const y = topPad + q * rowH + rowH / 2;
                  const isControl = idx < def.numControls;
                  if (isControl) {
                    return <circle key={q} cx={x} cy={y} r={4.5} fill="#D4B475" />;
                  }
                  const boxColor =
                    op.gate === 'MEASURE'
                      ? '#242422'
                      : op.gate === 'RESET'
                        ? '#242422'
                        : '#191918';
                  const strokeColor = isSelected ? '#D4B475' : '#6B655A';
                  const symbol =
                    op.gate === 'CX' || op.gate === 'CCX'
                      ? '⊕'
                      : op.gate === 'CP'
                        ? 'P'
                        : def.symbol;

                  return (
                    <g key={q}>
                      <rect
                        x={x - 16}
                        y={y - 14}
                        width={32}
                        height={28}
                        rx={3}
                        fill={boxColor}
                        stroke={strokeColor}
                        strokeWidth={isSelected ? 1.8 : 1.2}
                      />
                      <text
                        x={x}
                        y={y + 4}
                        textAnchor="middle"
                        fill="#F1E9D8"
                        fontSize={symbol.length > 2 ? 10 : 12}
                        fontFamily="JetBrains Mono, monospace"
                      >
                        {symbol}
                      </text>
                      {op.condition && (
                        <text
                          x={x}
                          y={y + 22}
                          textAnchor="middle"
                          fill="#D4B475"
                          fontSize={8.5}
                          fontFamily="JetBrains Mono, monospace"
                        >
                          if
                        </text>
                      )}
                    </g>
                  );
                })
              )}
            </g>
          );
        })}
      </svg>
    </div>
  );
};
