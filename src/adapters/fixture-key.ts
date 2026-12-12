// File name of a recorded response in a local `--fixtures` build. Date parameters are left out of the key, so a
// recording keeps answering on later days.
const DATE_PARAMS = new Set(['from', 'to', 'startDate', 'endDate']);

export function fixtureKey(url: URL): string {
  const params = [...url.searchParams.entries()]
    .filter(([key]) => !DATE_PARAMS.has(key))
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([key, value]) => `${key}_${value}`);
  return [url.pathname.replace(/^\/api\//, ''), ...params].join('__').replace(/[^a-zA-Z0-9_.-]+/g, '_');
}
