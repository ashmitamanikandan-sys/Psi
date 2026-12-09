import React, { useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowUpRight, CheckCircle2, Play } from 'lucide-react';
import { ACADEMY_CHAPTERS } from '../data/academyChapters';
import { usePsi } from '../context/PsiContext';
import { simulateCircuit } from '../engine/statevector';
import { formatKetNotation } from '../engine/analysis';
import { MathTex } from '../components/MathTex';
import { CircuitDiagramSvg } from '../components/CircuitDiagramSvg';
import { ProbabilityChart } from '../components/ProbabilityChart';

export const AcademyPage: React.FC = () => {
  const navigate = useNavigate();
  const {
    academyProgress,
    markChapterComplete,
    recordQuizAnswer,
    setLastChapterId,
    setCircuit,
  } = usePsi();

  const activeChapter = useMemo(
    () =>
      ACADEMY_CHAPTERS.find((c) => c.id === academyProgress.lastChapterId) ??
      ACADEMY_CHAPTERS[0],
    [academyProgress.lastChapterId]
  );

  const simResult = useMemo(
    () => simulateCircuit(activeChapter.exampleCircuit, { shots: 1024, seed: 42 }),
    [activeChapter]
  );

  const chapterQuizAnswers = academyProgress.quizAnswers[activeChapter.id] ?? {};
  const isCompleted = academyProgress.completedChapters.includes(activeChapter.id);

  const chartData = useMemo(
    () =>
      Object.entries(simResult.counts)
        .sort((a, b) => a[0].localeCompare(b[0]))
        .map(([label, count]) => ({
          label,
          ideal: count / Math.max(1, simResult.shots),
          count,
        })),
    [simResult]
  );

  const progressPct = Math.round(
    (academyProgress.completedChapters.length / ACADEMY_CHAPTERS.length) * 100
  );

  return (
    <div className="psi-split-sidebar">
      {/* Course Syllabus Sidebar */}
      <div className="psi-panel">
        <div className="psi-panel-header">
          <div>
            <div style={{ fontSize: 13, fontWeight: 500 }}>Psi Academy</div>
            <div className="font-mono" style={{ fontSize: 11, color: 'var(--psi-accent-gold)' }}>
              {academyProgress.completedChapters.length}/{ACADEMY_CHAPTERS.length} chapters ({progressPct}%)
            </div>
          </div>
        </div>
        <div style={{ display: 'flex', flexDirection: 'column' }}>
          {ACADEMY_CHAPTERS.map((ch) => {
            const active = ch.id === activeChapter.id;
            const done = academyProgress.completedChapters.includes(ch.id);
            return (
              <button
                key={ch.id}
                type="button"
                onClick={() => setLastChapterId(ch.id)}
                style={{
                  textAlign: 'left',
                  padding: '9px 14px',
                  border: 'none',
                  borderBottom: '1px solid var(--psi-border)',
                  borderLeft: active ? '2px solid var(--psi-accent-gold)' : '2px solid transparent',
                  background: active ? 'var(--psi-bg-elevated)' : 'transparent',
                  color: active ? 'var(--psi-text-primary)' : 'var(--psi-text-secondary)',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: 8,
                }}
              >
                <div>
                  <div className="font-mono" style={{ fontSize: 10.5, color: 'var(--psi-text-muted)' }}>
                    Chapter {String(ch.number).padStart(2, '0')} · {ch.readingMinutes} min
                  </div>
                  <div style={{ fontSize: 12.5, fontWeight: active ? 500 : 400 }}>{ch.title}</div>
                </div>
                {done && <CheckCircle2 size={14} color="#7CA382" />}
              </button>
            );
          })}
        </div>
      </div>

      {/* Chapter Content */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16, minWidth: 0 }}>
        <div className="psi-panel">
          <div className="psi-panel-header">
            <div>
              <div className="font-mono" style={{ fontSize: 11, color: 'var(--psi-accent-gold)', textTransform: 'uppercase' }}>
                Chapter {String(activeChapter.number).padStart(2, '0')} of {ACADEMY_CHAPTERS.length}
              </div>
              <h1 className="font-serif" style={{ fontSize: 30 }}>
                {activeChapter.title}
              </h1>
              <div style={{ fontSize: 13.5, color: 'var(--psi-text-secondary)', marginTop: 2 }}>
                {activeChapter.subtitle}
              </div>
            </div>

            <button
              type="button"
              className={`psi-btn psi-btn-sm ${isCompleted ? '' : 'psi-btn-primary'}`}
              onClick={() => markChapterComplete(activeChapter.id)}
            >
              <CheckCircle2 size={14} /> {isCompleted ? 'Completed' : 'Mark Complete'}
            </button>
          </div>

          <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {/* Key Definitions */}
            <div className="psi-panel-elevated" style={{ padding: 14 }}>
              <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 8 }}>
                Key Definitions
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 10 }}>
                {activeChapter.definitions.map((d) => (
                  <div key={d.term}>
                    <div style={{ fontWeight: 500, color: 'var(--psi-accent-gold)', fontSize: 13 }}>{d.term}</div>
                    <div style={{ fontSize: 12.5, color: 'var(--psi-text-secondary)' }}>{d.meaning}</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Educational Sections */}
            {activeChapter.sections.map((sec) => (
              <div key={sec.heading}>
                <h2 className="font-serif" style={{ fontSize: 21, marginBottom: 6 }}>
                  {sec.heading}
                </h2>
                <p style={{ margin: '0 0 10px', color: 'var(--psi-text-secondary)', fontSize: 14 }}>
                  {sec.body}
                </p>
                {sec.math && (
                  <div className="psi-panel-elevated" style={{ padding: '10px 14px', overflowX: 'auto' }}>
                    <MathTex math={sec.math} display />
                  </div>
                )}
              </div>
            ))}

            {/* Guided Exercise & Practical Experiment */}
            <div className="psi-panel" style={{ background: 'var(--psi-bg-primary)' }}>
              <div className="psi-panel-header">
                <div>
                  <div style={{ fontSize: 11, color: 'var(--psi-accent-gold)', textTransform: 'uppercase' }}>
                    Practical Experiment &amp; Guided Exercise
                  </div>
                  <div className="font-serif" style={{ fontSize: 19 }}>
                    {activeChapter.practicalExperimentTitle}
                  </div>
                </div>
                <button
                  type="button"
                  className="psi-btn psi-btn-sm"
                  onClick={() => {
                    setCircuit(activeChapter.exampleCircuit, true);
                    navigate('/composer');
                  }}
                >
                  <Play size={12} /> Open in Composer <ArrowUpRight size={13} />
                </button>
              </div>
              <div className="psi-panel-body" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <p style={{ margin: 0, fontSize: 13, color: 'var(--psi-text-secondary)' }}>
                  {activeChapter.guidedExercise}
                </p>
                <CircuitDiagramSvg circuit={activeChapter.exampleCircuit} />
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: 12 }}>
                  <ProbabilityChart
                    title="Simulated Result (1,024 shots)"
                    data={chartData}
                    showCounts
                    height={165}
                  />
                  <div className="psi-panel-elevated" style={{ padding: 12, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <div style={{ fontSize: 11.5, color: 'var(--psi-text-muted)' }}>Observed State Vector</div>
                    <div className="font-mono" style={{ fontSize: 12.5, color: 'var(--psi-accent-gold)' }}>
                      |ψ⟩ = {formatKetNotation(simResult.finalState, simResult.numQubits)}
                    </div>
                    <div style={{ fontSize: 12.5, color: 'var(--psi-text-secondary)', marginTop: 4 }}>
                      {activeChapter.practicalExperimentNote}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Knowledge Check */}
            <div className="psi-panel-elevated" style={{ padding: 16 }}>
              <h3 className="font-serif" style={{ fontSize: 20, marginBottom: 10 }}>
                Knowledge Check
              </h3>
              {activeChapter.quiz.map((q) => {
                const picked = chapterQuizAnswers[q.id];
                const answered = picked !== undefined;
                const isCorrect = picked === q.correctIndex;
                return (
                  <div key={q.id} style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    <div style={{ fontSize: 13.5, fontWeight: 500 }}>{q.prompt}</div>
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                      {q.options.map((opt, idx) => {
                        const selected = picked === idx;
                        return (
                          <button
                            key={idx}
                            type="button"
                            className={`psi-btn ${selected ? 'psi-btn-primary' : ''}`}
                            style={{ justifyContent: 'flex-start', textAlign: 'left', whiteSpace: 'normal' }}
                            onClick={() => recordQuizAnswer(activeChapter.id, q.id, idx)}
                          >
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                    {answered && (
                      <div
                        style={{
                          padding: 10,
                          borderLeft: `3px solid ${isCorrect ? '#7CA382' : '#C96A5B'}`,
                          background: 'var(--psi-bg-primary)',
                          fontSize: 12.5,
                          color: 'var(--psi-text-secondary)',
                        }}
                      >
                        <strong style={{ color: isCorrect ? '#7CA382' : '#C96A5B' }}>
                          {isCorrect ? 'Correct. ' : 'Not quite. '}
                        </strong>
                        {q.explanation}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Summary */}
            <div style={{ borderTop: '1px solid var(--psi-border)', paddingTop: 12, fontSize: 13.5 }}>
              <strong className="font-serif" style={{ fontSize: 17 }}>Chapter Summary: </strong>
              <span style={{ color: 'var(--psi-text-secondary)' }}>{activeChapter.summary}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
