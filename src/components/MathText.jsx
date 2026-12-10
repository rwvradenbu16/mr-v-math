import { memo } from 'react';
import MathTex from './MathTex.jsx';

/**
 * Renders prose containing inline $...$ LaTeX segments via MathJax v4 (STIX Two).
 */
const MathText = memo(function MathText({ text, className = '' }) {
  const raw = String(text || '');
  const parts = raw.split(/\$([^$]+)\$/g);

  return (
    <span className={className}>
      {parts.map((part, idx) =>
        idx % 2 === 1 ? (
          <MathTex key={idx} tex={part} />
        ) : (
          <span key={idx}>{part}</span>
        )
      )}
    </span>
  );
});

export default MathText;
