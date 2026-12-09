import { GATE_DEFINITIONS, GateId } from './gates';

export const MAX_IDEAL_QUBITS = 12;
export const MAX_NOISY_QUBITS = 6;
export const MAX_SHOTS = 100_000;

export type ClassicalCondition =
  | {
      readonly kind: 'bit';
      readonly clbit: number;
      readonly value: 0 | 1;
    }
  | {
      readonly kind: 'register';
      readonly value: number;
    };

export interface CircuitOperation {
  readonly id: string;
  readonly gate: GateId;
  /** Ordered qubit indices: controls first, then targets. For BARRIER, all affected qubits. */
  readonly qubits: readonly number[];
  /** Optional parameter values in radians (for RX, RY, RZ, U1, U2, U3, CP). */
  readonly params?: readonly number[];
  /** Classical bit index written by MEASURE. */
  readonly clbit?: number;
  /** Optional column index for visual layout in the Composer. */
  readonly column?: number;
  /** Optional classical feed-forward condition (e.g., for teleportation). */
  readonly condition?: ClassicalCondition;
}

export interface QuantumCircuit {
  readonly id: string;
  readonly name: string;
  readonly description?: string;
  readonly numQubits: number;
  readonly numClassicalBits: number;
  readonly operations: readonly CircuitOperation[];
  readonly seed?: number | string;
}

export interface CircuitValidationResult {
  readonly valid: boolean;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
}

export function createOperationId(prefix = 'op'): string {
  return `${prefix}_${Math.random().toString(36).slice(2, 10)}`;
}

export function createEmptyCircuit(
  numQubits = 2,
  name = 'Untitled Circuit',
  numClassicalBits = numQubits
): QuantumCircuit {
  return {
    id: createOperationId('circ'),
    name,
    numQubits,
    numClassicalBits,
    operations: [],
    seed: 42,
  };
}

