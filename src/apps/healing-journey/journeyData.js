export const JOURNEY_TITLE = 'A Healing Journey Through Area & Volume';

export const LOOKS = {
  'pre-dawn': {
    dark: true,
    particle: 'motes',
    tint: '255,226,180',
    bg: 'radial-gradient(120% 60% at 50% 100%, rgba(232,190,140,.32), transparent 62%), linear-gradient(#152131, #2e4456 55%, #6b7d76)',
  },
  'first-light': {
    dark: false,
    particle: 'motes',
    tint: '255,238,200',
    bg: 'radial-gradient(90% 55% at 50% 88%, rgba(248,206,138,.65), transparent 65%), linear-gradient(#d7dfd6, #efe1c4 48%, #9ab18b)',
  },
  forest: {
    dark: false,
    particle: 'leaves',
    tint: '104,122,74',
    bg: 'radial-gradient(75% 50% at 70% 10%, rgba(255,246,212,.65), transparent 70%), linear-gradient(#e7e6cf, #b4be91 52%, #6b7c54)',
  },
  streams: {
    dark: false,
    particle: 'ripples',
    tint: '255,255,255',
    bg: 'radial-gradient(80% 40% at 40% 80%, rgba(248,246,236,.42), transparent 70%), linear-gradient(#dce8e2, #a5c4bc 54%, #6a8d7d)',
  },
  pond: {
    dark: false,
    particle: 'sparkles',
    tint: '255,255,255',
    bg: 'radial-gradient(60% 42% at 50% 85%, rgba(252,250,242,.55), transparent 70%), linear-gradient(#e6eeec, #bad2d6 54%, #7a9ea6)',
  },
  spring: {
    dark: false,
    particle: 'motes',
    tint: '255,250,228',
    bg: 'radial-gradient(70% 50% at 30% 15%, rgba(255,252,235,.5), transparent 70%), linear-gradient(#eee6d5, #d4c7a7 55%, #899570)',
  },
  clay: {
    dark: false,
    particle: 'motes',
    tint: '255,230,200',
    bg: 'radial-gradient(80% 60% at 20% 10%, rgba(255,238,210,.58), transparent 70%), linear-gradient(#f0dfc8, #d4a988 55%, #9b6c50)',
  },
  terraces: {
    dark: false,
    particle: 'motes',
    tint: '255,242,198',
    bg: 'radial-gradient(90% 50% at 80% 20%, rgba(255,244,212,.45), transparent 70%), linear-gradient(#efe0be, #d2b987 55%, #889065)',
  },
  cedar: {
    dark: false,
    particle: 'leaves',
    tint: '210,146,78',
    bg: 'radial-gradient(90% 50% at 50% 100%, rgba(242,188,118,.5), transparent 70%), linear-gradient(#ead0a0, #ae8258 55%, #4f5e41)',
  },
  dusk: {
    dark: true,
    particle: 'fireflies',
    tint: '255,224,140',
    bg: 'radial-gradient(100% 50% at 50% 100%, rgba(232,184,156,.42), transparent 70%), linear-gradient(#2b344d, #6d637d 52%, #c4a29e)',
  },
  night: {
    dark: true,
    particle: 'stars',
    tint: '235,240,255',
    bg: 'radial-gradient(75% 45% at 50% 18%, rgba(224,229,236,.16), transparent 65%), linear-gradient(#132030, #23374c 55%, #3f576c)',
  },
  sunrise: {
    dark: false,
    particle: 'motes',
    tint: '255,244,212',
    bg: 'radial-gradient(100% 60% at 50% 100%, rgba(255,220,160,.8), transparent 65%), linear-gradient(#a7c8dc, #f0e2cb 55%, #f7cd9d)',
  },
};

export const LOOK_ORDER = [
  'pre-dawn',
  'first-light',
  'forest',
  'streams',
  'pond',
  'spring',
  'clay',
  'terraces',
  'cedar',
  'dusk',
  'night',
  'sunrise',
];

