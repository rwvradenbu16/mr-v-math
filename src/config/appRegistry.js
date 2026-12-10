/**
 * Central catalog of all classroom apps.
 * To add or migrate an app:
 * 1. Create its folder under src/apps/<app-id>/
 * 2. Lazy-import it with React.lazy(() => import('../apps/<app-id>/...'))
 * 3. Add an entry to APPS below with its id, title, courseId, unitId, status, description, and component
 */
export const APPS = [];

export const APPS_BY_ID = Object.fromEntries(APPS.map((app) => [app.id, app]));
