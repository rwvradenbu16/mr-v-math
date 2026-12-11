# Mr. V. Math — Project Rules & Architecture Guide

This is the central reference for AI agents and contributors working on **Mr. V. Math** (`C:\Projects\mr-v-math`). Follow these standards on every change unless Mr. V. explicitly asks to override them.

---

## 1. Tech Stack & Hosting
- **Frontend:** Vite + React using `HashRouter` (`base: './'`, `build.target: 'es2020'`).
- **Hosting:** GitHub Pages at `https://rwvradenbu16.github.io/mr-v-math/` (auto-deployed on push to `main` via `.github/workflows/deploy.yml`, with `public/.nojekyll`).
- **Backend:** Firebase Authentication + Cloud Firestore (`projectId: "mr-v-math"`).
- **Bundle Discipline:** Keep `firebase`, `mathlive`, and `vendor` (`react`, `react-dom`, `react-router-dom`) in separate chunks (`vite.config.js`), and **lazy-load every app** (`React.lazy`) so students on low-end school Chromebooks behind SonicWall only download what they open.

---

## 2. School Access, Privacy & Roster Rules (FERPA)
- **Allowed School Domain:** `@patelhs.org` for students (`SCHOOL_DOMAIN = 'patelhs.org'`).
- **Teacher Accounts:** `rwvradenbu16@gmail.com` and `richard.vradenburgh@patelhs.org` (`src/firebase/firebaseConfig.js` and `firestore.rules`). Do not lock Google's OAuth picker with `hd` so both teacher accounts work seamlessly.
- **Zero Student Data in Repo:** NEVER commit real student names, Student IDs, emails, or `.csv`/`.tsv` exports (`*.csv` and `*.tsv` are ignored in `.gitignore`). Keep any test/sample fixtures 100% fictional.
- **Course Enrollment Gating:**
  - Students may only view courses and apps where they are enrolled as **Current** or **Past** (`emailIndex/{email}`).
  - Imports accept Patel High School's SIS CSV format (`Class, Last, First M, Student ID, Grade`) and auto-match via `first.last@patelhs.org`.
  - Unmatched `@patelhs.org` students submit a one-time Student ID request (`joinRequests/{email}`); teacher approval permanently saves their email into `students/{studentId}` and `emailIndex/{email}`.
  - New term/year CSV imports must preserve past course access and previously linked emails.
- **Public / Restricted Sharing Toggle:**
  - Teachers can toggle `siteConfig/access.publicAccess` between **Restricted** (roster + teacher only) and **Public** (open to outside guests without sign-in) from the navbar or `/roster`.
  - Even in Public mode, all student roster records (`students`, `emailIndex`, `joinRequests`) and saved student submissions (`courseData`) remain strictly private under `firestore.rules`.

---

## 3. Aesthetic, Palette & Course Structure
- **Theme:** Polished, collegiate, Khan Academy-inspired layout on warm earthy neutrals (`src/styles/tokens.css`):
  - Canvas `#F7F5F0` (Warm Parchment), Surface `#FCFBF8`, Subtle `#EFECE4`, Ink `#23201C`.
  - Headings in `Newsreader` serif; UI in `Inter` sans-serif.
- **Brand & Sign-In Rules:**
  - Use **`Mr. V. Math`** as a clean typographic wordmark — **do NOT add a `"V"` icon badge** or decorative logo mark.
  - **Do NOT put decorative math formulas** (such as the Fundamental Theorem of Calculus) on the Sign-In page.
- **Course Color Schemes (`data-course`):**
  1. `calc-ab` — **AP Calculus AB**: Purple (`#5E4378`) — 8 official College Board CED units (`ab-u1`..`ab-u8`).
  2. `precalc` — **AP Precalculus**: Red (`#9E3A33`) — 4 official College Board CED units (`pc-u1`..`pc-u4`).
  3. `calc-bc` — **AP Calculus BC**: Sage Green (`#4A6B57`) — 10 official College Board CED units (`bc-u1`..`bc-u10`).
  4. `aice-ts` — **AICE Thinking Skills**: Blue (`#355C7D`) — 7 units (`ts-u1`..`ts-u7`, no underscores `_` in unit titles).

---

## 4. Math Rendering & WYSIWYG Input Standards
- **Display Math:** Use MathJax v4 (`mathjax-stix2`) via `<MathTex />` and `<MathText />` (`startup.typeset: false`, serialized promise queue).
- **Student Math Input:** Use inline WYSIWYG **MathLive** (`<MathInput />` in `src/components/MathInput.jsx`) with bundled local fonts (`public/mathlive-fonts`) — **never** add a separate live-preview box outside the input.
- **Input Styling Requirements:**
  - Disable MathLive's gray/active box highlight while typing (`--contains-highlight-background-color: transparent`, `--text-highlight-background-color: transparent`).
  - Render placeholder text in **upright sans-serif** (via overlay in `<MathInput />`), never in MathLive's LaTeX math-italic font.
  - **Only show helper symbol buttons that are not obvious keyboard strokes** (e.g., `π`, `√`). Do NOT add redundant buttons for `/` or `^`.

---

## 5. Fullscreen, Focus & Chromebook Performance
- **Immersive Fullscreen Default:** Dedicated learning activities (`immersive: true` in `src/config/appRegistry.js`) take over 100% of the viewport (hiding the hub navbar and breadcrumb bar) and pull the student into browser fullscreen on entry.
- **Current Towards Focusing on the Math:** If a student exits browser fullscreen during an immersive app, clicking anywhere on the screen (except explicit Exit or Fullscreen toggle controls tagged `data-no-auto-fs="true"`) automatically returns them to fullscreen.
- **Chromebook Performance:**
  - Never use jQuery, MathQuill CDN, or `backdrop-filter: blur()`.
  - Throttle canvas particle animations to `<= 30fps`, `dpr = 1`, reduced particle density, pause when `document.hidden`, and honor `prefers-reduced-motion` automatically (no need to clutter minimalist activity headers with a Motion toggle button).

---

## 6. Graphs, Visuals & Collaboration Workflow
- **Solution Graphs:** All SVG figures must be visually inspected before shipping so **no text labels intersect curves, shaded edges, axes, or other labels**.
- **Intentional Design Workflow:**
  - Always present proposed layouts, major UX shifts, and drafted artwork to Mr. V. for approval before deploying them into production.
  - Never leave placeholder or demo apps in `src/config/appRegistry.js`.