export const SCENES = [
  {
    index: 0,
    name: 'The Trailhead',
    line: 'Take a deep breath. Mathematics is a gentle path of logic, deeply rooted in the natural world.',
    body: 'Ten waypoints lie ahead, from flat regions to solid forms. Each one asks the same quiet question: what happens if we slice it thin enough?\n\nThere is no clock on this trail. Seek a hint whenever you like, and after your first attempt the path to clarity opens. Press Breathe at the top whenever you want a pause.',
    look: 'pre-dawn',
  },
  {
    index: 1,
    name: 'The Valley at First Light',
    line: 'Before you can measure a space, you have to find its edges.',
    body: '',
    look: 'first-light',
  },
  {
    index: 2,
    name: 'The Vine and the Trunk',
    line: 'Some regions only make sense once you turn your head.',
    body: '',
    look: 'forest',
  },
  {
    index: 3,
    name: 'Where the Streams Meet',
    line: 'When two paths cross more than once, every crossing matters.',
    body: '',
    look: 'streams',
  },
  {
    index: 4,
    name: 'The Crystal Pond',
    line: 'A solid is a stack of thin moments, each with a shape you already know.',
    body: '',
    look: 'pond',
  },
  {
    index: 5,
    name: 'The Spring Vessel',
    line: 'Spin a curve around a line, and it becomes a vessel.',
    body: '',
    look: 'spring',
  },
  {
    index: 6,
    name: "The Potter's Wheel",
    line: 'The hollow in a bowl is what makes it useful.',
    body: '',
    look: 'clay',
  },
  {
    index: 7,
    name: 'The Terraced Stones',
    line: 'Build from the ground up, one thin level at a time.',
    body: '',
    look: 'terraces',
  },
  {
    index: 8,
    name: 'The Split Cedar',
    line: 'Even a fallen giant can be measured, one half-moon slice at a time.',
    body: '',
    look: 'cedar',
  },
  {
    index: 9,
    name: 'The Horn of the Ridge',
    line: 'Change where you stand, and every distance changes with you.',
    body: '',
    look: 'dusk',
  },
  {
    index: 10,
    name: 'The Twin Moons',
    line: 'Symmetry lets you do half the work and keep the whole answer.',
    body: '',
    look: 'night',
  },
  {
    index: 11,
    name: 'The Summit',
    line: 'You set out in a valley before dawn, followed streams and stones and cedars through the long day, and crossed the night beneath two moons. Now the sun is rising again.',
    body: 'Every answer on this trail came from one idea: cut a shape into thin slices you understand, then let the integral add them up. Here is what to carry into the quiz.',
    look: 'sunrise',
  },
];

