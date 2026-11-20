"use client";

import { useEffect, useState } from "react";
import { groupTimeZones, timeZoneLabel, type TimeZoneGroup } from "@/lib/time-zones";

/**
 * Time zone picker shared by onboarding and Settings: the browser's zone and UTC on top under
 * "Suggested", then every zone grouped by region. `value` stays selectable even if the browser's
 * zone list lacks it.
 */
export function TimeZoneSelect({
  value,
  onChange,
  disabled = false,
}: {
  value: string;
  onChange: (zone: string) => void;
  disabled?: boolean;
}) {
  const [groups, setGroups] = useState<TimeZoneGroup[]>([{ label: "Suggested", zones: [value] }]);

  // Populated after mount so server and client markup match.
  useEffect(() => {
    const detected = Intl.DateTimeFormat().resolvedOptions().timeZone;
    const all: string[] =
      typeof Intl.supportedValuesOf === "function" ? Intl.supportedValuesOf("timeZone") : [];
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setGroups(groupTimeZones([...all, value], [detected, "UTC"]));
    // Only the first value matters: later changes are picks from this same list.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <select
      className="auth-input"
      name="timeZone"
      value={value}
      disabled={disabled}
      onChange={(e) => onChange(e.target.value)}
    >
      {groups.map((g) => (
        <optgroup key={g.label} label={g.label}>
          {g.zones.map((z) => (
            <option key={z} value={z}>
              {timeZoneLabel(z)}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}
