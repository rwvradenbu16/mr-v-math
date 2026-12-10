import MathTex from '../../components/MathTex.jsx';
import { useAuth } from '../../firebase/AuthContext.jsx';

/**
 * Starter template for migrating an Apps Script app or building a new one.
 * Every app mounted inside AppShell automatically inherits its course CSS
 * variables (--course-accent, --course-tint, --course-border, --course-ink).
 */
export default function TemplateApp() {
  const { user } = useAuth();

  return (
    <section className="app-panel">
      <div className="app-header-row">
        <div>
          <h1 className="serif-heading" style={{ fontSize: '1.5rem' }}>
            New Classroom App Template
          </h1>
          <p style={{ margin: '4px 0 0', color: 'var(--ink-secondary)' }}>
            Signed in as {user.displayName} ({user.role})
          </p>
        </div>
      </div>

      <div className="formula-callout">
        <MathTex tex="f(x) = \lim_{h \to 0} \frac{f(x+h) - f(x)}{h}" display />
      </div>
    </section>
  );
}
