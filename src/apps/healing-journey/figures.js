const MathGrapher = {
  mapX: (x, xMin, xMax, w) => ((x - xMin) / (xMax - xMin)) * w,
  mapY: (y, yMin, yMax, h) => h - ((y - yMin) / (yMax - yMin)) * h,
  drawAxes(xMin, xMax, yMin, yMax, w = 200, h = 150) {
    let axes = '';
    if (yMin <= 0 && yMax >= 0) {
      const y0 = this.mapY(0, yMin, yMax, h);
      axes += `<line x1="0" y1="${y0}" x2="${w}" y2="${y0}" stroke="#a8bba2" stroke-width="1.5" />`;
      axes += `<text x="${w - 10}" y="${y0 - 5}" font-size="10" fill="#a8bba2">x</text>`;
    }
    if (xMin <= 0 && xMax >= 0) {
      const x0 = this.mapX(0, xMin, xMax, w);
      axes += `<line x1="${x0}" y1="0" x2="${x0}" y2="${h}" stroke="#a8bba2" stroke-width="1.5" />`;
      axes += `<text x="${x0 + 5}" y="10" font-size="10" fill="#a8bba2">y</text>`;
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
    <path d="${MathGrapher.plotAreaX((x) => 4, (x) => x * x, -2, 2, -3, 3, -1, 5)}" fill="var(--hj-accent)" opacity="0.6"/>
    <path d="${MathGrapher.plotX((x) => x * x, -2.5, 2.5, -3, 3, -1, 5)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <line x1="0" y1="${MathGrapher.mapY(4, -1, 5, 150)}" x2="200" y2="${MathGrapher.mapY(4, -1, 5, 150)}" stroke="var(--hj-primary)" stroke-width="2"/>
    <text x="100" y="20" font-size="11" fill="var(--hj-text)" text-anchor="middle">y = 4</text>
    <text x="140" y="80" font-size="11" fill="var(--hj-text)">y = x²</text>
  </svg>`,
  vine: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-1.5, 0.5, -0.5, 2.5)}
    <path d="${MathGrapher.plotAreaY((y) => 0, (y) => y * y - 2 * y, 0, 2, -1.5, 0.5, -0.5, 2.5)}" fill="var(--hj-accent)" opacity="0.6"/>
    <path d="${MathGrapher.plotY((y) => y * y - 2 * y, -0.2, 2.2, -1.5, 0.5, -0.5, 2.5)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <text x="25" y="75" font-size="11" fill="var(--hj-text)">x = y² - 2y</text>
  </svg>`,
  streams: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-2, 11, -2.5, 2.5)}
    <path d="${MathGrapher.plotAreaY((y) => -y * y * y + 2 * y + 4, (y) => y * y - 2 * y, -1, 2, -2, 11, -2.5, 2.5)}" fill="var(--hj-accent)" opacity="0.6"/>
    <path d="${MathGrapher.plotAreaY((y) => y * y - 2 * y, (y) => -y * y * y + 2 * y + 4, -2, -1, -2, 11, -2.5, 2.5)}" fill="var(--hj-secondary)" opacity="0.55"/>
    <path d="${MathGrapher.plotY((y) => y * y - 2 * y, -2.3, 2.3, -2, 11, -2.5, 2.5)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <path d="${MathGrapher.plotY((y) => -y * y * y + 2 * y + 4, -2.3, 2.3, -2, 11, -2.5, 2.5)}" stroke="var(--hj-primary-hover)" stroke-width="2" fill="none"/>
    <text x="24" y="58" font-size="11" fill="var(--hj-text)">g(y)</text>
    <text x="115" y="45" font-size="11" fill="var(--hj-text)">f(y)</text>
  </svg>`,
  pond: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    <ellipse cx="100" cy="100" rx="70" ry="30" fill="var(--hj-accent)" opacity="0.3" stroke="var(--hj-secondary)"/>
    <polygon points="40,115 160,115 100,11" fill="var(--hj-accent)" opacity="0.7" stroke="var(--hj-primary)" stroke-width="2"/>
    <line x1="40" y1="115" x2="160" y2="115" stroke="var(--hj-primary-hover)" stroke-width="2" stroke-dasharray="2,2"/>
    <line x1="100" y1="115" x2="100" y2="11" stroke="var(--hj-primary-hover)" stroke-width="1.5" stroke-dasharray="2,2"/>
    <text x="105" y="60" font-size="9" fill="var(--hj-text)">h = s(√3)/2</text>
    <text x="100" y="132" font-size="10" fill="var(--hj-text)" text-anchor="middle">s = 2√(16-x²)</text>
    <text x="85" y="115" font-size="10" fill="var(--hj-text)">dx</text>
  </svg>`,
  vessel: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-1, 5, -3, 3)}
    <path d="${MathGrapher.plotAreaX((x) => Math.sqrt(x), (x) => -Math.sqrt(x), 0, 4, -1, 5, -3, 3)}" fill="var(--hj-accent)" opacity="0.3"/>
    <path d="${MathGrapher.plotX((x) => Math.sqrt(x), 0, 4, -1, 5, -3, 3)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <ellipse cx="${MathGrapher.mapX(2.5, -1, 5, 200)}" cy="75" rx="6" ry="${(150 / 6) * Math.sqrt(2.5)}" fill="var(--hj-primary)" opacity="0.5"/>
    <line x1="${MathGrapher.mapX(2.5, -1, 5, 200)}" y1="75" x2="${MathGrapher.mapX(2.5, -1, 5, 200)}" y2="${MathGrapher.mapY(Math.sqrt(2.5), -3, 3, 150)}" stroke="#ffffff" stroke-width="2"/>
    <text x="125" y="60" font-size="10" fill="var(--hj-text)">r = √x</text>
    <text x="105" y="105" font-size="10" fill="var(--hj-text)">dx</text>
  </svg>`,
  wheel: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-1, 3, -1, 5)}
    <path d="${MathGrapher.plotAreaY((y) => Math.sqrt(y), (y) => y / 2, 0, 4, -1, 3, -1, 5)}" fill="var(--hj-accent)" opacity="0.6"/>
    <rect x="${MathGrapher.mapX(1.1, -1, 3, 200)}" y="${MathGrapher.mapY(2.2, -1, 5, 150)}" width="${(Math.sqrt(2.2) - 1.1) * (200 / 4)}" height="4" fill="var(--hj-primary)" opacity="0.8"/>
    <line x1="${MathGrapher.mapX(0, -1, 3, 200)}" y1="${MathGrapher.mapY(1.2, -1, 5, 150)}" x2="${MathGrapher.mapX(Math.sqrt(1.2), -1, 3, 200)}" y2="${MathGrapher.mapY(1.2, -1, 5, 150)}" stroke="var(--hj-primary)" stroke-width="1.5" stroke-dasharray="2,2"/>
    <text x="80" y="115" font-size="10" fill="var(--hj-text)">R = √y</text>
    <line x1="${MathGrapher.mapX(0, -1, 3, 200)}" y1="${MathGrapher.mapY(3.2, -1, 5, 150)}" x2="${MathGrapher.mapX(1.6, -1, 3, 200)}" y2="${MathGrapher.mapY(3.2, -1, 5, 150)}" stroke="var(--hj-primary-hover)" stroke-width="1.5" stroke-dasharray="2,2"/>
    <text x="60" y="55" font-size="10" fill="var(--hj-text)">r = y/2</text>
    <text x="130" y="95" font-size="10" fill="var(--hj-text)">dy</text>
  </svg>`,
  terraces: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-1.5, 1.5, -0.2, 1.2)}
    <path d="${MathGrapher.plotAreaY((y) => Math.sqrt(y), (y) => -Math.sqrt(y), 0, 1, -1.5, 1.5, -0.2, 1.2)}" fill="var(--hj-accent)" opacity="0.3"/>
    <polygon points="60,90 140,90 140,30 60,30" fill="var(--hj-accent)" opacity="0.7" stroke="var(--hj-primary)" stroke-width="2"/>
    <line x1="60" y1="90" x2="140" y2="90" stroke="var(--hj-primary-hover)" stroke-width="2" stroke-dasharray="2,2"/>
    <text x="100" y="105" font-size="10" fill="var(--hj-text)" text-anchor="middle">s = 2√y</text>
    <text x="145" y="60" font-size="10" fill="var(--hj-text)">dy</text>
  </svg>`,
  cedar: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-2.5, 2.5, -5, 5)}
    <path d="${MathGrapher.plotAreaX((x) => 4 - x * x, (x) => x * x - 4, -2, 2, -2.5, 2.5, -5, 5)}" fill="var(--hj-accent)" opacity="0.5"/>
    <path d="${MathGrapher.plotX((x) => 4 - x * x, -2.2, 2.2, -2.5, 2.5, -5, 5)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <path d="${MathGrapher.plotX((x) => x * x - 4, -2.2, 2.2, -2.5, 2.5, -5, 5)}" stroke="var(--hj-primary-hover)" stroke-width="2" fill="none"/>
    <line x1="${MathGrapher.mapX(0.8, -2.5, 2.5, 200)}" y1="${MathGrapher.mapY(3.36, -5, 5, 150)}" x2="${MathGrapher.mapX(0.8, -2.5, 2.5, 200)}" y2="${MathGrapher.mapY(-3.36, -5, 5, 150)}" stroke="var(--hj-primary-hover)" stroke-width="1.5" stroke-dasharray="2,2"/>
    <path d="M ${MathGrapher.mapX(0.8, -2.5, 2.5, 200)} ${MathGrapher.mapY(3.36, -5, 5, 150)} A 16 ${(MathGrapher.mapY(-3.36, -5, 5, 150) - MathGrapher.mapY(3.36, -5, 5, 150)) / 2} 0 0 1 ${MathGrapher.mapX(0.8, -2.5, 2.5, 200)} ${MathGrapher.mapY(-3.36, -5, 5, 150)} Z" fill="var(--hj-primary)" opacity="0.5"/>
    <text x="152" y="80" font-size="10" fill="var(--hj-text)">r = 4 − x²</text>
    <text x="124" y="146" font-size="10" fill="var(--hj-text)">dx</text>
  </svg>`,
  horn: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(0, 6, -3.2, 1.4)}
    <path d="${MathGrapher.plotAreaX((x) => 1 / x, () => 0, 1, 5, 0, 6, -3.2, 1.4)}" fill="var(--hj-accent)" opacity="0.6"/>
    <path d="${MathGrapher.plotAreaX(() => -2, (x) => -2 - 1 / x, 1, 5, 0, 6, -3.2, 1.4)}" fill="var(--hj-accent)" opacity="0.25"/>
    <path d="${MathGrapher.plotX((x) => 1 / x, 0.75, 5.5, 0, 6, -3.2, 1.4)}" stroke="var(--hj-primary)" stroke-width="2" fill="none"/>
    <line x1="0" y1="${MathGrapher.mapY(-1, -3.2, 1.4, 150)}" x2="200" y2="${MathGrapher.mapY(-1, -3.2, 1.4, 150)}" stroke="var(--hj-primary-hover)" stroke-width="1.5" stroke-dasharray="5,4"/>
    <line x1="${MathGrapher.mapX(2, 0, 6, 200)}" y1="${MathGrapher.mapY(-1, -3.2, 1.4, 150)}" x2="${MathGrapher.mapX(2, 0, 6, 200)}" y2="${MathGrapher.mapY(0.5, -3.2, 1.4, 150)}" stroke="var(--hj-primary)" stroke-width="2"/>
    <line x1="${MathGrapher.mapX(2.2, 0, 6, 200)}" y1="${MathGrapher.mapY(-1, -3.2, 1.4, 150)}" x2="${MathGrapher.mapX(2.2, 0, 6, 200)}" y2="${MathGrapher.mapY(0, -3.2, 1.4, 150)}" stroke="var(--hj-primary-hover)" stroke-width="2"/>
    <text x="40" y="32" font-size="10" fill="var(--hj-text)">R = 1/x + 1</text>
    <text x="80" y="66" font-size="10" fill="var(--hj-text)">r = 1</text>
    <text x="150" y="74" font-size="10" fill="var(--hj-text)">y = −1</text>
  </svg>`,
  moons: () => `<svg class="hj-explanation-svg" viewBox="0 0 200 150">
    ${MathGrapher.drawAxes(-2.5, 4.5, -2.625, 2.625)}
    <circle cx="${MathGrapher.mapX(0, -2.5, 4.5, 200)}" cy="75" r="${(2 * 200) / 7}" fill="var(--hj-secondary)" opacity="0.1" stroke="var(--hj-secondary)" stroke-width="1"/>
    <ellipse cx="${MathGrapher.mapX(0, -2.5, 4.5, 200)}" cy="75" rx="${(2 * 200) / 7}" ry="12" fill="none" stroke="var(--hj-secondary)" stroke-width="1" opacity="0.5" stroke-dasharray="4,4"/>
    <circle cx="${MathGrapher.mapX(2, -2.5, 4.5, 200)}" cy="75" r="${(2 * 200) / 7}" fill="var(--hj-secondary)" opacity="0.1" stroke="var(--hj-secondary)" stroke-width="1"/>
    <ellipse cx="${MathGrapher.mapX(2, -2.5, 4.5, 200)}" cy="75" rx="${(2 * 200) / 7}" ry="12" fill="none" stroke="var(--hj-secondary)" stroke-width="1" opacity="0.5" stroke-dasharray="4,4"/>
    <path d="${MathGrapher.plotAreaX((x) => Math.sqrt(4 - x * x), (x) => -Math.sqrt(4 - x * x), 1, 2, -2.5, 4.5, -2.625, 2.625)}" fill="var(--hj-accent)" opacity="0.6" stroke="var(--hj-primary)" stroke-width="2"/>
    <ellipse cx="${MathGrapher.mapX(1.3, -2.5, 4.5, 200)}" cy="75" rx="4" ry="${(150 / 5.25) * Math.sqrt(4 - 1.3 * 1.3)}" fill="var(--hj-primary)" opacity="0.8"/>
    <line x1="${MathGrapher.mapX(1.3, -2.5, 4.5, 200)}" y1="75" x2="${MathGrapher.mapX(1.3, -2.5, 4.5, 200)}" y2="${MathGrapher.mapY(Math.sqrt(4 - 1.3 * 1.3), -2.625, 2.625, 150)}" stroke="#ffffff" stroke-width="1.5"/>
    <text x="115" y="30" font-size="10" fill="var(--hj-text)">r = √(4-x²)</text>
    <text x="115" y="90" font-size="10" fill="var(--hj-text)">dx</text>
  </svg>`,
};

export function getFigureSvg(figureKey) {
  if (!figureKey) return '';
  const fn = FIGURES[String(figureKey).toLowerCase()];
  return fn ? fn() : '';
}
