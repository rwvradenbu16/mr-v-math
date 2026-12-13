import { lazy } from 'react';

const HealingJourneyApp = lazy(() =>
  import('../apps/healing-journey/HealingJourneyApp.jsx')
);

const WinterReasoningApp = lazy(() =>
  import('../apps/winter-reasoning/WinterReasoningApp.jsx')
);

/**
 * Central catalog of all classroom apps.
 * Apps may belong to one course (courseId + unitId) or multiple courses via
 * `placements: [{ courseId, unitId }, ...]`.
 */
export const APPS = [
  {
    id: 'healing-journey',
    title: 'A Healing Journey Through Area & Volume',
    placements: [
      { courseId: 'calc-ab', unitId: 'ab-u8' },
      { courseId: 'calc-bc', unitId: 'bc-u8' },
    ],
    fullBleed: true,
    immersive: true,
    status: 'ready',
    description:
      'A ten-waypoint guided walk through area between curves, cross-sections, disks, and washers.',
    component: HealingJourneyApp,
  },
  {
    id: 'winter-reasoning',
    title: 'Winter Reasoning',
    placements: [{ courseId: 'aice-ts', unitId: 'ts-u4' }],
    fullBleed: true,
    immersive: true,
    status: 'ready',
    description:
      'A live classroom write-and-vote critical reasoning game covering credibility, data, flaws, and weak reasoning.',
    component: WinterReasoningApp,
  },
];

export const APPS_BY_ID = Object.fromEntries(APPS.map((app) => [app.id, app]));

export function getAppPlacements(app) {
  if (!app) return [];
  if (Array.isArray(app.placements) && app.placements.length > 0) {
    return app.placements;
  }
  if (app.courseId) {
    return [{ courseId: app.courseId, unitId: app.unitId || '' }];
  }
  return [];
}

export function appInCourse(app, courseId) {
  return getAppPlacements(app).some((p) => p.courseId === courseId);
}

export function getAppsForCourse(courseId) {
  return APPS.filter((app) => appInCourse(app, courseId));
}

export function getAppsForUnit(courseId, unitId) {
  return APPS.filter((app) =>
    getAppPlacements(app).some(
      (p) => p.courseId === courseId && p.unitId === unitId
    )
  );
}
