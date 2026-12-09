import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { QuantumCircuit, createOperationId } from '../engine/circuit';
import {
  NoiseModelConfig,
  NoisySimulationResult,
  DEFAULT_REALISTIC_NOISE_CONFIG,
} from '../engine/density';
import { IdealSimulationResult, TimelineResult, simulateCircuit } from '../engine/statevector';
import { simClient } from '../engine/simClient';
import {
  AcademyProgress,
  DEFAULT_ACADEMY_PROGRESS,
  DEFAULT_PREFERENCES,
  SavedExperiment,
  SavedNotebook,
  SavedProject,
  UserPreferences,
  decodeCircuitShareFragment,
  deleteExperiment as dbDeleteExperiment,
  deleteNotebook as dbDeleteNotebook,
  deleteProject as dbDeleteProject,
  loadExperiments,
  loadMeta,
  loadNotebooks,
  loadProjects,
  saveExperiment as dbSaveExperiment,
  saveMeta,
  saveNotebook as dbSaveNotebook,
  saveProject as dbSaveProject,
} from '../storage/db';

const INITIAL_CIRCUIT: QuantumCircuit = {
  id: 'default_bell',
  name: 'Bell State (Φ⁺)',
  description: 'Creates maximal two-qubit entanglement: (|00⟩ + |11⟩) / √2.',
  numQubits: 2,
  numClassicalBits: 2,
  seed: 42,
  operations: [
    { id: 'op_init_h', gate: 'H', qubits: [0], column: 0 },
    { id: 'op_init_cx', gate: 'CX', qubits: [0, 1], column: 1 },
  ],
};

interface PsiContextValue {
  circuit: QuantumCircuit;
  setCircuit: (next: QuantumCircuit, recordHistory?: boolean) => void;
  undo: () => void;
  redo: () => void;
  canUndo: boolean;
  canRedo: boolean;

  selectedOpId: string | null;
  setSelectedOpId: (id: string | null) => void;

  idealResult: IdealSimulationResult | null;
  noisyResult: NoisySimulationResult | null;
  timelineResult: TimelineResult | null;
  isRunning: boolean;
  simError: string | null;
  runSimulation: (overrideCircuit?: QuantumCircuit) => Promise<void>;
  runTimeline: (overrideCircuit?: QuantumCircuit) => Promise<TimelineResult | null>;
  runNoisyComparison: (overrideCircuit?: QuantumCircuit, customNoise?: NoiseModelConfig) => Promise<NoisySimulationResult | null>;
  cancelSimulation: () => void;

  preferences: UserPreferences;
  updatePreferences: (patch: Partial<UserPreferences>) => void;
  updateNoiseConfig: (patch: Partial<NoiseModelConfig>) => void;

  projects: SavedProject[];
  saveProject: (name?: string, description?: string) => Promise<SavedProject>;
  duplicateProject: (id: string) => Promise<void>;
  deleteProject: (id: string) => Promise<void>;
  loadProjectIntoWorkspace: (project: SavedProject) => void;

  experiments: SavedExperiment[];
  saveExperimentRecord: (exp: SavedExperiment) => Promise<void>;
  deleteExperimentRecord: (id: string) => Promise<void>;

  notebooks: SavedNotebook[];
  saveNotebookRecord: (nb: SavedNotebook) => Promise<void>;
  deleteNotebookRecord: (id: string) => Promise<void>;

  academyProgress: AcademyProgress;
  markChapterComplete: (chapterId: string) => void;
  recordQuizAnswer: (chapterId: string, questionId: string, choiceIndex: number) => void;
  setLastChapterId: (chapterId: string) => void;

  pendingShareCircuit: QuantumCircuit | null;
  pendingShareError: string | null;
  acceptSharedCircuit: () => void;
  dismissSharedCircuit: () => void;

  activeModal: 'projects' | 'docs' | 'settings' | null;
  setActiveModal: (m: 'projects' | 'docs' | 'settings' | null) => void;
}

const PsiContext = createContext<PsiContextValue | null>(null);

