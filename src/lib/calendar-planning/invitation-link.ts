export const PLANNER_BEARER_PATTERN = /^[A-Za-z0-9_-]{43}$/;

export function plannerInvitationUrl(appUrl: string, planId: string, grantId: string, token: string): string {
  const url = new URL(`/calendar-plan/${planId}`, appUrl);
  url.searchParams.set("grant", grantId);
  // The browser keeps the fragment out of the initial HTTP request.
  url.hash = new URLSearchParams({ key: token }).toString();
  return url.href;
}