export function validateCircuit(
  circuit: QuantumCircuit,
  maxQubits = MAX_IDEAL_QUBITS
): CircuitValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!Number.isInteger(circuit.numQubits) || circuit.numQubits < 1 || circuit.numQubits > maxQubits) {
    errors.push(`Qubit count must be an integer between 1 and ${maxQubits} (received ${circuit.numQubits}).`);
  }
  if (
    !Number.isInteger(circuit.numClassicalBits) ||
    circuit.numClassicalBits < 0 ||
    circuit.numClassicalBits > MAX_IDEAL_QUBITS
  ) {
    errors.push(`Classical bit count must be between 0 and ${MAX_IDEAL_QUBITS}.`);
  }

  for (let i = 0; i < circuit.operations.length; i++) {
    const op = circuit.operations[i];
    const def = GATE_DEFINITIONS[op.gate];
    if (!def) {
      errors.push(`Operation #${i + 1}: unknown gate "${String(op.gate)}".`);
      continue;
    }

    if (op.gate === 'BARRIER') {
      if (op.qubits.length === 0) {
        errors.push(`Operation #${i + 1} (BARRIER): must reference at least one qubit.`);
      }
    } else if (op.qubits.length !== def.numQubits) {
      errors.push(
        `Operation #${i + 1} (${op.gate}): expected ${def.numQubits} qubit(s), got ${op.qubits.length}.`
      );
    }

    const seenQubits = new Set<number>();
    for (const q of op.qubits) {
      if (!Number.isInteger(q) || q < 0 || q >= circuit.numQubits) {
        errors.push(`Operation #${i + 1} (${op.gate}): qubit index ${q} out of bounds [0, ${circuit.numQubits - 1}].`);
      }
      if (seenQubits.has(q)) {
        errors.push(`Operation #${i + 1} (${op.gate}): duplicate qubit index ${q}.`);
      }
      seenQubits.add(q);
    }

    const expectedParams = def.paramNames.length;
    const providedParams = op.params?.length ?? 0;
    if (expectedParams > 0) {
      if (providedParams !== expectedParams) {
        errors.push(
          `Operation #${i + 1} (${op.gate}): expected ${expectedParams} parameter(s), got ${providedParams}.`
        );
      } else if (op.params) {
        for (let pIdx = 0; pIdx < op.params.length; pIdx++) {
          if (!Number.isFinite(op.params[pIdx])) {
            errors.push(`Operation #${i + 1} (${op.gate}): parameter #${pIdx + 1} is not finite.`);
          }
        }
      }
    } else if (providedParams > 0) {
      warnings.push(`Operation #${i + 1} (${op.gate}): unexpected parameters will be ignored.`);
    }

    if (op.gate === 'MEASURE') {
      const cBit = op.clbit ?? op.qubits[0];
      if (!Number.isInteger(cBit) || cBit < 0 || cBit >= circuit.numClassicalBits) {
        errors.push(
          `Operation #${i + 1} (MEASURE): classical bit index ${cBit} out of bounds [0, ${circuit.numClassicalBits - 1}].`
        );
      }
    }

    if (op.condition) {
      if (op.condition.kind === 'bit') {
        if (
          !Number.isInteger(op.condition.clbit) ||
          op.condition.clbit < 0 ||
          op.condition.clbit >= circuit.numClassicalBits
        ) {
          errors.push(`Operation #${i + 1} (${op.gate}): condition clbit ${op.condition.clbit} out of bounds.`);
        }
      } else if (op.condition.kind === 'register') {
        if (!Number.isInteger(op.condition.value) || op.condition.value < 0) {
          errors.push(`Operation #${i + 1} (${op.gate}): invalid classical register condition value.`);
        }
      }
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

/**
 * Computes circuit depth (critical-path length across qubit wires, excluding BARRIER).
 */
export function computeCircuitDepth(circuit: QuantumCircuit): number {
  const wireDepth = new Array<number>(circuit.numQubits).fill(0);
  let maxDepth = 0;
  for (const op of circuit.operations) {
    if (op.gate === 'BARRIER') {
      let barrierDepth = 0;
      for (const q of op.qubits) {
        if (q >= 0 && q < circuit.numQubits) {
          barrierDepth = Math.max(barrierDepth, wireDepth[q]);
        }
      }
      for (const q of op.qubits) {
        if (q >= 0 && q < circuit.numQubits) {
          wireDepth[q] = barrierDepth;
        }
      }
      continue;
    }
    let layer = 0;
    for (const q of op.qubits) {
      if (q >= 0 && q < circuit.numQubits) {
        layer = Math.max(layer, wireDepth[q]);
      }
    }
    const nextLayer = layer + 1;
    for (const q of op.qubits) {
      if (q >= 0 && q < circuit.numQubits) {
        wireDepth[q] = nextLayer;
      }
    }
    if (nextLayer > maxDepth) {
      maxDepth = nextLayer;
    }
  }
  return maxDepth;
}

/**
 * Normalizes column assignments if any operations lack explicit columns,
 * or compacts operations while preserving chronological gate order per qubit.
 */
export function assignColumns(operations: readonly CircuitOperation[]): CircuitOperation[] {
  const wireNextCol = new Map<number, number>();
  return operations.map((op) => {
    let col = 0;
    for (const q of op.qubits) {
      col = Math.max(col, wireNextCol.get(q) ?? 0);
    }
    for (const q of op.qubits) {
      wireNextCol.set(q, col + 1);
    }
    return { ...op, column: col };
  });
}

/**
 * Sorts operations by column (then wire order) for canonical execution.
 */
export function sortOperationsByColumn(operations: readonly CircuitOperation[]): CircuitOperation[] {
  return [...operations].sort((a, b) => {
    const ca = a.column ?? 0;
    const cb = b.column ?? 0;
    if (ca !== cb) return ca - cb;
    return (a.qubits[0] ?? 0) - (b.qubits[0] ?? 0);
  });
}

/**
 * Evaluates whether a classical condition holds for the current classical bit array.
 * Convention: register integer value uses c[0] as LSB (c[0] + 2*c[1] + ...), matching OpenQASM 2.0.
 */
export function evaluateCondition(
  condition: ClassicalCondition | undefined,
  classicalBits: Uint8Array
): boolean {
  if (!condition) return true;
  if (condition.kind === 'bit') {
    return (classicalBits[condition.clbit] ?? 0) === condition.value;
  }
  let regVal = 0;
  for (let i = 0; i < classicalBits.length && i < 30; i++) {
    if (classicalBits[i]) {
      regVal |= 1 << i;
    }
  }
  return regVal === condition.value;
}
