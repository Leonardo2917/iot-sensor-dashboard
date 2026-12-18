export interface Reading {
  device_id: string;
  ts: number; // epoch milliseconds
  temperature_c: number;
  humidity_pct: number;
  battery_pct: number;
}

export type DeviceStatus = "online" | "offline";

export interface DeviceSummary {
  device_id: string;
  status: DeviceStatus;
  latest: Reading | null;
  alerts: string[];
  stats: { min: number; max: number; avg: number } | null;
  history: Reading[];
}

export interface TelemetryResponse {
  source: "local" | "aws";
  generatedAt: number;
  minutes: number;
  thresholds: { alertTempC: number; lowBatteryPct: number; offlineAfterS: number };
  devices: DeviceSummary[];
}

export function isReading(value: unknown): value is Reading {
  const r = value as Record<string, unknown>;
  return (
    !!r &&
    typeof r.device_id === "string" &&
    typeof r.ts === "number" &&
    typeof r.temperature_c === "number" &&
    typeof r.humidity_pct === "number" &&
    typeof r.battery_pct === "number"
  );
}
