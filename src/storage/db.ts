import { QuantumCircuit, validateCircuit } from '../engine/circuit';
import { NoiseModelConfig, DEFAULT_REALISTIC_NOISE_CONFIG } from '../engine/density';

export interface SavedProject {
  readonly id: string;
  readonly name: string;
  readonly description: string;
  readonly circuit: QuantumCircuit;
  readonly qasm?: string;
  readonly updatedAt: number;
  readonly createdAt: number;
}

export interface ExperimentSweepPoint {
  readonly paramValue: number;
  readonly idealProbs: Record<string, number>;
  readonly noisyProbs?: Record<string, number>;
  readonly tvd?: number;
  readonly fidelity?: number;
  readonly purity?: number;
  readonly execTimeMs: number;
}

export interface SavedExperiment {
  readonly id: string;
  readonly title: string;
  readonly notes: string;
  readonly circuit: QuantumCircuit;
  readonly noiseConfig: NoiseModelConfig;
  readonly sweepParameter: string;
  readonly sweepRange: readonly [number, number, number]; // min, max, steps
  readonly shots: number;
  readonly seed: string;
  readonly results: readonly ExperimentSweepPoint[];
  readonly createdAt: number;
  readonly updatedAt: number;
}

export type NotebookCellKind = 'markdown' | 'circuit';

export interface NotebookCell {
  readonly id: string;
  readonly kind: NotebookCellKind;
  readonly content: string;
  readonly circuit?: QuantumCircuit;
  readonly lastCounts?: Record<string, number>;
  readonly lastNote?: string;
}

export interface SavedNotebook {
  readonly id: string;
  readonly title: string;
  readonly cells: readonly NotebookCell[];
  readonly updatedAt: number;
  readonly createdAt: number;
}

export interface AcademyProgress {
  readonly completedChapters: readonly string[];
  readonly quizAnswers: Record<string, Record<string, number>>; // chapterId -> questionId -> choiceIdx
  readonly lastChapterId: string;
}

export interface UserPreferences {
  readonly mode: 'beginner' | 'advanced';
  readonly defaultShots: number;
  readonly defaultSeed: string;
  readonly noiseConfig: NoiseModelConfig;
  readonly reducedMotion: 'system' | 'reduce' | 'full';
  readonly storageWarningDismissed: boolean;
}

export const DEFAULT_PREFERENCES: UserPreferences = {
  mode: 'beginner',
  defaultShots: 1024,
  defaultSeed: '42',
  noiseConfig: DEFAULT_REALISTIC_NOISE_CONFIG,
  reducedMotion: 'system',
  storageWarningDismissed: false,
};

export const DEFAULT_ACADEMY_PROGRESS: AcademyProgress = {
  completedChapters: [],
  quizAnswers: {},
  lastChapterId: 'ch-01-classical-vs-quantum',
};

const DB_NAME = 'psi-quantum-workspace';
const DB_VERSION = 1;
const STORES = ['projects', 'experiments', 'notebooks', 'meta'] as const;

