import React, { useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  Activity,
  BookOpen,
  Cpu,
  FileCode2,
  FlaskConical,
  FolderOpen,
  GraduationCap,
  LineChart,
  Play,
  Settings,
  Sliders,
  Square,
  Trash2,
  Copy,
  X,
  AlertTriangle,
} from 'lucide-react';
import { usePsi } from '../context/PsiContext';
import type { UserPreferences } from '../storage/db';

const PRIMARY_ENVS = [
  { to: '/composer', label: 'Composer', icon: Cpu, desc: 'Visual Quantum Circuit Editor' },
  { to: '/state', label: 'State', icon: Activity, desc: 'Bloch Spheres & State Explorer' },
  { to: '/lab', label: 'Lab', icon: FlaskConical, desc: 'Curated Quantum Experiments' },
  { to: '/terminal', label: 'Terminal', icon: FileCode2, desc: 'OpenQASM 2.0 Code Environment' },
  { to: '/noise', label: 'Noise', icon: Sliders, desc: 'Density-Matrix Noise Lab' },
  { to: '/research', label: 'Research', icon: LineChart, desc: 'Sweeps, Notebooks & Exports' },
  { to: '/academy', label: 'Academy', icon: GraduationCap, desc: '12-Chapter Quantum Course' },
] as const;

