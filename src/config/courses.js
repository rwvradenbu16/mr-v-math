export const COURSES = [
  {
    id: 'calc-ab',
    name: 'AP Calculus AB',
    shortName: 'Calc AB',
    colorName: 'Purple',
    formula: '\\frac{d}{dx}\\!\\int_a^x f(t)\\,dt = f(x)',
    description:
      'Limits, derivatives, related rates, optimization, and definite integrals.',
    units: [
      { id: 'ab-u1', number: 1, title: 'Limits & Continuity' },
      { id: 'ab-u2', number: 2, title: 'Differentiation: Definition & Rules' },
      { id: 'ab-u3', number: 3, title: 'Applications of Derivatives' },
      { id: 'ab-u4', number: 4, title: 'Integration & Accumulation' },
    ],
  },
  {
    id: 'precalc',
    name: 'AP Precalculus',
    shortName: 'Precalc',
    colorName: 'Red',
    formula: 'f(x) = a\\sin\\bigl(b(x - c)\\bigr) + d',
    description:
      'Polynomial, rational, exponential, logarithmic, and trigonometric modeling.',
    units: [
      { id: 'pc-u1', number: 1, title: 'Polynomial & Rational Functions' },
      { id: 'pc-u2', number: 2, title: 'Exponential & Logarithmic Functions' },
      { id: 'pc-u3', number: 3, title: 'Trigonometric & Polar Functions' },
    ],
  },
  {
    id: 'calc-bc',
    name: 'AP Calculus BC',
    shortName: 'Calc BC',
    colorName: 'Sage Green',
    formula: '\\sum_{n=0}^{\\infty} \\frac{f^{(n)}(a)}{n!}(x - a)^n',
    description:
      'Advanced integration techniques, parametric/polar calculus, and infinite series.',
    units: [
      { id: 'bc-u1', number: 1, title: 'Integration Techniques & Euler Method' },
      { id: 'bc-u2', number: 2, title: 'Parametric, Polar & Vector Functions' },
      { id: 'bc-u3', number: 3, title: 'Infinite Sequences & Series' },
    ],
  },
  {
    id: 'aice-ts',
    name: 'AICE Thinking Skills',
    shortName: 'Thinking Skills',
    colorName: 'Blue',
    formula: '(P \\to Q) \\land P \\;\\vdash\\; Q',
    description:
      'Structured problem solving, logical argumentation, and quantitative reasoning.',
    units: [
      { id: 'ts-u1', number: 1, title: 'Problem Solving & Modeling' },
      { id: 'ts-u2', number: 2, title: 'Critical Thinking & Argumentation' },
      { id: 'ts-u3', number: 3, title: 'Quantitative Reasoning & Data' },
    ],
  },
];

export const COURSES_BY_ID = Object.fromEntries(
  COURSES.map((course) => [course.id, course])
);
