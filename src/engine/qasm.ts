import { GATE_DEFINITIONS, GateId } from './gates';
import {
  CircuitOperation,
  ClassicalCondition,
  MAX_IDEAL_QUBITS,
  QuantumCircuit,
  assignColumns,
  createOperationId,
  sortOperationsByColumn,
} from './circuit';

export interface QasmParseError {
  readonly line: number;
  readonly column: number;
  readonly message: string;
}

export interface QasmParseResult {
  readonly success: boolean;
  readonly circuit: QuantumCircuit | null;
  readonly errors: readonly QasmParseError[];
  readonly warnings: readonly string[];
}

const QASM_TO_GATE: Record<string, GateId> = {
  id: 'I',
  x: 'X',
  y: 'Y',
  z: 'Z',
  h: 'H',
  s: 'S',
  sdg: 'SDG',
  t: 'T',
  tdg: 'TDG',
  rx: 'RX',
  ry: 'RY',
  rz: 'RZ',
  u1: 'U1',
  u2: 'U2',
  u3: 'U3',
  cx: 'CX',
  cy: 'CY',
  cz: 'CZ',
  ch: 'CH',
  swap: 'SWAP',
  cp: 'CP',
  cu1: 'CP',
  ccx: 'CCX',
  cswap: 'CSWAP',
};

/**
 * Safe recursive-descent arithmetic expression evaluator for OpenQASM angle expressions
 * (supports numbers, pi, +, -, *, /, parentheses — zero eval/Function usage).
 */
function evaluateAngleExpression(expr: string): number {
  let pos = 0;
  const s = expr.replace(/\s+/g, '');

  function parseExpr(): number {
    let val = parseTerm();
    while (pos < s.length && (s[pos] === '+' || s[pos] === '-')) {
      const op = s[pos++];
      const rhs = parseTerm();
      val = op === '+' ? val + rhs : val - rhs;
    }
    return val;
  }

  function parseTerm(): number {
    let val = parseFactor();
    while (pos < s.length && (s[pos] === '*' || s[pos] === '/')) {
      const op = s[pos++];
      const rhs = parseFactor();
      if (op === '/') {
        if (rhs === 0) throw new Error('Division by zero in angle expression.');
        val /= rhs;
      } else {
        val *= rhs;
      }
    }
    return val;
  }

  function parseFactor(): number {
    if (pos >= s.length) throw new Error('Unexpected end of angle expression.');
    if (s[pos] === '+') {
      pos++;
      return parseFactor();
    }
    if (s[pos] === '-') {
      pos++;
      return -parseFactor();
    }
    if (s[pos] === '(') {
      pos++;
      const val = parseExpr();
      if (s[pos] !== ')') throw new Error('Unmatched "(" in angle expression.');
      pos++;
      return val;
    }
    if (s.slice(pos, pos + 2).toLowerCase() === 'pi') {
      pos += 2;
      return Math.PI;
    }
    const numMatch = s.slice(pos).match(/^(\d+(\.\d*)?|\.\d+)([eE][+-]?\d+)?/);
    if (!numMatch) {
      throw new Error(`Unexpected token "${s.slice(pos)}" in angle expression.`);
    }
    pos += numMatch[0].length;
    return Number(numMatch[0]);
  }

  const result = parseExpr();
  if (pos !== s.length || !Number.isFinite(result)) {
    throw new Error(`Invalid angle expression "${expr}".`);
  }
  return result;
}

function splitTopLevelCommas(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    if (str[i] === '(') depth++;
    else if (str[i] === ')') depth--;
    else if (str[i] === ',' && depth === 0) {
      parts.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }
  const tail = str.slice(start).trim();
  if (tail.length > 0) parts.push(tail);
  return parts;
}

