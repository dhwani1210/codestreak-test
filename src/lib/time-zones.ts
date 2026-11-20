/** Regions shown as their own <optgroup>, in this order; every other zone goes under "Other". */
export const TIME_ZONE_REGIONS = ["Africa", "America", "Asia", "Australia", "Europe", "Pacific"] as const;

export type TimeZoneGroup = { label: string; zones: string[] };

/**
 * Groups IANA zones for a <select>: a "Suggested" group first (the given zones, e.g. the detected
 * zone and UTC, deduplicated, in order), then one group per region, then "Other". Each zone appears
 * once; empty groups are dropped.
 */
export function groupTimeZones(all: readonly string[], suggested: readonly (string | null | undefined)[]): TimeZoneGroup[] {
  const top = [...new Set(suggested.filter((z): z is string => !!z))];
  const seen = new Set(top);
  const byRegion = new Map<string, string[]>();
  for (const zone of all) {
    if (seen.has(zone)) continue;
    seen.add(zone);
    const head = zone.split("/")[0];
    const region = (TIME_ZONE_REGIONS as readonly string[]).includes(head) && zone.includes("/") ? head : "Other";
    const list = byRegion.get(region) ?? [];
    list.push(zone);
    byRegion.set(region, list);
  }
  const groups: TimeZoneGroup[] = [{ label: "Suggested", zones: top }];
  for (const region of [...TIME_ZONE_REGIONS, "Other"]) {
    groups.push({ label: region, zones: (byRegion.get(region) ?? []).sort() });
  }
  return groups.filter((g) => g.zones.length > 0);
}

/** "America/Argentina/Buenos_Aires" → "America/Argentina/Buenos Aires" for display. */
export function timeZoneLabel(zone: string): string {
  return zone.replace(/_/g, " ");
}
