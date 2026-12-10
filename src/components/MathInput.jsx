import {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useRef,
} from 'react';
import 'mathlive';
import { MathfieldElement } from 'mathlive';

// Point MathLive to bundled local fonts (safe on Chromebooks and GitHub Pages subpaths)
MathfieldElement.fontsDirectory = new URL(
  'mathlive-fonts',
  document.baseURI
).href;
MathfieldElement.soundsDirectory = null;

/**
 * Inline WYSIWYG math editor powered by MathLive, with an upright sans-serif
 * placeholder overlay and no gray typing highlight.
 */
const MathInput = forwardRef(function MathInput(
  {
    value = '',
    onChange,
    onSubmit,
    placeholder = 'Type fraction, expression, or decimal…',
    className = '',
    ariaLabel = 'Math answer',
  },
  ref
) {
  const mfRef = useRef(null);
  const onChangeRef = useRef(onChange);
  const onSubmitRef = useRef(onSubmit);

  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    onSubmitRef.current = onSubmit;
  }, [onSubmit]);

  useEffect(() => {
    const mf = mfRef.current;
    if (!mf) return;

    mf.mathVirtualKeyboardPolicy = 'manual';
    mf.smartFence = true;
    mf.smartSuperscript = true;
    mf.inlineShortcuts = {
      ...mf.inlineShortcuts,
      pi: '\\pi',
      sqrt: '\\sqrt{#0}',
      ln: '\\ln\\left(#0\\right)',
    };

    const handleInput = () => {
      onChangeRef.current?.(mf.value);
    };

    const handleKeyDown = (e) => {
      if (e.key === 'Enter' && !e.shiftKey) {
        e.preventDefault();
        onSubmitRef.current?.(mf.value);
      }
    };

    mf.addEventListener('input', handleInput);
    mf.addEventListener('keydown', handleKeyDown);
    return () => {
      mf.removeEventListener('input', handleInput);
      mf.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  useEffect(() => {
    const mf = mfRef.current;
    if (!mf) return;
    if (mf.value !== value) {
      mf.value = value;
    }
  }, [value]);

  useImperativeHandle(ref, () => ({
    insertLatex(latex) {
      const mf = mfRef.current;
      if (!mf) return;
      mf.executeCommand(['insert', latex]);
      mf.focus();
    },
    focus() {
      mfRef.current?.focus();
    },
  }));

  const isEmpty = !String(value || '').trim();

  return (
    <div
      className={`math-input-wrap ${className}`}
      onClick={() => mfRef.current?.focus()}
    >
      {isEmpty && placeholder && (
        <span className="math-input-placeholder" aria-hidden="true">
          {placeholder}
        </span>
      )}
      <math-field ref={mfRef} aria-label={ariaLabel} />
    </div>
  );
});

export default MathInput;