export function parseOpenQASM(source: string, circuitName = 'OpenQASM Circuit'): QasmParseResult {
  const errors: QasmParseError[] = [];
  const warnings: string[] = [];

  // Strip // line comments while preserving line numbers
  const rawLines = source.split(/\r?\n/);
  const cleanedLines = rawLines.map((line) => {
    const idx = line.indexOf('//');
    return idx >= 0 ? line.slice(0, idx) : line;
  });

  // Tokenize into semicolon-terminated statements with starting line numbers
  const statements: Array<{ text: string; line: number }> = [];
  let buffer = '';
  let startLine = 1;

  for (let i = 0; i < cleanedLines.length; i++) {
    const trimmed = cleanedLines[i].trim();
    if (!trimmed) continue;
    if (!buffer) startLine = i + 1;
    buffer += (buffer ? ' ' : '') + trimmed;
    while (buffer.includes(';')) {
      const semiIdx = buffer.indexOf(';');
      const stmt = buffer.slice(0, semiIdx).trim();
      if (stmt) statements.push({ text: stmt, line: startLine });
      buffer = buffer.slice(semiIdx + 1).trim();
      startLine = i + 1;
    }
  }
  if (buffer.trim()) {
    errors.push({
      line: startLine,
      column: 1,
      message: 'Missing trailing semicolon ";" at end of statement.',
    });
  }

  let hasHeader = false;
  const qregs = new Map<string, { offset: number; size: number }>();
  const cregs = new Map<string, { offset: number; size: number }>();
  let totalQubits = 0;
  let totalClbits = 0;
  const operations: CircuitOperation[] = [];

  const resolveQubitArg = (arg: string, line: number): number[] | null => {
    const idxMatch = arg.match(/^([a-zA-Z_]\w*)\[(\d+)\]$/);
    if (idxMatch) {
      const reg = qregs.get(idxMatch[1]);
      const idx = Number(idxMatch[2]);
      if (!reg) {
        errors.push({ line, column: 1, message: `Undeclared quantum register "${idxMatch[1]}".` });
        return null;
      }
      if (idx < 0 || idx >= reg.size) {
        errors.push({ line, column: 1, message: `Qubit index ${arg} out of bounds [0, ${reg.size - 1}].` });
        return null;
      }
      return [reg.offset + idx];
    }
    const wholeMatch = arg.match(/^([a-zA-Z_]\w*)$/);
    if (wholeMatch) {
      const reg = qregs.get(wholeMatch[1]);
      if (!reg) {
        errors.push({ line, column: 1, message: `Undeclared quantum register "${wholeMatch[1]}".` });
        return null;
      }
      return Array.from({ length: reg.size }, (_, k) => reg.offset + k);
    }
    errors.push({ line, column: 1, message: `Invalid qubit reference "${arg}".` });
    return null;
  };

  const resolveClbitArg = (arg: string, line: number): number[] | null => {
    const idxMatch = arg.match(/^([a-zA-Z_]\w*)\[(\d+)\]$/);
    if (idxMatch) {
      const reg = cregs.get(idxMatch[1]);
      const idx = Number(idxMatch[2]);
      if (!reg) {
        errors.push({ line, column: 1, message: `Undeclared classical register "${idxMatch[1]}".` });
        return null;
      }
      if (idx < 0 || idx >= reg.size) {
        errors.push({ line, column: 1, message: `Classical bit index ${arg} out of bounds [0, ${reg.size - 1}].` });
        return null;
      }
      return [reg.offset + idx];
    }
    const wholeMatch = arg.match(/^([a-zA-Z_]\w*)$/);
    if (wholeMatch) {
      const reg = cregs.get(wholeMatch[1]);
      if (!reg) {
        errors.push({ line, column: 1, message: `Undeclared classical register "${wholeMatch[1]}".` });
        return null;
      }
      return Array.from({ length: reg.size }, (_, k) => reg.offset + k);
    }
    errors.push({ line, column: 1, message: `Invalid classical bit reference "${arg}".` });
    return null;
  };

  for (const stmt of statements) {
    const text = stmt.text.trim();
    const line = stmt.line;

    if (/^OPENQASM\s+2\.0$/i.test(text)) {
      hasHeader = true;
      continue;
    }
    if (/^OPENQASM\s+/i.test(text)) {
      errors.push({ line, column: 1, message: `Unsupported OpenQASM version in "${text}". Psi supports OpenQASM 2.0.` });
      continue;
    }
    if (/^include\s+"qelib1\.inc"$/i.test(text)) {
      continue;
    }
    if (/^include\s+/i.test(text)) {
      warnings.push(`Line ${line}: Custom include "${text}" ignored; built-in qelib1.inc gates are preloaded.`);
      continue;
    }
    if (/^(gate|opaque)\s+/i.test(text)) {
      errors.push({
        line,
        column: 1,
        message: 'Custom "gate" or "opaque" definitions are not supported in this OpenQASM 2.0 subset.',
      });
      continue;
    }

    const qregMatch = text.match(/^qreg\s+([a-zA-Z_]\w*)\[(\d+)\]$/);
    if (qregMatch) {
      const name = qregMatch[1];
      const size = Number(qregMatch[2]);
      if (qregs.has(name)) {
        errors.push({ line, column: 1, message: `Duplicate qreg "${name}".` });
      } else if (size < 1 || totalQubits + size > MAX_IDEAL_QUBITS) {
        errors.push({
          line,
          column: 1,
          message: `Total qubits (${totalQubits + size}) must be between 1 and ${MAX_IDEAL_QUBITS}.`,
        });
      } else {
        qregs.set(name, { offset: totalQubits, size });
        totalQubits += size;
      }
      continue;
    }

    const cregMatch = text.match(/^creg\s+([a-zA-Z_]\w*)\[(\d+)\]$/);
    if (cregMatch) {
      const name = cregMatch[1];
      const size = Number(cregMatch[2]);
      if (cregs.has(name)) {
        errors.push({ line, column: 1, message: `Duplicate creg "${name}".` });
      } else if (size < 1 || totalClbits + size > MAX_IDEAL_QUBITS) {
        errors.push({
          line,
          column: 1,
          message: `Total classical bits (${totalClbits + size}) must be between 1 and ${MAX_IDEAL_QUBITS}.`,
        });
      } else {
        cregs.set(name, { offset: totalClbits, size });
        totalClbits += size;
      }
      continue;
    }

    // Optional classical condition: if (c == 1) or if (c[0] == 1)
    let condition: ClassicalCondition | undefined;
    let body = text;
    const ifMatch = text.match(/^if\s*\(\s*([a-zA-Z_]\w*(?:\[\d+\])?)\s*==\s*(\d+)\s*\)\s+(.+)$/);
    if (ifMatch) {
      const condTarget = ifMatch[1];
      const condVal = Number(ifMatch[2]);
      body = ifMatch[3].trim();
      const bitMatch = condTarget.match(/^([a-zA-Z_]\w*)\[(\d+)\]$/);
      if (bitMatch) {
        const reg = cregs.get(bitMatch[1]);
        const idx = Number(bitMatch[2]);
        if (!reg || idx < 0 || idx >= reg.size) {
          errors.push({ line, column: 1, message: `Invalid classical bit "${condTarget}" in if-condition.` });
          continue;
        }
        if (condVal !== 0 && condVal !== 1) {
          errors.push({ line, column: 1, message: `Single-bit condition value must be 0 or 1.` });
          continue;
        }
        condition = { kind: 'bit', clbit: reg.offset + idx, value: condVal };
      } else {
        const reg = cregs.get(condTarget);
        if (!reg) {
          errors.push({ line, column: 1, message: `Undeclared classical register "${condTarget}" in if-condition.` });
          continue;
        }
        if (reg.size === 1 && (condVal === 0 || condVal === 1)) {
          condition = { kind: 'bit', clbit: reg.offset, value: condVal };
        } else if (cregs.size === 1 && reg.offset === 0) {
          condition = { kind: 'register', value: condVal };
        } else {
          // Map single-register check when multiple registers exist: support single-bit or full register
          if (reg.size === 1) {
            condition = { kind: 'bit', clbit: reg.offset, value: condVal ? 1 : 0 };
          } else {
            condition = { kind: 'register', value: condVal };
          }
        }
      }
    }

    // measure q[i] -> c[j]
    const measMatch = body.match(/^measure\s+(.+?)\s*->\s*(.+)$/);
    if (measMatch) {
      const qs = resolveQubitArg(measMatch[1].trim(), line);
      const cs = resolveClbitArg(measMatch[2].trim(), line);
      if (qs && cs) {
        if (qs.length !== cs.length) {
          errors.push({ line, column: 1, message: `Mismatched register lengths in measure "${body}".` });
        } else {
          for (let k = 0; k < qs.length; k++) {
            operations.push({
              id: createOperationId('qasm'),
              gate: 'MEASURE',
              qubits: [qs[k]],
              clbit: cs[k],
              condition,
            });
          }
        }
      }
      continue;
    }

    // reset q[i]
    const resetMatch = body.match(/^reset\s+(.+)$/);
    if (resetMatch) {
      const qs = resolveQubitArg(resetMatch[1].trim(), line);
      if (qs) {
        for (const q of qs) {
          operations.push({
            id: createOperationId('qasm'),
            gate: 'RESET',
            qubits: [q],
            condition,
          });
        }
      }
      continue;
    }

    // barrier q[0], q[1]
    const barrierMatch = body.match(/^barrier\s+(.+)$/);
    if (barrierMatch) {
      const argParts = splitTopLevelCommas(barrierMatch[1]);
      const allQ: number[] = [];
      for (const p of argParts) {
        const qs = resolveQubitArg(p, line);
        if (qs) allQ.push(...qs);
      }
      const uniqueQ = Array.from(new Set(allQ));
      if (uniqueQ.length > 0) {
        operations.push({
          id: createOperationId('qasm'),
          gate: 'BARRIER',
          qubits: uniqueQ,
        });
      }
      continue;
    }

    // Gate call: name(p1, p2) q1, q2
    const gateMatch = body.match(/^([a-zA-Z_]\w*)(?:\(([^)]*)\))?\s+(.+)$/);
    if (gateMatch) {
      const rawName = gateMatch[1].toLowerCase();
      const paramStr = gateMatch[2];
      const argsStr = gateMatch[3];
      const gateId = QASM_TO_GATE[rawName];
      if (!gateId) {
        errors.push({ line, column: 1, message: `Unsupported or unknown OpenQASM gate "${rawName}".` });
        continue;
      }

      const def = GATE_DEFINITIONS[gateId];
      let params: number[] = [];
      if (paramStr !== undefined && paramStr.trim().length > 0) {
        const rawParams = splitTopLevelCommas(paramStr);
        try {
          params = rawParams.map((p) => evaluateAngleExpression(p));
        } catch (err) {
          errors.push({
            line,
            column: 1,
            message: err instanceof Error ? err.message : 'Invalid parameter expression.',
          });
          continue;
        }
      }

      if (params.length !== def.paramNames.length) {
        errors.push({
          line,
          column: 1,
          message: `Gate "${rawName}" expects ${def.paramNames.length} parameter(s), got ${params.length}.`,
        });
        continue;
      }

      const argParts = splitTopLevelCommas(argsStr);
      if (argParts.length !== def.numQubits) {
        errors.push({
          line,
          column: 1,
          message: `Gate "${rawName}" expects ${def.numQubits} qubit argument(s), got ${argParts.length}.`,
        });
        continue;
      }

      const resolvedArgs: number[][] = [];
      let argOk = true;
      for (const a of argParts) {
        const qs = resolveQubitArg(a, line);
        if (!qs) {
          argOk = false;
          break;
        }
        resolvedArgs.push(qs);
      }
      if (!argOk) continue;

      // Support broadcast if all arguments are single qubits or matching-length registers
      const maxLen = Math.max(...resolvedArgs.map((r) => r.length));
      if (!resolvedArgs.every((r) => r.length === 1 || r.length === maxLen)) {
        errors.push({ line, column: 1, message: `Incompatible register sizes in "${body}".` });
        continue;
      }

      for (let idx = 0; idx < maxLen; idx++) {
        const qubits = resolvedArgs.map((r) => (r.length === 1 ? r[0] : r[idx]));
        if (new Set(qubits).size !== qubits.length) {
          errors.push({ line, column: 1, message: `Gate "${rawName}" cannot target the same qubit twice.` });
          break;
        }
        operations.push({
          id: createOperationId('qasm'),
          gate: gateId,
          qubits,
          params: params.length > 0 ? params : undefined,
          condition,
        });
      }
      continue;
    }

    errors.push({ line, column: 1, message: `Unrecognized OpenQASM statement: "${text}".` });
  }

  if (!hasHeader) {
    warnings.push('Missing "OPENQASM 2.0;" header; parsed assuming OpenQASM 2.0 syntax.');
  }
  if (totalQubits === 0 && errors.length === 0) {
    errors.push({ line: 1, column: 1, message: 'Circuit must declare at least one quantum register (qreg q[n];).' });
  }

  if (errors.length > 0) {
    return { success: false, circuit: null, errors, warnings };
  }

  const circuit: QuantumCircuit = {
    id: createOperationId('circ'),
    name: circuitName,
    numQubits: totalQubits,
    numClassicalBits: Math.max(totalClbits, totalQubits),
    operations: assignColumns(operations),
    seed: 42,
  };

  return { success: true, circuit, errors: [], warnings };
}

