export const COURSES = [
  {
    id: 'calc-ab',
    name: 'AP Calculus AB',
    shortName: 'Calc AB',
    colorName: 'Purple',
    formula: '\\frac{d}{dx}\\!\\int_a^x f(t)\\,dt = f(x)',
    description:
      'Limits, derivatives, contextual and analytical applications, differential equations, and integration.',
    units: [
      { id: 'ab-u1', number: 1, title: 'Limits and Continuity' },
      {
        id: 'ab-u2',
        number: 2,
        title: 'Differentiation: Definition and Fundamental Properties',
      },
      {
        id: 'ab-u3',
        number: 3,
        title: 'Differentiation: Composite, Implicit, and Inverse Functions',
      },
      {
        id: 'ab-u4',
        number: 4,
        title: 'Contextual Applications of Differentiation',
      },
      {
        id: 'ab-u5',
        number: 5,
        title: 'Analytical Applications of Differentiation',
      },
      {
        id: 'ab-u6',
        number: 6,
        title: 'Integration and Accumulation of Change',
      },
      { id: 'ab-u7', number: 7, title: 'Differential Equations' },
      { id: 'ab-u8', number: 8, title: 'Applications of Integration' },
    ],
  },
  {
    id: 'precalc',
    name: 'AP Precalculus',
    shortName: 'Precalc',
    colorName: 'Red',
    formula: 'f(x) = a\\sin\\bigl(b(x - c)\\bigr) + d',
    description:
      'Polynomial, rational, exponential, logarithmic, trigonometric, polar, parametric, and matrix functions.',
    units: [
      { id: 'pc-u1', number: 1, title: 'Polynomial and Rational Functions' },
      { id: 'pc-u2', number: 2, title: 'Exponential and Logarithmic Functions' },
      { id: 'pc-u3', number: 3, title: 'Trigonometric and Polar Functions' },
      {
        id: 'pc-u4',
        number: 4,
        title: 'Functions Involving Parameters, Vectors, and Matrices',
      },
    ],
  },
  {
    id: 'calc-bc',
    name: 'AP Calculus BC',
    shortName: 'Calc BC',
    colorName: 'Sage Green',
    formula: '\\sum_{n=0}^{\\infty} \\frac{f^{(n)}(a)}{n!}(x - a)^n',
    description:
      'Complete AB calculus foundations plus parametric, polar, vector calculus, and infinite series.',
    units: [
      { id: 'bc-u1', number: 1, title: 'Limits and Continuity' },
      {
        id: 'bc-u2',
        number: 2,
        title: 'Differentiation: Definition and Fundamental Properties',
      },
      {
        id: 'bc-u3',
        number: 3,
        title: 'Differentiation: Composite, Implicit, and Inverse Functions',
      },
      {
        id: 'bc-u4',
        number: 4,
        title: 'Contextual Applications of Differentiation',
      },
      {
        id: 'bc-u5',
        number: 5,
        title: 'Analytical Applications of Differentiation',
      },
      {
        id: 'bc-u6',
        number: 6,
        title: 'Integration and Accumulation of Change',
      },
      { id: 'bc-u7', number: 7, title: 'Differential Equations' },
      { id: 'bc-u8', number: 8, title: 'Applications of Integration' },
      {
        id: 'bc-u9',
        number: 9,
        title:
          'Parametric Equations, Polar Coordinates, and Vector-Valued Functions',
      },
      { id: 'bc-u10', number: 10, title: 'Infinite Sequences and Series' },
    ],
  },
  {
    id: 'aice-ts',
    name: 'AICE Thinking Skills',
    shortName: 'Thinking Skills',
    colorName: 'Blue',
    formula: '(P \\to Q) \\land P \\;\\vdash\\; Q',
    description:
      'Critical thinking, problem solving, critical reasoning, and exam preparation.',
    units: [
      { id: 'ts-u1', number: 1, title: 'Critical Thinking - First Skills' },
      { id: 'ts-u2', number: 2, title: 'Critical Thinking - Further Skills' },
      { id: 'ts-u3', number: 3, title: 'Problem Solving' },
      { id: 'ts-u4', number: 4, title: 'Critical Reasoning' },
      { id: 'ts-u5', number: 5, title: 'Advanced Problem Solving' },
      { id: 'ts-u6', number: 6, title: 'Advanced Critical Thinking - PBL' },
      { id: 'ts-u7', number: 7, title: 'Exam Review' },
    ],
  },
];

export const COURSES_BY_ID = Object.fromEntries(
  COURSES.map((course) => [course.id, course])
);
