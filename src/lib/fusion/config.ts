/**
 * Fusion settings (FR-SA-05, NFR-SCA-02). Defaults match SRS 4.2 / 5.3 and the
 * `settings` table seed; the table value wins when present.
 */
export type FusionConfig = {
  waveSpeedKmS: number; // FR-FUS-02, default 6 km/s
  gridSpacingM: number; // FR-FUS-02, default 500 m
  zoneRadiusKm: number; // FR-FUS-01, default 15 km
  depthKm: number; // assumed source depth for distances (shallow tremors)
  lateWindowH: { station: number; report: number; seismoscope: number }; // FR-FUS-10
  confidenceBands: { high: number; medium: number }; // SRS 5.3
  pickWindowS: number; // P picks closer than this belong to one trigger
  areaCapPer10Min: number; // FR-FIL-03: max reports counted per quarter per 10 min
  seismoscopeAgreeMm: number; // minimum peak displacement that counts as "agrees"
  mapArea: { min_lat: number; max_lat: number; min_lon: number; max_lon: number };
};

export const DEFAULT_CONFIG: FusionConfig = {
  waveSpeedKmS: 6,
  gridSpacingM: 500,
  zoneRadiusKm: 15,
  depthKm: 5,
  lateWindowH: { station: 1, report: 24, seismoscope: 72 },
  confidenceBands: { high: 0.75, medium: 0.45 },
  pickWindowS: 20,
  areaCapPer10Min: 10,
  seismoscopeAgreeMm: 0.8,
  mapArea: { min_lat: 3.9, max_lat: 4.4, min_lon: 8.9, max_lon: 9.5 },
};

/** Merge the `settings` rows (fusion, map_area) over the defaults. */
export function configFromSettings(rows: { key: string; value: Record<string, unknown> }[]): FusionConfig {
  const fusion = rows.find((r) => r.key === "fusion")?.value ?? {};
  const area = rows.find((r) => r.key === "map_area")?.value as FusionConfig["mapArea"] | undefined;
  const num = (v: unknown, d: number) => (typeof v === "number" && Number.isFinite(v) ? v : d);
  const late = (fusion.late_window_h ?? {}) as Record<string, unknown>;
  const bands = (fusion.confidence_bands ?? {}) as Record<string, unknown>;
  return {
    ...DEFAULT_CONFIG,
    waveSpeedKmS: num(fusion.wave_speed_km_s, DEFAULT_CONFIG.waveSpeedKmS),
    gridSpacingM: num(fusion.grid_spacing_m, DEFAULT_CONFIG.gridSpacingM),
    zoneRadiusKm: num(fusion.zone_radius_km, DEFAULT_CONFIG.zoneRadiusKm),
    depthKm: num(fusion.depth_km, DEFAULT_CONFIG.depthKm),
    areaCapPer10Min: num(fusion.area_cap_per_10_min, DEFAULT_CONFIG.areaCapPer10Min),
    seismoscopeAgreeMm: num(fusion.seismoscope_agree_mm, DEFAULT_CONFIG.seismoscopeAgreeMm),
    lateWindowH: {
      station: num(late.station, DEFAULT_CONFIG.lateWindowH.station),
      report: num(late.report, DEFAULT_CONFIG.lateWindowH.report),
      seismoscope: num(late.seismoscope, DEFAULT_CONFIG.lateWindowH.seismoscope),
    },
    confidenceBands: { high: num(bands.high, 0.75), medium: num(bands.medium, 0.45) },
    mapArea: area ?? DEFAULT_CONFIG.mapArea,
  };
}