function formatAngle(rad: number): string {
  const ratio = rad / Math.PI;
  if (Math.abs(rad) < 1e-12) return '0';
  const common: Array<[number, string]> = [
    [1, 'pi'],
    [-1, '-pi'],
    [0.5, 'pi/2'],
    [-0.5, '-pi/2'],
    [0.25, 'pi/4'],
    [-0.25, '-pi/4'],
    [0.75, '3*pi/4'],
    [-0.75, '-3*pi/4'],
    [1 / 3, 'pi/3'],
    [-1 / 3, '-pi/3'],
    [2, '2*pi'],
  ];
  for (const [r, label] of common) {
    if (Math.abs(ratio - r) < 1e-6) return label;
  }
  return Number(rad.toFixed(6)).toString();
}

export function circuitToOpenQASM(circuit: QuantumCircuit): string {
  const lines: string[] = [
    'OPENQASM 2.0;',
    'include "qelib1.inc";',
    `qreg q[${circuit.numQubits}];`,
  ];
  const nClbits = Math.max(1, circuit.numClassicalBits);
  lines.push(`creg c[${nClbits}];`);
  lines.push('');

  const sorted = sortOperationsByColumn(circuit.operations);
  for (const op of sorted) {
    const def = GATE_DEFINITIONS[op.gate];
    let prefix = '';
    if (op.condition) {
      if (op.condition.kind === 'bit') {
        prefix = `if (c[${op.condition.clbit}] == ${op.condition.value}) `;
      } else {
        prefix = `if (c == ${op.condition.value}) `;
      }
    }

    if (op.gate === 'MEASURE') {
      const cIdx = op.clbit ?? op.qubits[0];
      lines.push(`${prefix}measure q[${op.qubits[0]}] -> c[${cIdx}];`);
      continue;
    }
    if (op.gate === 'RESET') {
      lines.push(`${prefix}reset q[${op.qubits[0]}];`);
      continue;
    }
    if (op.gate === 'BARRIER') {
      lines.push(`barrier ${op.qubits.map((q) => `q[${q}]`).join(', ')};`);
      continue;
    }

    const qasmGate = def.qasmName ?? op.gate.toLowerCase();
    const paramPart =
      op.params && op.params.length > 0
        ? `(${op.params.map((p) => formatAngle(p)).join(', ')})`
        : '';
    const qPart = op.qubits.map((q) => `q[${q}]`).join(', ');
    lines.push(`${prefix}${qasmGate}${paramPart} ${qPart};`);
  }

  return lines.join('\n');
}

