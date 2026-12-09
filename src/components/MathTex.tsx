import React, { useEffect, useRef } from 'react';
import katex from 'katex';

interface MathTexProps {
  math: string;
  display?: boolean;
  className?: string;
}

export const MathTex: React.FC<MathTexProps> = ({ math, display = false, className = '' }) => {
  const ref = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    if (!ref.current) return;
    try {
      katex.render(math, ref.current, {
        displayMode: display,
        throwOnError: false,
        strict: false,
      });
    } catch {
      ref.current.textContent = math;
    }
  }, [math, display]);

  return <span ref={ref} className={className} aria-label={math} />;
};
