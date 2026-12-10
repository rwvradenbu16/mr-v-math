const MathGrapher = {
  mapX: (x, xMin, xMax, w) => ((x - xMin) / (xMax - xMin)) * w,
  mapY: (y, yMin, yMax, h) => h - ((y - yMin) / (yMax - yMin)) * h,
  drawAxes(xMin, xMax, yMin, yMax, w = 200, h = 150, opts = {}) {
    let axes = '';
    if (yMin <= 0 && yMax >= 0) {
      const y0 = this.mapY(0, yMin, yMax, h);
      axes += `<line x1="0" y1="${y0}" x2="${w}" y2="${y0}" stroke="#a8bba2" stroke-width="1.5" />`;
      axes += `<text x="${w - 10}" y="${Math.max(12, y0 - 5)}" font-size="10" fill="#88a07c">x</text>`;
    }
    if (xMin <= 0 && xMax >= 0) {
      const x0 = this.mapX(0, xMin, xMax, w);
      const yBottom = opts.yAxisBottom ?? h;
      const yLabelX = opts.yLabelX ?? x0 + 5;
      const yLabelY = opts.yLabelY ?? 11;
      axes += `<line x1="${x0}" y1="0" x2="${x0}" y2="${yBottom}" stroke="#a8bba2" stroke-width="1.5" />`;
      axes += `<text x="${yLabelX}" y="${yLabelY}" font-size="10" fill="#88a07c">y</text>`;
    }
    return axes;
  },
  plotX(fn, xStart, xEnd, xMin, xMax, yMin, yMax, w = 200, h = 150) {
    let path = '';
    const steps = 100;
    for (let i = 0; i <= steps; i++) {
      const x = xStart + (xEnd - xStart) * (i / steps);
      const px = this.mapX(x, xMin, xMax, w);
      const py = this.mapY(fn(x), yMin, yMax, h);
      path +=
        i === 0
          ? `M ${px.toFixed(2)},${py.toFixed(2)} `
          : `L ${px.toFixed(2)},${py.toFixed(2)} `;
    }
    return path;
  },
  plotY(fn, yStart, yEnd, xMin, xMax, yMin, yMax, w = 200, h = 150) {
    let path = '';
    const steps = 100;
    for (let i = 0; i <= steps; i++) {
      const y = yStart + (yEnd - yStart) * (i / steps);
      const px = this.mapX(fn(y), xMin, xMax, w);
      const py = this.mapY(y, yMin, yMax, h);
      path +=
        i === 0
          ? `M ${px.toFixed(2)},${py.toFixed(2)} `
          : `L ${px.toFixed(2)},${py.toFixed(2)} `;
    }
    return path;
  },
  plotAreaX(fTop, fBot, xStart, xEnd, xMin, xMax, yMin, yMax, w = 200, h = 150) {
    let path = this.plotX(fTop, xStart, xEnd, xMin, xMax, yMin, yMax, w, h);
    for (let i = 100; i >= 0; i--) {
      const x = xStart + (xEnd - xStart) * (i / 100);
      path += ` L ${this.mapX(x, xMin, xMax, w).toFixed(2)},${this.mapY(
        fBot(x),
        yMin,
        yMax,
        h
      ).toFixed(2)}`;
    }
    return `${path} Z`;
  },
  plotAreaY(fRight, fLeft, yStart, yEnd, xMin, xMax, yMin, yMax, w = 200, h = 150) {
    let path = this.plotY(fRight, yStart, yEnd, xMin, xMax, yMin, yMax, w, h);
    for (let i = 100; i >= 0; i--) {
      const y = yStart + (yEnd - yStart) * (i / 100);
      path += ` L ${this.mapX(fLeft(y), xMin, xMax, w).toFixed(2)},${this.mapY(
        y,
        yMin,
        yMax,
        h
      ).toFixed(2)}`;
    }
    return `${path} Z`;
  },
};