export function circuitToQiskitPython(circuit: QuantumCircuit): string {
  const lines: string[] = [
    '# Generated by Psi (ψ) — Open-source Quantum Computing Simulator',
    '# Note: Psi displays bitstrings in wire order |q_0 q_1 ... q_{n-1}>.',
    '# Qiskit prints bitstrings in reverse qubit order (c_{n-1}...c_0).',
    'from qiskit import QuantumCircuit',
    'from qiskit.quantum_info import Statevector',
    'import math',
    '',
    `qc = QuantumCircuit(${circuit.numQubits}, ${Math.max(1, circuit.numClassicalBits)})`,
    '',
  ];

  const sorted = sortOperationsByColumn(circuit.operations);
  for (const op of sorted) {
    const params = op.params?.map((p) => Number(p.toFixed(6)).toString()) ?? [];
    const args = op.qubits.join(', ');
    let stmt = '';
    switch (op.gate) {
      case 'I':
        stmt = `qc.id(${args})`;
        break;
      case 'X':
      case 'Y':
      case 'Z':
      case 'H':
      case 'S':
      case 'SDG':
      case 'T':
      case 'TDG':
      case 'CX':
      case 'CY':
      case 'CZ':
      case 'CH':
      case 'SWAP':
      case 'CCX':
      case 'CSWAP':
        stmt = `qc.${op.gate.toLowerCase()}(${args})`;
        break;
      case 'RX':
      case 'RY':
      case 'RZ':
      case 'CP':
        stmt = `qc.${op.gate.toLowerCase()}(${params[0]}, ${args})`;
        break;
      case 'U1':
        stmt = `qc.p(${params[0]}, ${args})`;
        break;
      case 'U2':
        stmt = `qc.u(math.pi/2, ${params[0]}, ${params[1]}, ${args})`;
        break;
      case 'U3':
        stmt = `qc.u(${params[0]}, ${params[1]}, ${params[2]}, ${args})`;
        break;
      case 'MEASURE':
        stmt = `qc.measure(${op.qubits[0]}, ${op.clbit ?? op.qubits[0]})`;
        break;
      case 'RESET':
        stmt = `qc.reset(${op.qubits[0]})`;
        break;
      case 'BARRIER':
        stmt = `qc.barrier(${args})`;
        break;
    }

    if (op.condition && op.condition.kind === 'bit') {
      lines.push(`with qc.if_test((qc.clbits[${op.condition.clbit}], ${op.condition.value})):`);
      lines.push(`    ${stmt}`);
    } else {
      lines.push(stmt);
    }
  }

  lines.push('');
  lines.push('print(qc.draw(output="text"))');
  lines.push('# For ideal pre-measurement statevector (if circuit has no mid-circuit measurement/reset):');
  lines.push('# sv = Statevector.from_instruction(qc.remove_final_measurements(inplace=False))');
  lines.push('# print(sv.probabilities_dict())');
  return lines.join('\n');
}