export const QUESTIONS = [
  {
    waypoint: 1,
    challenge: false,
    artwork: 'waypoint-01.webp',
    artworkAlt:
      'Watercolor illustration of a parabolic green valley cradling morning mist beneath a level golden horizon beam',
    text: 'The sun has not yet cleared the horizon, and the valley floor still holds the cool of the night. The floor curves along $y = x^{2}$; the first line of light rests level along $y = 4$. Find the area of the valley the dawn is about to fill: the region bounded by $y = x^{2}$ and $y = 4$.',
    hint: 'Find where the light touches the valley floor by solving $x^{2} = 4$. The light lies on top and the earth beneath, so walk from left to right and integrate (top − bottom).',
    answerExpr: '32/3',
    tolerance: 0.001,
    takeaway:
      'Area between curves in x: integrate (top − bottom) dx, with limits at the intersections.',
    explanation:
      'The light meets the valley at $x = -2$ and $x = 2$. Light above, earth below: $\\int_{-2}^{2} (4 - x^{2}) dx = [ 4x - \\frac{x^{3}}{3} ]_{-2}^{2} = \\frac{32}{3}$. The valley holds $\\frac{32}{3}$ square units of morning.',
    figure: 'valley',
  },
  {
    waypoint: 2,
    challenge: false,
    artwork: 'waypoint-02.webp',
    artworkAlt:
      'Watercolor illustration of a straight vertical tree trunk on the right with a leafy vine arching smoothly left and returning to the bark',
    text: 'An ancient trunk stands straight along the y-axis, $x = 0$. A vine leans out from its bark along $x = y^{2} - 2y$ and curls back to touch the trunk again. Let go of moving left to right; turn your gaze and travel upward instead. Find the area of the space the vine holds against the trunk.',
    hint: 'Find where the vine touches the bark by solving $y^{2} - 2y = 0$. The vine leans to the left, so the trunk is the right-hand boundary: integrate (right − left), $0 - (y^{2} - 2y)$, with respect to $y$.',
    answerExpr: '4/3',
    tolerance: 0.001,
    takeaway:
      'When the boundaries are functions of y, slice horizontally: integrate (right − left) dy.',
    explanation:
      'The vine meets the trunk at $y = 0$ and $y = 2$. Rising along the trunk: $\\int_{0}^{2} (0 - (y^{2} - 2y)) dy = \\int_{0}^{2} (-y^{2} + 2y) dy = [ -\\frac{y^{3}}{3} + y^{2} ]_{0}^{2} = \\frac{4}{3}$.',
    figure: 'vine',
  },
  {
    waypoint: 3,
    challenge: false,
    artwork: 'waypoint-03.webp',
    artworkAlt:
      'Watercolor bird’s-eye view of two winding woodland streams crossing to form two mossy island sanctuaries',
    text: 'Two streams wind across the forest floor, one flowing along $f(y) = -y^{3}+2y+4$ and the other along $g(y) = y^{2}-2y$. They meet three times, at $(8,-2)$, $(3,-1)$, and $(0,2)$, and between their banks they cradle two quiet sanctuaries. Find the total area of both sanctuaries. (Let your calculator carry the final step.)',
    hint: 'Between each pair of meeting points, ask which stream runs farther to the right; the answer changes at $y = -1$. Write one integral for each sanctuary, or let your calculator integrate $|f(y) - g(y)|$ from $y = -2$ to $y = 2$.',
    answerExpr: '71/6',
    tolerance: 0.001,
    takeaway:
      'Find every intersection first. Between each pair, check which curve is on the right (or on top), because it can switch.',
    explanation:
      'From $y = -2$ to $y = -1$, stream $g$ runs to the right: $\\int_{-2}^{-1} (g(y) - f(y)) dy = \\frac{7}{12}$. From $y = -1$ to $y = 2$, stream $f$ takes the right bank: $\\int_{-1}^{2} (f(y) - g(y)) dy = \\frac{45}{4}$. Together the sanctuaries hold $\\frac{7}{12} + \\frac{45}{4} = \\frac{71}{6} \\approx 11.833$.',
    figure: 'streams',
  },
  {
    waypoint: 4,
    challenge: false,
    artwork: 'waypoint-04.webp',
    artworkAlt:
      'Watercolor illustration of a circular woodland pond with upright crystalline equilateral triangle cross-sections rising tallest at the center',
    text: 'A perfectly round pond lies still, its shoreline traced by $x^{2}+y^{2}=16$. From the water rise thin walls of crystal, each standing straight up. Every cross section perpendicular to the x-axis is an equilateral triangle whose base stretches across the pond from shore to shore. Find the volume of the crystal formation.',
    hint: "Each crystal's base reaches from the lower shore to the upper shore, so its length is $s = 2\\sqrt{16-x^{2}}$. An equilateral triangle holds $\\frac{\\sqrt{3}}{4}s^{2}$.",
    answerExpr: '256*sqrt(3)/3',
    tolerance: 0.001,
    takeaway:
      'Known cross-sections: V = ∫ A(x) dx. For an equilateral triangle, A = (√3/4)s².',
    explanation:
      'Each crystalline slice has area $A(x) = \\frac{\\sqrt{3}}{4}(2\\sqrt{16-x^{2}})^{2} = \\sqrt{3}(16-x^{2})$. Gathering every slice from shore to shore, $x = -4$ to $4$: $\\int_{-4}^{4} \\sqrt{3}(16-x^{2}) dx = \\frac{256\\sqrt{3}}{3}$.',
    figure: 'pond',
  },
  {
    waypoint: 5,
    challenge: false,
    artwork: 'waypoint-05.webp',
    artworkAlt:
      'Watercolor illustration of a smooth horizontal stoneware vessel resting on a mossy stone ledge beside a woodland spring',
    text: 'A spring rises gently out of the earth along $y = \\sqrt{x}$. Take the region beneath it, bounded by $y = \\sqrt{x}$, the x-axis, and $x = 4$, and let it turn slowly about the x-axis, the way flowing water smooths a stone into a vessel. Find the volume of the solid vessel that forms.',
    hint: 'Every slice of the vessel is a disc. Its radius is the height of the spring above the axis, $\\sqrt{x}$, and a disc holds $\\pi r^{2}$.',
    answerExpr: '8*pi',
    tolerance: 0.001,
    takeaway:
      'Disc method: V = π∫ R² dx, where R is the distance from the axis to the curve.',
    explanation:
      'Stacking the discs from $x = 0$ to $x = 4$: $\\pi \\int_{0}^{4} (\\sqrt{x})^{2} dx = \\pi \\int_{0}^{4} x dx = \\pi [ \\frac{x^{2}}{2} ]_{0}^{4} = 8\\pi$.',
    figure: 'vessel',
  },
  {
    waypoint: 6,
    challenge: false,
    artwork: 'waypoint-06.webp',
    artworkAlt:
      'Watercolor illustration of a terracotta clay bowl on a wooden potter’s wheel with a curved outer wall and conical hollow inside',
    text: "On the potter's wheel, clay is held between two edges: the straight line $y = 2x$ and the rising curve $y = x^{2}$. Spin the region between them about the y-axis, the very center of the wheel. Where the line runs nearer the center, it leaves a hollow. Find the volume of clay that remains.",
    hint: "Each slice is a washer with its hole at the wheel's center. Rewrite both edges as $x$ in terms of $y$: the curve gives the outer radius $R = \\sqrt{y}$, and the line gives the inner radius $r = \\frac{y}{2}$. The edges meet at $y = 0$ and $y = 4$.",
    answerExpr: '8*pi/3',
    tolerance: 0.001,
    takeaway:
      'Washer method: V = π∫ (R² − r²) dy. Both radii are measured from the axis of revolution.',
    explanation:
      'Stacking washers from $y = 0$ to $y = 4$: $\\pi \\int_{0}^{4} \\left( (\\sqrt{y})^{2} - (\\frac{y}{2})^{2} \\right) dy = \\pi \\int_{0}^{4} (y - \\frac{y^{2}}{4}) dy = \\pi \\left[ \\frac{y^{2}}{2} - \\frac{y^{3}}{12} \\right]_{0}^{4} = \\pi(8 - \\frac{16}{3}) = \\frac{8\\pi}{3}$.',
    figure: 'wheel',
  },
  {
    waypoint: 7,
    challenge: false,
    artwork: 'waypoint-07.webp',
    artworkAlt:
      'Watercolor illustration of level square sandstone slabs stacked vertically, flaring parabolically outward from a narrow base slab to a broad flat square top platform',
    text: 'On the hillside, stone terraces rise in a widening form whose upright profile is the region bounded by $y = x^{2}$ and $y = 1$. Each terrace is a thin square slab laid level, so every cross section perpendicular to the y-axis is a square whose side stretches across that profile. Find the volume of the terraced stones.',
    hint: "The slabs are stacked upward, so climb in $y$. At height $y$, the profile reaches from $x = -\\sqrt{y}$ to $x = \\sqrt{y}$, so each square's side is $s = 2\\sqrt{y}$.",
    answerExpr: '2',
    tolerance: 0.001,
    takeaway:
      'Slices perpendicular to the y-axis mean dy, so write the side length as a function of y.',
    explanation:
      'Each slab has area $s^{2} = (2\\sqrt{y})^{2} = 4y$. Building from the ground at $y = 0$ to the top at $y = 1$: $\\int_{0}^{1} 4y dy = [ 2y^{2} ]_{0}^{1} = 2$. A whole number, balanced and complete.',
    figure: 'terraces',
  },
  {
    waypoint: 8,
    challenge: false,
    artwork: 'waypoint-08.webp',
    artworkAlt:
      'Watercolor illustration of a fallen cedar log split flat along the mossy forest floor, widest at center and tapering to both ends',
    text: 'An ancient cedar has fallen across the clearing and split along its length. Its flat face rests on the forest floor, covering the region bounded by $y = 4 - x^{2}$ and $y = x^{2} - 4$. Every cross section perpendicular to the x-axis is a semicircle whose diameter spans the region. Find the volume of the half-log.',
    hint: 'Measure straight across the forest floor: the diameter is $(4 - x^{2}) - (x^{2} - 4) = 8 - 2x^{2}$, so the radius is $4 - x^{2}$. A semicircle holds $\\frac{\\pi}{2}r^{2}$.',
    answerExpr: '256*pi/15',
    tolerance: 0.001,
    takeaway:
      'Semicircle cross-sections: A = (π/2)r², where r is half the distance across the base.',
    explanation:
      'Each half-moon slice has area $A(x) = \\frac{\\pi}{2}(4 - x^{2})^{2}$. The log reaches from $x = -2$ to $x = 2$: $\\int_{-2}^{2} \\frac{\\pi}{2}(4 - x^{2})^{2} dx = \\frac{\\pi}{2}\\int_{-2}^{2} (16 - 8x^{2} + x^{4}) dx = \\frac{\\pi}{2} \\cdot \\frac{512}{15} = \\frac{256\\pi}{15} \\approx 53.617$.',
    figure: 'cedar',
  },
  {
    waypoint: 9,
    challenge: true,
    artwork: 'waypoint-09.webp',
    artworkAlt:
      'Watercolor illustration of a tapered wooden horn resting on a dusk mountain ridge with fireflies above mossy rocks',
    text: 'On the high ridge rests a horn whose curve follows $y = \\frac{1}{x}$, narrowing as it reaches away. Take the region beneath that curve and above the x-axis, from $x = 1$ to $x = 5$, and turn it about the line $y = -1$, a trail running just below the ridge. Find the volume of the horn that forms. (Let your calculator carry the final step.)',
    hint: 'The trail is your axis now, so measure every radius from $y = -1$. The outer radius climbs all the way to the curve: $R = \\frac{1}{x} + 1$. The inner radius reaches only the x-axis: $r = 1$. Each slice is a washer.',
    answerExpr: 'pi*(4/5 + 2*log(5))',
    tolerance: 0.001,
    takeaway:
      'Revolving about a line other than an axis: measure R and r from that line, so each grows by the distance of the shift.',
    explanation:
      'Stacking washers from $x = 1$ to $x = 5$: $\\pi \\int_{1}^{5} \\left[ (\\frac{1}{x} + 1)^{2} - 1^{2} \\right] dx = \\pi \\int_{1}^{5} (\\frac{1}{x^{2}} + \\frac{2}{x}) dx = \\pi [ -\\frac{1}{x} + 2\\ln x ]_{1}^{5} = \\pi(\\frac{4}{5} + 2\\ln 5) \\approx 12.626$.',
    figure: 'horn',
  },
  {
    waypoint: 10,
    challenge: true,
    artwork: 'waypoint-10.webp',
    artworkAlt:
      'Watercolor illustration of two pale-silver full moons overlapping in a starry night sky above dark pine ridges',
    text: 'Two moons, each a sphere of radius 2, drift together until the center of each rests on the surface of the other. Where their light overlaps, a silver lens forms. Find the volume of that lens, the solid region the two moons share.',
    hint: "Place one moon's center at $(0,0,0)$ and the other's at $(2,0,0)$. Their shared lens is two identical spherical caps meeting at $x = 1$. Find the volume of one cap, from $x = 1$ to $x = 2$, then let symmetry double it.",
    answerExpr: '10*pi/3',
    tolerance: 0.001,
    takeaway: 'Use symmetry: find one piece, then multiply.',
    explanation:
      'In the xy-plane, the moon centered at the origin traces the circle $x^{2} + y^{2} = 4$, so $y = \\sqrt{4-x^{2}}$. Revolving this about the x-axis from $x = 1$ to $x = 2$ gives one cap: $\\pi \\int_{1}^{2} (4-x^{2}) dx = \\pi [ 4x - \\frac{x^{3}}{3} ]_{1}^{2} = \\frac{5\\pi}{3}$. Both halves of the lens together: $2 \\times \\frac{5\\pi}{3} = \\frac{10\\pi}{3}$.',
    figure: 'moons',
  },
];

export const GOOD_MESSAGES = [
  'The trail opens before you. The slices add up exactly.',
  'Balanced and true. Notice how you found your way.',
  'Exactly right. Let that setup settle in, like light on still water.',
  'You found it. That path was yours.',
];

export const SOFT_MESSAGES = [
  'Not yet. Walk the setup again, one step at a time: the limits, the slice, then the arithmetic.',
  'Not quite. Look closely at a single slice and ask what its length truly is.',
  'Not yet. Breathe, then look again. A hint waits whenever you want it.',
];