export const SidebarLayout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const location = useLocation();
  const navigate = useNavigate();
  const {
    circuit,
    idealResult,
    isRunning,
    simError,
    runSimulation,
    cancelSimulation,
    preferences,
    updatePreferences,
    projects,
    saveProject,
    duplicateProject,
    deleteProject,
    loadProjectIntoWorkspace,
    pendingShareCircuit,
    pendingShareError,
    acceptSharedCircuit,
    dismissSharedCircuit,
    activeModal,
    setActiveModal,
  } = usePsi();

  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const currentEnv = PRIMARY_ENVS.find((e) => location.pathname.startsWith(e.to));

  return (
    <div className="psi-shell">
      <aside className="psi-sidebar" aria-label="Primary application navigation">
        <div className="psi-nav-group">
          <NavLink
            to="/"
            className="psi-nav-btn"
            aria-label="Psi Home"
            style={{
              fontFamily: 'var(--psi-font-serif)',
              fontSize: 24,
              color: 'var(--psi-text-primary)',
              marginBottom: 8,
            }}
          >
            ψ
            <span className="psi-tooltip">Psi — Overview &amp; Experiments</span>
          </NavLink>

          {PRIMARY_ENVS.map((env) => {
            const Icon = env.icon;
            return (
              <NavLink
                key={env.to}
                to={env.to}
                className={({ isActive }) => `psi-nav-btn ${isActive ? 'active' : ''}`}
                aria-label={`${env.label}: ${env.desc}`}
              >
                <Icon size={18} strokeWidth={1.6} />
                <span className="psi-tooltip">
                  {env.label} — {env.desc}
                </span>
              </NavLink>
            );
          })}
        </div>

        <div className="psi-nav-group">
          <button
            type="button"
            className="psi-nav-btn"
            aria-label="Saved Projects"
            onClick={() => setActiveModal('projects')}
          >
            <FolderOpen size={18} strokeWidth={1.6} />
            <span className="psi-tooltip">Saved Projects ({projects.length})</span>
          </button>

          <button
            type="button"
            className="psi-nav-btn"
            aria-label="Documentation & Reference"
            onClick={() => setActiveModal('docs')}
          >
            <BookOpen size={18} strokeWidth={1.6} />
            <span className="psi-tooltip">Documentation &amp; Standards</span>
          </button>

          <button
            type="button"
            className="psi-nav-btn"
            aria-label="Simulator Settings"
            onClick={() => setActiveModal('settings')}
          >
            <Settings size={18} strokeWidth={1.6} />
            <span className="psi-tooltip">Settings &amp; Preferences</span>
          </button>
        </div>
      </aside>

      <div className="psi-main">
        <header className="psi-topbar">
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, minWidth: 0 }}>
            <span
              className="font-serif"
              style={{ fontSize: 19, color: 'var(--psi-text-primary)', whiteSpace: 'nowrap' }}
            >
              {currentEnv ? `Psi ${currentEnv.label}` : 'Psi Laboratory'}
            </span>
            <span style={{ color: 'var(--psi-border)' }}>/</span>
            <span
              className="font-mono"
              style={{
                fontSize: 12,
                color: 'var(--psi-text-secondary)',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
              title={circuit.name}
            >
              {circuit.name} ({circuit.numQubits}q · {circuit.operations.length} ops)
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <div className="psi-segmented" role="group" aria-label="Experience mode">
              <button
                type="button"
                className={preferences.mode === 'beginner' ? 'active' : ''}
                onClick={() => updatePreferences({ mode: 'beginner' })}
              >
                Beginner
              </button>
              <button
                type="button"
                className={preferences.mode === 'advanced' ? 'active' : ''}
                onClick={() => updatePreferences({ mode: 'advanced' })}
              >
                Advanced
              </button>
            </div>

            {isRunning ? (
              <button
                type="button"
                className="psi-btn psi-btn-sm"
                onClick={cancelSimulation}
                style={{ borderColor: 'var(--psi-accent-coral)', color: 'var(--psi-accent-coral)' }}
              >
                <Square size={12} /> Cancel
              </button>
            ) : (
              <button
                type="button"
                className="psi-btn psi-btn-primary psi-btn-sm"
                onClick={() => void runSimulation()}
              >
                <Play size={12} /> Execute
              </button>
            )}

            {idealResult && (
              <span
                className="font-mono"
                style={{ fontSize: 11, color: 'var(--psi-text-muted)' }}
                title="Last local execution time"
              >
                {idealResult.executionTimeMs.toFixed(1)} ms
              </span>
            )}
          </div>
        </header>

        {/* Storage persistence notice */}
        {!preferences.storageWarningDismissed && (
          <div
            style={{
              background: 'var(--psi-bg-elevated)',
              borderBottom: '1px solid var(--psi-border)',
              padding: '7px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              fontSize: 12,
              color: 'var(--psi-text-secondary)',
            }}
          >
            <span>
              Projects, notebooks, and Academy progress are stored locally in your browser (IndexedDB). Clearing browser storage removes local data — export important work as JSON or PDF.
            </span>
            <button
              type="button"
              className="psi-btn psi-btn-ghost psi-btn-sm"
              onClick={() => updatePreferences({ storageWarningDismissed: true })}
            >
              Dismiss
            </button>
          </div>
        )}

        {/* Shared link banner (never auto-executes) */}
        {(pendingShareCircuit || pendingShareError) && (
          <div
            style={{
              background: '#22211d',
              borderBottom: '1px solid var(--psi-accent-gold)',
              padding: '10px 24px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 12,
              fontSize: 13,
            }}
          >
            {pendingShareCircuit ? (
              <>
                <span>
                  Shared circuit ready for review:{' '}
                  <strong className="font-mono">{pendingShareCircuit.name}</strong> (
                  {pendingShareCircuit.numQubits} qubits, {pendingShareCircuit.operations.length} operations).
                </span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <button
                    type="button"
                    className="psi-btn psi-btn-primary psi-btn-sm"
                    onClick={() => {
                      acceptSharedCircuit();
                      navigate('/composer');
                    }}
                  >
                    Load into Workspace
                  </button>
                  <button type="button" className="psi-btn psi-btn-sm" onClick={dismissSharedCircuit}>
                    Ignore
                  </button>
                </div>
              </>
            ) : (
              <>
                <span style={{ color: 'var(--psi-accent-coral)' }}>
                  <AlertTriangle size={14} style={{ verticalAlign: 'middle', marginRight: 6 }} />
                  {pendingShareError}
                </span>
                <button type="button" className="psi-btn psi-btn-sm" onClick={dismissSharedCircuit}>
                  Dismiss
                </button>
              </>
            )}
          </div>
        )}

        {simError && (
          <div
            style={{
              background: '#2a1d1b',
              borderBottom: '1px solid var(--psi-accent-coral)',
              padding: '8px 24px',
              fontSize: 12.5,
              color: '#f2b8ae',
            }}
          >
            {simError}
          </div>
        )}

        <main className="psi-content psi-fade-in">{children}</main>
      </div>

      {/* Secondary Access Modal: Saved Projects / Docs / Settings */}
      {activeModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={
            activeModal === 'projects'
              ? 'Saved Projects'
              : activeModal === 'docs'
                ? 'Psi Documentation'
                : 'Simulator Settings'
          }
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(10, 10, 9, 0.78)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 20,
            zIndex: 100,
          }}
          onClick={() => setActiveModal(null)}
        >
          <div
            className="psi-panel"
            style={{ width: '100%', maxWidth: 680, maxHeight: '85vh', overflowY: 'auto' }}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="psi-panel-header">
              <h2 className="font-serif" style={{ fontSize: 22 }}>
                {activeModal === 'projects'
                  ? 'Saved Local Projects'
                  : activeModal === 'docs'
                    ? 'Scientific Standards & Documentation'
                    : 'Simulator Preferences'}
              </h2>
              <button
                type="button"
                className="psi-btn psi-btn-ghost psi-btn-sm"
                onClick={() => setActiveModal(null)}
                aria-label="Close dialog"
              >
                <X size={16} />
              </button>
            </div>

            <div className="psi-panel-body">
              {activeModal === 'projects' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: 13, color: 'var(--psi-text-secondary)' }}>
                      Save the current circuit locally or reopen an existing project.
                    </span>
                    <button
                      type="button"
                      className="psi-btn psi-btn-primary psi-btn-sm"
                      onClick={() => void saveProject()}
                    >
                      Save Current Circuit
                    </button>
                  </div>

                  {projects.length === 0 ? (
                    <p style={{ color: 'var(--psi-text-muted)', fontSize: 13 }}>
                      No saved projects yet. Click "Save Current Circuit" to store your work locally in IndexedDB.
                    </p>
                  ) : (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {projects.map((p) => (
                        <div
                          key={p.id}
                          className="psi-panel-elevated"
                          style={{
                            padding: '10px 14px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: 12,
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: 500 }}>{p.name}</div>
                            <div className="font-mono" style={{ fontSize: 11, color: 'var(--psi-text-muted)' }}>
                              {p.circuit.numQubits} qubits · {p.circuit.operations.length} ops · Updated{' '}
                              {new Date(p.updatedAt).toLocaleString()}
                            </div>
                          </div>
                          <div style={{ display: 'flex', gap: 6 }}>
                            <button
                              type="button"
                              className="psi-btn psi-btn-sm"
                              onClick={() => {
                                loadProjectIntoWorkspace(p);
                                setActiveModal(null);
                                navigate('/composer');
                              }}
                            >
                              Open
                            </button>
                            <button
                              type="button"
                              className="psi-btn psi-btn-sm"
                              title="Duplicate project"
                              onClick={() => void duplicateProject(p.id)}
                            >
                              <Copy size={13} />
                            </button>
                            {confirmDeleteId === p.id ? (
                              <button
                                type="button"
                                className="psi-btn psi-btn-sm"
                                style={{ borderColor: 'var(--psi-accent-coral)', color: 'var(--psi-accent-coral)' }}
                                onClick={() => {
                                  void deleteProject(p.id);
                                  setConfirmDeleteId(null);
                                }}
                              >
                                Confirm Delete
                              </button>
                            ) : (
                              <button
                                type="button"
                                className="psi-btn psi-btn-sm"
                                title="Delete project"
                                onClick={() => setConfirmDeleteId(p.id)}
                              >
                                <Trash2 size={13} />
                              </button>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}

              {activeModal === 'docs' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 14, fontSize: 13, color: 'var(--psi-text-secondary)' }}>
                  <div>
                    <h3 className="font-serif" style={{ fontSize: 18, marginBottom: 4 }}>Qubit &amp; Bit Ordering Convention</h3>
                    <p style={{ margin: 0 }}>
                      Psi displays state kets and bitstrings in top-to-bottom circuit wire order:{' '}
                      <code className="font-mono">|q₀ q₁ … qₙ₋₁⟩</code>, where <code className="font-mono">q[0]</code> is the leftmost (most significant) bit.
                      When exporting to Python/Qiskit, a header note documents Qiskit&apos;s reversed little-endian printout convention.
                    </p>
                  </div>
                  <div>
                    <h3 className="font-serif" style={{ fontSize: 18, marginBottom: 4 }}>Simulation Limits &amp; Execution</h3>
                    <p style={{ margin: 0 }}>
                      All quantum calculations execute locally inside your browser using typed-array state vectors (up to 12 ideal qubits) and Kraus-operator density matrices (up to 6 noisy qubits) via Web Workers.
                    </p>
                  </div>
                  <div>
                    <h3 className="font-serif" style={{ fontSize: 18, marginBottom: 4 }}>OpenQASM 2.0 Subset</h3>
                    <p style={{ margin: 0 }}>
                      Terminal supports <code className="font-mono">OPENQASM 2.0</code>, <code className="font-mono">qreg</code>, <code className="font-mono">creg</code>, standard <code className="font-mono">qelib1.inc</code> gates (<code className="font-mono">id, x, y, z, h, s, sdg, t, tdg, rx, ry, rz, u1, u2, u3, cx, cy, cz, ch, swap, cp, ccx, cswap</code>), <code className="font-mono">measure</code>, <code className="font-mono">reset</code>, <code className="font-mono">barrier</code>, and classical <code className="font-mono">if</code> conditions. Custom <code className="font-mono">gate</code> macro definitions are explicitly rejected.
                    </p>
                  </div>
                  <div>
                    <h3 className="font-serif" style={{ fontSize: 18, marginBottom: 4 }}>Licence</h3>
                    <p style={{ margin: 0 }}>Open-source under the MIT Licence. Zero paid APIs or external hardware required.</p>
                  </div>
                </div>
              )}

              {activeModal === 'settings' && (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                  <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span style={{ fontSize: 13 }}>Default Measurement Shots (1 – 100,000)</span>
                    <input
                      type="number"
                      className="psi-input font-mono"
                      min={1}
                      max={100000}
                      value={preferences.defaultShots}
                      onChange={(e) =>
                        updatePreferences({
                          defaultShots: Math.min(100000, Math.max(1, Number(e.target.value) || 1024)),
                        })
                      }
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span style={{ fontSize: 13 }}>Default Deterministic PRNG Seed</span>
                    <input
                      type="text"
                      className="psi-input font-mono"
                      value={preferences.defaultSeed}
                      onChange={(e) => updatePreferences({ defaultSeed: e.target.value })}
                    />
                  </label>

                  <label style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    <span style={{ fontSize: 13 }}>Motion &amp; Animations</span>
                    <select
                      className="psi-select"
                      value={preferences.reducedMotion}
                      onChange={(e) =>
                        updatePreferences({
                          reducedMotion: e.target.value as UserPreferences['reducedMotion'],
                        })
                      }
                    >
                      <option value="system">Follow OS reduced-motion setting</option>
                      <option value="full">Full scientific animations</option>
                      <option value="reduce">Reduce animations</option>
                    </select>
                  </label>

                  <div style={{ fontSize: 12, color: 'var(--psi-text-muted)' }}>
                    Changes take effect immediately and persist locally in IndexedDB.
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
