import { QuantumCircuit } from './circuit';
import { NoiseModelConfig, NoisySimulationResult, simulateNoisyCircuit } from './density';
import {
  IdealSimulationResult,
  SimulationOptions,
  TimelineResult,
  simulateCircuit,
  simulateTimeline,
} from './statevector';

export type WorkerRequest =
  | {
      id: string;
      type: 'ideal';
      circuit: QuantumCircuit;
      options: Omit<SimulationOptions, 'shouldCancel'>;
    }
  | {
      id: string;
      type: 'noisy';
      circuit: QuantumCircuit;
      noise: NoiseModelConfig;
      options: { shots?: number; seed?: number | string };
    }
  | {
      id: string;
      type: 'timeline';
      circuit: QuantumCircuit;
      seed?: number | string;
    };

export type WorkerResponse =
  | { id: string; ok: true; type: 'ideal'; result: IdealSimulationResult }
  | { id: string; ok: true; type: 'noisy'; result: NoisySimulationResult }
  | { id: string; ok: true; type: 'timeline'; result: TimelineResult }
  | { id: string; ok: false; error: string };

self.onmessage = (event: MessageEvent<WorkerRequest>) => {
  const req = event.data;
  try {
    if (req.type === 'ideal') {
      const result = simulateCircuit(req.circuit, req.options);
      const response: WorkerResponse = { id: req.id, ok: true, type: 'ideal', result };
      self.postMessage(response);
    } else if (req.type === 'noisy') {
      const result = simulateNoisyCircuit(req.circuit, req.noise, req.options);
      const response: WorkerResponse = { id: req.id, ok: true, type: 'noisy', result };
      self.postMessage(response);
    } else if (req.type === 'timeline') {
      const result = simulateTimeline(req.circuit, req.seed);
      const response: WorkerResponse = { id: req.id, ok: true, type: 'timeline', result };
      self.postMessage(response);
    }
  } catch (err) {
    const response: WorkerResponse = {
      id: req.id,
      ok: false,
      error: err instanceof Error ? err.message : 'Simulation worker error.',
    };
    self.postMessage(response);
  }
};
