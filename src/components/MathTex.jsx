import { memo, useEffect, useRef } from 'react';

// Serialized promise queue so MathJax v4 typeset calls never collide across nodes
let typesetQueue = Promise.resolve();

function enqueueTypeset(el, tex, display) {
  typesetQueue = typesetQueue
    .then(() => {
      if (!el || !el.isConnected || !window.MathJax?.typesetPromise) {
        return;
      }
      window.MathJax.typesetClear?.([el]);
      el.textContent = display ? `\\[${tex}\\]` : `\\(${tex}\\)`;
      return window.MathJax.typesetPromise([el]);
    })
    .catch(() => {
      // Keep raw fallback visible rather than crashing UI if CDN is blocked
    });
}

/**
 * Memoized MathJax v4 (mathjax-stix2) formula renderer.
 * Only typesets its own DOM element when `tex` or `display` changes.
 */
const MathTex = memo(function MathTex({ tex, display = false, className = '' }) {
  const ref = useRef(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    // Show clean raw TeX until MathJax finishes loading
    el.textContent = display ? `\\[${tex}\\]` : `\\(${tex}\\)`;

    if (window.MathJax?.typesetPromise) {
      enqueueTypeset(el, tex, display);
      return;
    }

    const onReady = () => enqueueTypeset(el, tex, display);
    window.addEventListener('mathjax-ready', onReady, { once: true });
    return () => window.removeEventListener('mathjax-ready', onReady);
  }, [tex, display]);

  const Tag = display ? 'div' : 'span';
  return <Tag ref={ref} className={className} />;
});

export default MathTex;
