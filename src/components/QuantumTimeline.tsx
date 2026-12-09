import React, { useEffect, useState } from 'react';
import { ChevronLeft, ChevronRight, Pause, Play, RotateCcw } from 'lucide-react';
import { TimelineResult } from '../engine/statevector';
import { formatKetNotation } from '../engine/analysis';
import { ProbabilityChart } from './ProbabilityChart';

interface QuantumTimelineProps {
  timeline: TimelineResult | null;
  numQubits: number;
  onStepChange?: (opId: string | null) => void;
}

export const QuantumTimeline: React.FC<QuantumTimelineProps> = ({
  timeline,
  numQubits,
  onStepChange,
}) => {
  const [stepIdx, setStepIdx] = useState(0);
  const [playing, setPlaying] = useState(false);

  const steps = timeline?.steps ?? [];
  const clampedIdx = Math.min(stepIdx, Math.max(0, steps.length - 1));
  const current = steps[clampedIdx];

  useEffect(() => {
    setStepIdx(Math.max(0, steps.length - 1));
    setPlaying(false);
  }, [timeline, steps.length]);

  useEffect(() => {
    if (!playing || steps.length <= 1) return;
    const timer = window.setInterval(() => {
      setStepIdx((prev) => {
        if (prev >= steps.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 900);
    return () => window.clearInterval(timer);
  }, [playing, steps.length]);

  useEffect(() => {
    if (onStepChange && current) {
      onStepChange(current.operation?.id ?? null);
    }
  }, [clampedIdx, current, onStepChange]);

  if (!timeline || steps.length === 0 || !current) {
    return (
      <div style={{ fontSize: 13, color: 'var(--psi-text-muted)' }}>
        Run Timeline execution to step backward and forward through intermediate quantum states.
      </div>
    );
  }

  const chartData = Array.from(current.probabilities)
    .map((p, idx) => ({
      label: idx.toString(2).padStart(numQubits, '0'),
      ideal: p,
    }))
    .filter((d) => d.ideal > 1e-4 || numQubits <= 3)
    .slice(0, 16);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="psi-btn psi-btn-sm"
            onClick={() => {
              setPlaying(false);
              setStepIdx(0);
            }}
            aria-label="Reset timeline to initial state"
          >
            <RotateCcw size={13} />
          </button>
          <button
            type="button"
            className="psi-btn psi-btn-sm"
            disabled={clampedIdx <= 0}
            onClick={() => {
              setPlaying(false);
              setStepIdx((i) => Math.max(0, i - 1));
            }}
            aria-label="Previous step"
          >
            <ChevronLeft size={14} /> Step Back
          </button>
          <button
            type="button"
            className="psi-btn psi-btn-primary psi-btn-sm"
            onClick={() => {
              if (clampedIdx >= steps.length - 1) setStepIdx(0);
              setPlaying((p) => !p);
            }}
          >
            {playing ? <Pause size={13} /> : <Play size={13} />}
            {playing ? 'Pause' : 'Replay'}
          </button>
          <button
            type="button"
            className="psi-btn psi-btn-sm"
            disabled={clampedIdx >= steps.length - 1}
            onClick={() => {
              setPlaying(false);
              setStepIdx((i) => Math.min(steps.length - 1, i + 1));
            }}
            aria-label="Next step"
          >
            Step Forward <ChevronRight size={14} />
          </button>
        </div>

        <div className="font-mono" style={{ fontSize: 12, color: 'var(--psi-text-secondary)' }}>
          Stage {clampedIdx} / {steps.length - 1} · Seed {String(timeline.seed)}
        </div>
      </div>

      <input
        type="range"
        className="psi-range"
        min={0}
        max={steps.length - 1}
        value={clampedIdx}
        onChange={(e) => {
          setPlaying(false);
          setStepIdx(Number(e.target.value));
        }}
        aria-label="Timeline execution step"
      />

      <div className="psi-panel-elevated" style={{ padding: 12 }}>
        <div style={{ fontSize: 13, fontWeight: 500, marginBottom: 4 }}>{current.note}</div>
        <div className="font-mono" style={{ fontSize: 12, color: 'var(--psi-accent-gold)', wordBreak: 'break-word' }}>
          |ψ⟩ = {formatKetNotation(current.stateAfter, numQubits)}
        </div>
        {current.classicalBits.length > 0 && (
          <div className="font-mono" style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', marginTop: 4 }}>
            Classical register c: [{Array.from(current.classicalBits).join(', ')}]
          </div>
        )}
      </div>

      <ProbabilityChart
        title={`State Probabilities at Stage ${clampedIdx}`}
        data={chartData}
        height={175}
      />

      <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', fontStyle: 'italic' }}>
        Scientific note: Backward navigation inspects recorded classical simulator snapshots; physical quantum measurements irreversibly collapse a quantum system and cannot be physically reversed.
      </div>
    </div>
  );
};
