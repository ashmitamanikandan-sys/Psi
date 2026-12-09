import { QuantumCircuit } from './circuit';
import { NoiseModelConfig, NoisySimulationResult, simulateNoisyCircuit } from './density';
import {
  IdealSimulationResult,
  SimulationOptions,
  TimelineResult,
  simulateCircuit,
  simulateTimeline,
} from './statevector';
import type { WorkerRequest, WorkerResponse } from './worker';

interface PendingJob {
  resolve: (value: unknown) => void;
  reject: (reason: Error) => void;
}

class SimulationClient {
  private worker: Worker | null = null;
  private pending = new Map<string, PendingJob>();
  private counter = 0;

  private ensureWorker(): Worker | null {
    if (typeof Worker === 'undefined') {
      return null;
    }
    if (!this.worker) {
      this.worker = new Worker(new URL('./worker.ts', import.meta.url), { type: 'module' });
      this.worker.onmessage = (event: MessageEvent<WorkerResponse>) => {
        const res = event.data;
        const job = this.pending.get(res.id);
        if (!job) return;
        this.pending.delete(res.id);
        if (res.ok) {
          job.resolve(res.result);
        } else {
          job.reject(new Error(res.error));
        }
      };
      this.worker.onerror = (err) => {
        const message = err.message || 'Web Worker encountered an error.';
        for (const [, job] of this.pending) {
          job.reject(new Error(message));
        }
        this.pending.clear();
        this.worker?.terminate();
        this.worker = null;
      };
    }
    return this.worker;
  }

  /**
   * Immediately terminates the active worker and rejects in-flight jobs so heavy circuits
   * can be cancelled instantaneously without waiting for JS event loop yields.
   */
  cancelAll(): void {
    if (this.worker) {
      this.worker.terminate();
      this.worker = null;
    }
    for (const [, job] of this.pending) {
      job.reject(new Error('Simulation cancelled by user.'));
    }
    this.pending.clear();
  }

  private runInWorker<T>(req: Omit<WorkerRequest, 'id'>, fallback: () => T): Promise<T> {
    const worker = this.ensureWorker();
    if (!worker) {
      return Promise.resolve().then(fallback);
    }
    const id = `job_${++this.counter}`;
    return new Promise<T>((resolve, reject) => {
      this.pending.set(id, {
        resolve: resolve as (v: unknown) => void,
        reject,
      });
      worker.postMessage({ ...req, id });
    });
  }

  runIdeal(
    circuit: QuantumCircuit,
    options: Omit<SimulationOptions, 'shouldCancel'> = {}
  ): Promise<IdealSimulationResult> {
    return this.runInWorker(
      { type: 'ideal', circuit, options } as Omit<WorkerRequest, 'id'>,
      () => simulateCircuit(circuit, options)
    );
  }

  runNoisy(
    circuit: QuantumCircuit,
    noise: NoiseModelConfig,
    options: { shots?: number; seed?: number | string } = {}
  ): Promise<NoisySimulationResult> {
    return this.runInWorker(
      { type: 'noisy', circuit, noise, options } as Omit<WorkerRequest, 'id'>,
      () => simulateNoisyCircuit(circuit, noise, options)
    );
  }

  runTimeline(circuit: QuantumCircuit, seed?: number | string): Promise<TimelineResult> {
    return this.runInWorker(
      { type: 'timeline', circuit, seed } as Omit<WorkerRequest, 'id'>,
      () => simulateTimeline(circuit, seed)
    );
  }
}

export const simClient = new SimulationClient();
