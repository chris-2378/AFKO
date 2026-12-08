"use client";

import { useEffect, useState } from "react";

type BatteryManager = EventTarget & { level: number; charging: boolean };

/**
 * FR-OFF-08: true while the battery is below 20% and not charging. Pages use it
 * to check less often, pause live updates and stop the shaking sensor.
 * Browsers without the Battery API (iPhone, Firefox) are treated as "not low".
 */
export function useLowPower() {
  const [low, setLow] = useState(false);
  useEffect(() => {
    const nav = navigator as Navigator & { getBattery?: () => Promise<BatteryManager> };
    if (!nav.getBattery) return;
    let battery: BatteryManager | null = null;
    const update = () => battery && setLow(battery.level < 0.2 && !battery.charging);
    nav
      .getBattery()
      .then((b) => {
        battery = b;
        update();
        b.addEventListener("levelchange", update);
        b.addEventListener("chargingchange", update);
      })
      .catch(() => {});
    return () => {
      battery?.removeEventListener("levelchange", update);
      battery?.removeEventListener("chargingchange", update);
    };
  }, []);
  return low;
}