const FIGURES = {
  valley: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-3, 3, -1, 5)}
    <path d="${MathGrapher.plotAreaX(() => 4, (x) => x * x, -2, 2, -3, 3, -1, 5)}" fill="var(--hj-accent)" opacity="0.6"/>
    <path d="${MathGrapher.plotX((x) => x * x, -2.35, 2.35, -3, 3, -1, 5)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <line x1="0" y1="${MathGrapher.mapY(4, -1, 5, 150)}" x2="200" y2="${MathGrapher.mapY(4, -1, 5, 150)}" stroke="var(--hj-primary)" stroke-width="2"/>
    <text x="48" y="18" font-size="11" fill="var(--hj-text)" text-anchor="middle">y = 4</text>
    <text x="150" y="114" font-size="11" fill="var(--hj-text)">y = x²</text>
  </svg>`,
  vine: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-1.9, 0.6, -0.5, 2.5)}
    <path d="${MathGrapher.plotAreaY(() => 0, (y) => y * y - 2 * y, 0, 2, -1.9, 0.6, -0.5, 2.5)}" fill="var(--hj-accent)" opacity="0.6"/>
    <path d="${MathGrapher.plotY((y) => y * y - 2 * y, -0.25, 2.25, -1.9, 0.6, -0.5, 2.5)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <text x="10" y="34" font-size="11" fill="var(--hj-text)">x = y² − 2y</text>
    <text x="158" y="79" font-size="10" fill="var(--hj-text)">x = 0</text>
  </svg>`,
  streams: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-3.2, 10.8, -2.5, 2.5, 200, 150, {
      yLabelX: MathGrapher.mapX(0, -3.2, 10.8, 200) - 10,
      yLabelY: 144,
    })}
    <path d="${MathGrapher.plotAreaY((y) => -y * y * y + 2 * y + 4, (y) => y * y - 2 * y, -1, 2, -3.2, 10.8, -2.5, 2.5)}" fill="var(--hj-accent)" opacity="0.6"/>
    <path d="${MathGrapher.plotAreaY((y) => y * y - 2 * y, (y) => -y * y * y + 2 * y + 4, -2, -1, -3.2, 10.8, -2.5, 2.5)}" fill="var(--hj-secondary)" opacity="0.55"/>
    <path d="${MathGrapher.plotY((y) => y * y - 2 * y, -2.25, 2.25, -3.2, 10.8, -2.5, 2.5)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <path d="${MathGrapher.plotY((y) => -y * y * y + 2 * y + 4, -2.25, 2.25, -3.2, 10.8, -2.5, 2.5)}" stroke="var(--hj-primary-hover)" stroke-width="2" fill="none"/>
    <text x="5" y="46" font-size="11" fill="var(--hj-text)">g(y)</text>
    <text x="134" y="48" font-size="11" fill="var(--hj-text)">f(y)</text>
  </svg>`,
  pond: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    <ellipse cx="100" cy="94" rx="68" ry="26" fill="var(--hj-accent)" opacity="0.3" stroke="var(--hj-secondary)"/>
    <polygon points="42,108 158,108 100,14" fill="var(--hj-accent)" opacity="0.7" stroke="var(--hj-primary)" stroke-width="2"/>
    <line x1="42" y1="108" x2="158" y2="108" stroke="var(--hj-primary-hover)" stroke-width="2" stroke-dasharray="2,2"/>
    <line x1="100" y1="108" x2="100" y2="14" stroke="var(--hj-primary-hover)" stroke-width="1.5" stroke-dasharray="2,2"/>
    <text x="136" y="54" font-size="9.5" fill="var(--hj-text)">h = (√3/2)s</text>
    <text x="100" y="138" font-size="10" fill="var(--hj-text)" text-anchor="middle">s = 2√(16 − x²)</text>
    <text x="174" y="111" font-size="10" fill="var(--hj-text)">dx</text>
  </svg>`,
  vessel: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-1, 5, -3, 3)}
    <path d="${MathGrapher.plotAreaX((x) => Math.sqrt(x), (x) => -Math.sqrt(x), 0, 4, -1, 5, -3, 3)}" fill="var(--hj-accent)" opacity="0.3"/>
    <path d="${MathGrapher.plotX((x) => Math.sqrt(x), 0, 4, -1, 5, -3, 3)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <ellipse cx="${MathGrapher.mapX(2.5, -1, 5, 200)}" cy="75" rx="6" ry="${(150 / 6) * Math.sqrt(2.5)}" fill="var(--hj-primary)" opacity="0.5"/>
    <line x1="${MathGrapher.mapX(2.5, -1, 5, 200)}" y1="75" x2="${MathGrapher.mapX(2.5, -1, 5, 200)}" y2="${MathGrapher.mapY(Math.sqrt(2.5), -3, 3, 150)}" stroke="#ffffff" stroke-width="2"/>
    <text x="130" y="58" font-size="10" fill="var(--hj-text)">r = √x</text>
    <text x="117" y="133" font-size="10" fill="var(--hj-text)" text-anchor="middle">dx</text>
  </svg>`,
  wheel: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-1, 3, -1, 5)}
    <path d="${MathGrapher.plotAreaY((y) => Math.sqrt(y), (y) => y / 2, 0, 4, -1, 3, -1, 5)}" fill="var(--hj-accent)" opacity="0.6"/>
    <path d="${MathGrapher.plotY((y) => Math.sqrt(y), 0, 4.3, -1, 3, -1, 5)}" stroke="var(--hj-primary)" stroke-width="1.8" fill="none"/>
    <path d="${MathGrapher.plotY((y) => y / 2, -0.4, 4.4, -1, 3, -1, 5)}" stroke="var(--hj-primary-hover)" stroke-width="1.8" fill="none"/>
    <rect x="${MathGrapher.mapX(1.1, -1, 3, 200)}" y="${MathGrapher.mapY(2.2, -1, 5, 150)}" width="${(Math.sqrt(2.2) - 1.1) * (200 / 4)}" height="4" fill="var(--hj-primary)" opacity="0.85"/>
    <line x1="${MathGrapher.mapX(0, -1, 3, 200)}" y1="${MathGrapher.mapY(1.2, -1, 5, 150)}" x2="${MathGrapher.mapX(Math.sqrt(1.2), -1, 3, 200)}" y2="${MathGrapher.mapY(1.2, -1, 5, 150)}" stroke="var(--hj-primary)" stroke-width="1.5" stroke-dasharray="2,2"/>
    <line x1="${MathGrapher.mapX(0, -1, 3, 200)}" y1="${MathGrapher.mapY(3.2, -1, 5, 150)}" x2="${MathGrapher.mapX(1.6, -1, 3, 200)}" y2="${MathGrapher.mapY(3.2, -1, 5, 150)}" stroke="var(--hj-primary-hover)" stroke-width="1.5" stroke-dasharray="2,2"/>
    <text x="132" y="112" font-size="10" fill="var(--hj-text)">R = √y</text>
    <text x="56" y="35" font-size="10" fill="var(--hj-text)">r = y/2</text>
    <text x="148" y="74" font-size="10" fill="var(--hj-text)">dy</text>
  </svg>`,
  terraces: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-1.5, 1.5, -0.3, 1.2, 200, 150, {
      yAxisBottom: 124,
    })}
    <path d="${MathGrapher.plotAreaY((y) => Math.sqrt(y), (y) => -Math.sqrt(y), 0, 1, -1.5, 1.5, -0.3, 1.2)}" fill="var(--hj-accent)" opacity="0.3"/>
    <path d="${MathGrapher.plotX((x) => x * x, -1.08, 1.08, -1.5, 1.5, -0.3, 1.2)}" stroke="var(--hj-primary)" stroke-width="1.8" fill="none"/>
    <line x1="${MathGrapher.mapX(-1, -1.5, 1.5, 200)}" y1="${MathGrapher.mapY(1, -0.3, 1.2, 150)}" x2="${MathGrapher.mapX(1, -1.5, 1.5, 200)}" y2="${MathGrapher.mapY(1, -0.3, 1.2, 150)}" stroke="var(--hj-primary)" stroke-width="1.8"/>
    <polygon points="62,92 138,92 138,34 62,34" fill="var(--hj-accent)" opacity="0.7" stroke="var(--hj-primary)" stroke-width="2"/>
    <line x1="62" y1="92" x2="138" y2="92" stroke="var(--hj-primary-hover)" stroke-width="2" stroke-dasharray="2,2"/>
    <text x="100" y="138" font-size="10" fill="var(--hj-text)" text-anchor="middle">s = 2√y</text>
    <text x="174" y="66" font-size="10" fill="var(--hj-text)">dy</text>
  </svg>`,
  cedar: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-2.4, 3.0, -5.4, 5.4)}
    <path d="${MathGrapher.plotAreaX((x) => 4 - x * x, (x) => x * x - 4, -2, 2, -2.4, 3.0, -5.4, 5.4)}" fill="var(--hj-accent)" opacity="0.5"/>
    <path d="${MathGrapher.plotX((x) => 4 - x * x, -2.15, 2.15, -2.4, 3.0, -5.4, 5.4)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <path d="${MathGrapher.plotX((x) => x * x - 4, -2.15, 2.15, -2.4, 3.0, -5.4, 5.4)}" stroke="var(--hj-primary-hover)" stroke-width="2" fill="none"/>
    <line x1="${MathGrapher.mapX(0.8, -2.4, 3.0, 200)}" y1="${MathGrapher.mapY(3.36, -5.4, 5.4, 150)}" x2="${MathGrapher.mapX(0.8, -2.4, 3.0, 200)}" y2="${MathGrapher.mapY(-3.36, -5.4, 5.4, 150)}" stroke="var(--hj-primary-hover)" stroke-width="1.5" stroke-dasharray="2,2"/>
    <path d="M ${MathGrapher.mapX(0.8, -2.4, 3.0, 200)} ${MathGrapher.mapY(3.36, -5.4, 5.4, 150)} A 16 ${(MathGrapher.mapY(-3.36, -5.4, 5.4, 150) - MathGrapher.mapY(3.36, -5.4, 5.4, 150)) / 2} 0 0 1 ${MathGrapher.mapX(0.8, -2.4, 3.0, 200)} ${MathGrapher.mapY(-3.36, -5.4, 5.4, 150)} Z" fill="var(--hj-primary)" opacity="0.5"/>
    <text x="144" y="24" font-size="10" fill="var(--hj-text)">r = 4 − x²</text>
    <text x="148" y="136" font-size="10" fill="var(--hj-text)">dx</text>
  </svg>`,
  horn: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(0, 6, -3.2, 1.8)}
    <path d="${MathGrapher.plotAreaX((x) => 1 / x, () => 0, 1, 5, 0, 6, -3.2, 1.8)}" fill="var(--hj-accent)" opacity="0.6"/>
    <path d="${MathGrapher.plotAreaX(() => -2, (x) => -2 - 1 / x, 1, 5, 0, 6, -3.2, 1.8)}" fill="var(--hj-accent)" opacity="0.25"/>
    <path d="${MathGrapher.plotX((x) => 1 / x, 0.75, 5.5, 0, 6, -3.2, 1.8)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <line x1="0" y1="${MathGrapher.mapY(-1, -3.2, 1.8, 150)}" x2="200" y2="${MathGrapher.mapY(-1, -3.2, 1.8, 150)}" stroke="var(--hj-primary-hover)" stroke-width="1.5" stroke-dasharray="5,4"/>
    <line x1="${MathGrapher.mapX(2, 0, 6, 200)}" y1="${MathGrapher.mapY(-1, -3.2, 1.8, 150)}" x2="${MathGrapher.mapX(2, 0, 6, 200)}" y2="${MathGrapher.mapY(0.5, -3.2, 1.8, 150)}" stroke="var(--hj-primary)" stroke-width="2"/>
    <line x1="${MathGrapher.mapX(2.2, 0, 6, 200)}" y1="${MathGrapher.mapY(-1, -3.2, 1.8, 150)}" x2="${MathGrapher.mapX(2.2, 0, 6, 200)}" y2="${MathGrapher.mapY(0, -3.2, 1.8, 150)}" stroke="var(--hj-primary-hover)" stroke-width="2"/>
    <text x="92" y="22" font-size="10" fill="var(--hj-text)">R = 1/x + 1</text>
    <text x="82" y="72" font-size="10" fill="var(--hj-text)">r = 1</text>
    <text x="156" y="98" font-size="10" fill="var(--hj-text)">y = −1</text>
  </svg>`,
  moons: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-2.8, 5.2, -3.0, 3.0)}
    <circle cx="${MathGrapher.mapX(0, -2.8, 5.2, 200)}" cy="75" r="50" fill="var(--hj-secondary)" opacity="0.1" stroke="var(--hj-secondary)" stroke-width="1"/>
    <ellipse cx="${MathGrapher.mapX(0, -2.8, 5.2, 200)}" cy="75" rx="50" ry="11" fill="none" stroke="var(--hj-secondary)" stroke-width="1" opacity="0.5" stroke-dasharray="4,4"/>
    <circle cx="${MathGrapher.mapX(2, -2.8, 5.2, 200)}" cy="75" r="50" fill="var(--hj-secondary)" opacity="0.1" stroke="var(--hj-secondary)" stroke-width="1"/>
    <ellipse cx="${MathGrapher.mapX(2, -2.8, 5.2, 200)}" cy="75" rx="50" ry="11" fill="none" stroke="var(--hj-secondary)" stroke-width="1" opacity="0.5" stroke-dasharray="4,4"/>
    <path d="${MathGrapher.plotAreaX((x) => Math.sqrt(4 - x * x), (x) => -Math.sqrt(4 - x * x), 1, 2, -2.8, 5.2, -3.0, 3.0)}" fill="var(--hj-accent)" opacity="0.6" stroke="var(--hj-primary)" stroke-width="2"/>
    <ellipse cx="${MathGrapher.mapX(1.3, -2.8, 5.2, 200)}" cy="75" rx="4" ry="${25 * Math.sqrt(4 - 1.3 * 1.3)}" fill="var(--hj-primary)" opacity="0.8"/>
    <line x1="${MathGrapher.mapX(1.3, -2.8, 5.2, 200)}" y1="75" x2="${MathGrapher.mapX(1.3, -2.8, 5.2, 200)}" y2="${MathGrapher.mapY(Math.sqrt(4 - 1.3 * 1.3), -3.0, 3.0, 150)}" stroke="#ffffff" stroke-width="1.5"/>
    <line x1="104" y1="42" x2="124" y2="18" stroke="var(--hj-ink-soft)" stroke-width="0.9"/>
    <text x="128" y="15" font-size="10" fill="var(--hj-text)">r = √(4 − x²)</text>
    <text x="106" y="142" font-size="10" fill="var(--hj-text)" text-anchor="middle">dx</text>
  </svg>`,
};

export function getFigureSvg(figureKey) {
  if (!figureKey) return '';
  const fn = FIGURES[String(figureKey).toLowerCase()];
  return fn ? fn() : '';
}