type StoreName = (typeof STORES)[number];

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null);
  return new Promise((resolve) => {
    try {
      const req = indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        for (const s of STORES) {
          if (!db.objectStoreNames.contains(s)) {
            db.createObjectStore(s, { keyPath: 'id' });
          }
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function idbGetAll<T>(store: StoreName): Promise<T[]> {
  const db = await openDatabase();
  if (!db) {
    try {
      const raw = localStorage.getItem(`psi_${store}`);
      return raw ? (JSON.parse(raw) as T[]) : [];
    } catch {
      return [];
    }
  }
  return new Promise((resolve) => {
    const tx = db.transaction(store, 'readonly');
    const os = tx.objectStore(store);
    const req = os.getAll();
    req.onsuccess = () => resolve((req.result as T[]) ?? []);
    req.onerror = () => resolve([]);
  });
}

async function idbPut<T extends { id: string }>(store: StoreName, item: T): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    try {
      const existing = await idbGetAll<T>(store);
      const filtered = existing.filter((x) => x.id !== item.id);
      filtered.push(item);
      localStorage.setItem(`psi_${store}`, JSON.stringify(filtered));
    } catch {
      // Ignore storage quota errors gracefully
    }
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).put(item);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

async function idbDelete(store: StoreName, id: string): Promise<void> {
  const db = await openDatabase();
  if (!db) {
    try {
      const existing = await idbGetAll<{ id: string }>(store);
      localStorage.setItem(`psi_${store}`, JSON.stringify(existing.filter((x) => x.id !== id)));
    } catch {
      // ignore
    }
    return;
  }
  return new Promise((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    tx.objectStore(store).delete(id);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadProjects(): Promise<SavedProject[]> {
  const items = await idbGetAll<SavedProject>('projects');
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveProject(project: SavedProject): Promise<void> {
  await idbPut('projects', project);
}

export async function deleteProject(id: string): Promise<void> {
  await idbDelete('projects', id);
}

export async function loadExperiments(): Promise<SavedExperiment[]> {
  const items = await idbGetAll<SavedExperiment>('experiments');
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveExperiment(exp: SavedExperiment): Promise<void> {
  await idbPut('experiments', exp);
}

export async function deleteExperiment(id: string): Promise<void> {
  await idbDelete('experiments', id);
}

export async function loadNotebooks(): Promise<SavedNotebook[]> {
  const items = await idbGetAll<SavedNotebook>('notebooks');
  return items.sort((a, b) => b.updatedAt - a.updatedAt);
}

export async function saveNotebook(nb: SavedNotebook): Promise<void> {
  await idbPut('notebooks', nb);
}

export async function deleteNotebook(id: string): Promise<void> {
  await idbDelete('notebooks', id);
}

export async function loadMeta<T>(id: string, fallback: T): Promise<T> {
  const all = await idbGetAll<{ id: string; value: T }>('meta');
  const hit = all.find((x) => x.id === id);
  return hit ? hit.value : fallback;
}

export async function saveMeta<T>(id: string, value: T): Promise<void> {
  await idbPut('meta', { id, value });
}

/**
 * Encodes a QuantumCircuit into a compact, URL-safe fragment string (no sensitive info).
 */
export function encodeCircuitShareFragment(circuit: QuantumCircuit): string {
  const payload = {
    v: 1,
    n: circuit.name,
    q: circuit.numQubits,
    c: circuit.numClassicalBits,
    s: circuit.seed ?? 42,
    ops: circuit.operations.map((op) => ({
      g: op.gate,
      q: op.qubits,
      p: op.params,
      cb: op.clbit,
      col: op.column,
      cond: op.condition,
    })),
  };
  const json = JSON.stringify(payload);
  const bytes = new TextEncoder().encode(json);
  let bin = '';
  for (let i = 0; i < bytes.length; i++) {
    bin += String.fromCharCode(bytes[i]);
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

/**
 * Safely decodes and strictly validates a shared circuit fragment or imported JSON.
 * Never auto-executes imported data.
 */
export function decodeCircuitShareFragment(
  fragment: string
): { circuit: QuantumCircuit | null; error?: string } {
  try {
    const b64 = fragment.replace(/-/g, '+').replace(/_/g, '/');
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    const json = new TextDecoder().decode(bytes);
    const data = JSON.parse(json) as {
      v?: number;
      n?: unknown;
      q?: unknown;
      c?: unknown;
      s?: unknown;
      ops?: Array<Record<string, unknown>>;
    };
    if (data.v !== 1 || typeof data.q !== 'number' || !Array.isArray(data.ops)) {
      return { circuit: null, error: 'Unsupported or malformed share link format.' };
    }
    const circuit: QuantumCircuit = {
      id: `shared_${Date.now().toString(36)}`,
      name: typeof data.n === 'string' ? data.n.slice(0, 80) : 'Shared Circuit',
      numQubits: data.q,
      numClassicalBits: typeof data.c === 'number' ? data.c : data.q,
      seed: typeof data.s === 'number' || typeof data.s === 'string' ? data.s : 42,
      operations: data.ops.map((o, idx) => ({
        id: `sh_${idx}`,
        gate: o.g as QuantumCircuit['operations'][number]['gate'],
        qubits: Array.isArray(o.q) ? (o.q as number[]) : [],
        params: Array.isArray(o.p) ? (o.p as number[]) : undefined,
        clbit: typeof o.cb === 'number' ? o.cb : undefined,
        column: typeof o.col === 'number' ? o.col : idx,
        condition: o.cond as QuantumCircuit['operations'][number]['condition'],
      })),
    };
    const v = validateCircuit(circuit);
    if (!v.valid) {
      return { circuit: null, error: `Invalid shared circuit: ${v.errors.join(' ')}` };
    }
    return { circuit };
  } catch {
    return { circuit: null, error: 'Could not decode shared circuit link; data appears corrupted.' };
  }
}

export function parseImportedProjectJSON(
  raw: string
): { circuit: QuantumCircuit | null; error?: string } {
  try {
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const candidate = (parsed.circuit ?? parsed) as QuantumCircuit;
    if (
      !candidate ||
      typeof candidate.numQubits !== 'number' ||
      !Array.isArray(candidate.operations)
    ) {
      return { circuit: null, error: 'File does not contain a valid Psi circuit schema.' };
    }
    const normalized: QuantumCircuit = {
      id: `imp_${Date.now().toString(36)}`,
      name: typeof candidate.name === 'string' ? candidate.name.slice(0, 80) : 'Imported Circuit',
      description: typeof candidate.description === 'string' ? candidate.description : undefined,
      numQubits: candidate.numQubits,
      numClassicalBits:
        typeof candidate.numClassicalBits === 'number'
          ? candidate.numClassicalBits
          : candidate.numQubits,
      seed: candidate.seed ?? 42,
      operations: candidate.operations,
    };
    const v = validateCircuit(normalized);
    if (!v.valid) {
      return { circuit: null, error: `Validation failed: ${v.errors.join(' ')}` };
    }
    return { circuit: normalized };
  } catch {
    return { circuit: null, error: 'Malformed JSON file.' };
  }
}
