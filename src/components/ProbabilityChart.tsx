import React from 'react';

export interface ProbabilityBarDatum {
  label: string;
  ideal: number;
  noisy?: number;
  count?: number;
  noisyCount?: number;
}

interface ProbabilityChartProps {
  data: ProbabilityBarDatum[];
  title?: string;
  showCounts?: boolean;
  maxBars?: number;
  height?: number;
}

export const ProbabilityChart: React.FC<ProbabilityChartProps> = ({
  data,
  title,
  showCounts = false,
  maxBars = 16,
  height = 200,
}) => {
  const visible = data.slice(0, maxBars);
  const hasNoisy = visible.some((d) => d.noisy !== undefined);

  if (visible.length === 0) {
    return (
      <div className="text-xs" style={{ color: 'var(--psi-text-muted)', padding: '16px 0' }}>
        No measurement outcomes to display.
      </div>
    );
  }

  return (
    <div style={{ width: '100%' }}>
      {title && (
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: 10,
          }}
        >
          <span style={{ fontSize: 12, color: 'var(--psi-text-secondary)', fontWeight: 500 }}>
            {title}
          </span>
          {hasNoisy && (
            <div style={{ display: 'flex', gap: 12, fontSize: 11, color: 'var(--psi-text-muted)' }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, background: '#F1E9D8', display: 'inline-block' }} />
                Ideal
              </span>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                <span style={{ width: 9, height: 9, background: '#C96A5B', display: 'inline-block' }} />
                Noisy
              </span>
            </div>
          )}
        </div>
      )}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: `repeat(${visible.length}, minmax(28px, 1fr))`,
          gap: 8,
          alignItems: 'end',
          height,
          padding: '12px 8px 26px 8px',
          border: '1px solid var(--psi-border)',
          background: 'var(--psi-bg-primary)',
          borderRadius: 3,
          position: 'relative',
          overflowX: 'auto',
        }}
        role="img"
        aria-label={title || 'Quantum measurement probability distribution'}
      >
        {/* Horizontal reference lines */}
        {[0.25, 0.5, 0.75, 1].map((tick) => (
          <div
            key={tick}
            style={{
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 26 + tick * (height - 46),
              borderTop: '1px dashed rgba(59, 57, 53, 0.65)',
              pointerEvents: 'none',
            }}
          >
            <span
              className="font-mono"
              style={{
                position: 'absolute',
                right: 6,
                top: -13,
                fontSize: 9.5,
                color: 'var(--psi-text-muted)',
              }}
            >
              {(tick * 100).toFixed(0)}%
            </span>
          </div>
        ))}

        {visible.map((d) => {
          const idealH = Math.max(2, Math.min(1, d.ideal) * (height - 46));
          const noisyH =
            d.noisy !== undefined ? Math.max(2, Math.min(1, d.noisy) * (height - 46)) : 0;

          return (
            <div
              key={d.label}
              title={`|${d.label}⟩ — Ideal: ${(d.ideal * 100).toFixed(2)}%${
                d.count !== undefined ? ` (${d.count} shots)` : ''
              }${
                d.noisy !== undefined
                  ? ` | Noisy: ${(d.noisy * 100).toFixed(2)}%${
                      d.noisyCount !== undefined ? ` (${d.noisyCount} shots)` : ''
                    }`
                  : ''
              }`}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'flex-end',
                height: '100%',
                position: 'relative',
                zIndex: 1,
              }}
            >
              <span
                className="font-mono"
                style={{
                  fontSize: 10,
                  color: 'var(--psi-text-secondary)',
                  marginBottom: 4,
                }}
              >
                {showCounts && d.count !== undefined
                  ? d.count
                  : `${(d.ideal * 100).toFixed(1)}%`}
              </span>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 3, width: '100%', justifyContent: 'center' }}>
                <div
                  style={{
                    width: hasNoisy ? 12 : 20,
                    height: idealH,
                    background: '#F1E9D8',
                    transition: 'height 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                    borderRadius: '1px 1px 0 0',
                  }}
                />
                {d.noisy !== undefined && (
                  <div
                    style={{
                      width: 12,
                      height: noisyH,
                      background: '#C96A5B',
                      transition: 'height 220ms cubic-bezier(0.22, 1, 0.36, 1)',
                      borderRadius: '1px 1px 0 0',
                    }}
                  />
                )}
              </div>
              <span
                className="font-mono"
                style={{
                  position: 'absolute',
                  bottom: -21,
                  fontSize: 10.5,
                  color: 'var(--psi-text-primary)',
                  whiteSpace: 'nowrap',
                }}
              >
                {d.label}
              </span>
            </div>
          );
        })}
      </div>
    </div>
  );
};
