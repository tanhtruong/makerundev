const timestamp = document.documentElement.dataset.demo;

export const isDemo = timestamp !== undefined;

export function activityNow() {
  return new Date(timestamp ?? Date.now());
}