export const PsiProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [circuit, setCircuitState] = useState<QuantumCircuit>(INITIAL_CIRCUIT);
  const [history, setHistory] = useState<QuantumCircuit[]>([]);
  const [future, setFuture] = useState<QuantumCircuit[]>([]);
  const [selectedOpId, setSelectedOpId] = useState<string | null>('op_init_cx');

  const [idealResult, setIdealResult] = useState<IdealSimulationResult | null>(() =>
    simulateCircuit(INITIAL_CIRCUIT, { shots: 1024, seed: 42 })
  );
  const [noisyResult, setNoisyResult] = useState<NoisySimulationResult | null>(null);
  const [timelineResult, setTimelineResult] = useState<TimelineResult | null>(null);
  const [isRunning, setIsRunning] = useState(false);
  const [simError, setSimError] = useState<string | null>(null);

  const [preferences, setPreferences] = useState<UserPreferences>(DEFAULT_PREFERENCES);
  const [projects, setProjects] = useState<SavedProject[]>([]);
  const [experiments, setExperiments] = useState<SavedExperiment[]>([]);
  const [notebooks, setNotebooks] = useState<SavedNotebook[]>([]);
  const [academyProgress, setAcademyProgress] = useState<AcademyProgress>(DEFAULT_ACADEMY_PROGRESS);

  const [pendingShareCircuit, setPendingShareCircuit] = useState<QuantumCircuit | null>(null);
  const [pendingShareError, setPendingShareError] = useState<string | null>(null);
  const [activeModal, setActiveModal] = useState<'projects' | 'docs' | 'settings' | null>(null);

  const circuitRef = useRef(circuit);
  circuitRef.current = circuit;

  const prefsRef = useRef(preferences);
  prefsRef.current = preferences;

  // Load persisted data and check URL fragment for shared circuit (never auto-executing it)
  useEffect(() => {
    let mounted = true;
    (async () => {
      const [loadedPrefs, loadedProjects, loadedExps, loadedNbs, loadedAcad] = await Promise.all([
        loadMeta<UserPreferences>('preferences', DEFAULT_PREFERENCES),
        loadProjects(),
        loadExperiments(),
        loadNotebooks(),
        loadMeta<AcademyProgress>('academyProgress', DEFAULT_ACADEMY_PROGRESS),
      ]);
      if (!mounted) return;
      setPreferences({
        ...DEFAULT_PREFERENCES,
        ...loadedPrefs,
        noiseConfig: {
          ...DEFAULT_REALISTIC_NOISE_CONFIG,
          ...(loadedPrefs?.noiseConfig ?? {}),
        },
      });
      setProjects(loadedProjects);
      setExperiments(loadedExps);
      setNotebooks(loadedNbs);
      setAcademyProgress({ ...DEFAULT_ACADEMY_PROGRESS, ...loadedAcad });
    })();

    const hash = window.location.hash;
    const shareMatch = hash.match(/share=([A-Za-z0-9_-]+)/);
    if (shareMatch) {
      const decoded = decodeCircuitShareFragment(shareMatch[1]);
      if (decoded.circuit) {
        setPendingShareCircuit(decoded.circuit);
      } else if (decoded.error) {
        setPendingShareError(decoded.error);
      }
    }

    return () => {
      mounted = false;
    };
  }, []);

  // Apply reduced-motion class to root document
  useEffect(() => {
    const root = document.documentElement;
    if (preferences.reducedMotion === 'reduce') {
      root.classList.add('psi-reduced-motion');
    } else {
      root.classList.remove('psi-reduced-motion');
    }
  }, [preferences.reducedMotion]);

  const runSimulation = useCallback(async (overrideCircuit?: QuantumCircuit) => {
    const target = overrideCircuit ?? circuitRef.current;
    const p = prefsRef.current;
    setIsRunning(true);
    setSimError(null);
    try {
      const res = await simClient.runIdeal(target, {
        shots: p.defaultShots,
        seed: target.seed ?? p.defaultSeed,
      });
      setIdealResult(res);
    } catch (err) {
      setSimError(err instanceof Error ? err.message : 'Simulation failed.');
    } finally {
      setIsRunning(false);
    }
  }, []);

  const runTimeline = useCallback(async (overrideCircuit?: QuantumCircuit) => {
    const target = overrideCircuit ?? circuitRef.current;
    const p = prefsRef.current;
    try {
      const tl = await simClient.runTimeline(target, target.seed ?? p.defaultSeed);
      setTimelineResult(tl);
      return tl;
    } catch (err) {
      setSimError(err instanceof Error ? err.message : 'Timeline simulation failed.');
      return null;
    }
  }, []);

  const runNoisyComparison = useCallback(
    async (overrideCircuit?: QuantumCircuit, customNoise?: NoiseModelConfig) => {
      const target = overrideCircuit ?? circuitRef.current;
      const p = prefsRef.current;
      const noise = customNoise ?? p.noiseConfig;
      setIsRunning(true);
      setSimError(null);
      try {
        const res = await simClient.runNoisy(target, noise, {
          shots: p.defaultShots,
          seed: target.seed ?? p.defaultSeed,
        });
        setNoisyResult(res);
        return res;
      } catch (err) {
        setSimError(err instanceof Error ? err.message : 'Noisy simulation failed.');
        return null;
      } finally {
        setIsRunning(false);
      }
    },
    []
  );

  const cancelSimulation = useCallback(() => {
    simClient.cancelAll();
    setIsRunning(false);
    setSimError('Execution cancelled.');
  }, []);

  const setCircuit = useCallback(
    (next: QuantumCircuit, recordHistory = true) => {
      if (recordHistory) {
        setHistory((prev) => [...prev.slice(-59), circuitRef.current]);
        setFuture([]);
      }
      setCircuitState(next);
      // Auto-run fast circuits <= 10 qubits immediately so State, Composer, and Microscope stay live
      if (next.numQubits <= 10) {
        void runSimulation(next);
      }
    },
    [runSimulation]
  );

  const undo = useCallback(() => {
    setHistory((prev) => {
      if (prev.length === 0) return prev;
      const last = prev[prev.length - 1];
      setFuture((f) => [circuitRef.current, ...f.slice(0, 59)]);
      setCircuitState(last);
      if (last.numQubits <= 10) void runSimulation(last);
      return prev.slice(0, -1);
    });
  }, [runSimulation]);

  const redo = useCallback(() => {
    setFuture((prev) => {
      if (prev.length === 0) return prev;
      const [first, ...rest] = prev;
      setHistory((h) => [...h.slice(-59), circuitRef.current]);
      setCircuitState(first);
      if (first.numQubits <= 10) void runSimulation(first);
      return rest;
    });
  }, [runSimulation]);

  const updatePreferences = useCallback((patch: Partial<UserPreferences>) => {
    setPreferences((prev) => {
      const next = { ...prev, ...patch };
      void saveMeta('preferences', next);
      return next;
    });
  }, []);

  const updateNoiseConfig = useCallback((patch: Partial<NoiseModelConfig>) => {
    setPreferences((prev) => {
      const next = {
        ...prev,
        noiseConfig: { ...prev.noiseConfig, ...patch },
      };
      void saveMeta('preferences', next);
      return next;
    });
  }, []);

  const saveProject = useCallback(async (name?: string, description?: string) => {
    const now = Date.now();
    const cur = circuitRef.current;
    const project: SavedProject = {
      id: cur.id.startsWith('proj_') ? cur.id : createOperationId('proj'),
      name: (name ?? cur.name) || 'Untitled Circuit',
      description: description ?? cur.description ?? '',
      circuit: { ...cur, name: (name ?? cur.name) || 'Untitled Circuit' },
      createdAt: now,
      updatedAt: now,
    };
    await dbSaveProject(project);
    const all = await loadProjects();
    setProjects(all);
    setCircuitState(project.circuit);
    return project;
  }, []);

  const duplicateProject = useCallback(async (id: string) => {
    const src = projects.find((p) => p.id === id);
    if (!src) return;
    const now = Date.now();
    const copy: SavedProject = {
      ...src,
      id: createOperationId('proj'),
      name: `${src.name} (Copy)`,
      circuit: {
        ...src.circuit,
        id: createOperationId('circ'),
        name: `${src.name} (Copy)`,
      },
      createdAt: now,
      updatedAt: now,
    };
    await dbSaveProject(copy);
    setProjects(await loadProjects());
  }, [projects]);

  const deleteProject = useCallback(async (id: string) => {
    await dbDeleteProject(id);
    setProjects(await loadProjects());
  }, []);

  const loadProjectIntoWorkspace = useCallback(
    (project: SavedProject) => {
      setCircuit(project.circuit, true);
    },
    [setCircuit]
  );

  const saveExperimentRecord = useCallback(async (exp: SavedExperiment) => {
    await dbSaveExperiment(exp);
    setExperiments(await loadExperiments());
  }, []);

  const deleteExperimentRecord = useCallback(async (id: string) => {
    await dbDeleteExperiment(id);
    setExperiments(await loadExperiments());
  }, []);

  const saveNotebookRecord = useCallback(async (nb: SavedNotebook) => {
    await dbSaveNotebook(nb);
    setNotebooks(await loadNotebooks());
  }, []);

  const deleteNotebookRecord = useCallback(async (id: string) => {
    await dbDeleteNotebook(id);
    setNotebooks(await loadNotebooks());
  }, []);

  const markChapterComplete = useCallback((chapterId: string) => {
    setAcademyProgress((prev) => {
      if (prev.completedChapters.includes(chapterId)) return prev;
      const next: AcademyProgress = {
        ...prev,
        completedChapters: [...prev.completedChapters, chapterId],
      };
      void saveMeta('academyProgress', next);
      return next;
    });
  }, []);

  const recordQuizAnswer = useCallback(
    (chapterId: string, questionId: string, choiceIndex: number) => {
      setAcademyProgress((prev) => {
        const next: AcademyProgress = {
          ...prev,
          quizAnswers: {
            ...prev.quizAnswers,
            [chapterId]: {
              ...(prev.quizAnswers[chapterId] ?? {}),
              [questionId]: choiceIndex,
            },
          },
        };
        void saveMeta('academyProgress', next);
        return next;
      });
    },
    []
  );

  const setLastChapterId = useCallback((chapterId: string) => {
    setAcademyProgress((prev) => {
      if (prev.lastChapterId === chapterId) return prev;
      const next = { ...prev, lastChapterId: chapterId };
      void saveMeta('academyProgress', next);
      return next;
    });
  }, []);

  const acceptSharedCircuit = useCallback(() => {
    if (!pendingShareCircuit) return;
    setCircuit(pendingShareCircuit, true);
    setPendingShareCircuit(null);
    setPendingShareError(null);
  }, [pendingShareCircuit, setCircuit]);

  const dismissSharedCircuit = useCallback(() => {
    setPendingShareCircuit(null);
    setPendingShareError(null);
  }, []);

  return (
    <PsiContext.Provider
      value={{
        circuit,
        setCircuit,
        undo,
        redo,
        canUndo: history.length > 0,
        canRedo: future.length > 0,
        selectedOpId,
        setSelectedOpId,
        idealResult,
        noisyResult,
        timelineResult,
        isRunning,
        simError,
        runSimulation,
        runTimeline,
        runNoisyComparison,
        cancelSimulation,
        preferences,
        updatePreferences,
        updateNoiseConfig,
        projects,
        saveProject,
        duplicateProject,
        deleteProject,
        loadProjectIntoWorkspace,
        experiments,
        saveExperimentRecord,
        deleteExperimentRecord,
        notebooks,
        saveNotebookRecord,
        deleteNotebookRecord,
        academyProgress,
        markChapterComplete,
        recordQuizAnswer,
        setLastChapterId,
        pendingShareCircuit,
        pendingShareError,
        acceptSharedCircuit,
        dismissSharedCircuit,
        activeModal,
        setActiveModal,
      }}
    >
      {children}
    </PsiContext.Provider>
  );
};

export function usePsi(): PsiContextValue {
  const ctx = useContext(PsiContext);
  if (!ctx) throw new Error('usePsi must be used inside PsiProvider.');
  return ctx;
}
