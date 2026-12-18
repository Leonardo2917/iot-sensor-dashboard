import { config } from "./config";
import { getAwsReadings } from "./source-aws";
import { getLocalReadings } from "./source-local";
import type { DeviceSummary, Reading, TelemetryResponse } from "./types";

const MAX_CHART_POINTS = 300;

/** Keeps the chart light: averages readings into at most `max` buckets. */
export function downsample(readings: Reading[], max = MAX_CHART_POINTS): Reading[] {
  if (readings.length <= max) return readings;
  const size = Math.ceil(readings.length / max);
  const out: Reading[] = [];
  for (let i = 0; i < readings.length; i += size) {
    const chunk = readings.slice(i, i + size);
    const avg = (k: "temperature_c" | "humidity_pct" | "battery_pct") =>
      Math.round((chunk.reduce((s, r) => s + r[k], 0) / chunk.length) * 100) / 100;
    out.push({
      device_id: chunk[0].device_id,
      ts: chunk[chunk.length - 1].ts,
      temperature_c: avg("temperature_c"),
      humidity_pct: avg("humidity_pct"),
      battery_pct: avg("battery_pct"),
    });
  }
  return out;
}

export function summarize(deviceId: string, readings: Reading[], now = Date.now()): DeviceSummary {
  const sorted = [...readings].sort((a, b) => a.ts - b.ts);
  const latest = sorted.at(-1) ?? null;
  const online = !!latest && now - latest.ts <= config.offlineAfterS * 1000;

  const alerts: string[] = [];
  if (!online) alerts.push("No data received recently");
  if (latest && latest.temperature_c >= config.alertTempC)
    alerts.push(`High temperature: ${latest.temperature_c.toFixed(1)} °C`);
  if (latest && latest.battery_pct <= config.lowBatteryPct)
    alerts.push(`Low battery: ${latest.battery_pct.toFixed(0)} %`);

  const temps = sorted.map((r) => r.temperature_c);
  const stats = temps.length
    ? {
        min: Math.min(...temps),
        max: Math.max(...temps),
        avg: Math.round((temps.reduce((s, t) => s + t, 0) / temps.length) * 100) / 100,
      }
    : null;

  return {
    device_id: deviceId,
    status: online ? "online" : "offline",
    latest,
    alerts,
    stats,
    history: downsample(sorted),
  };
}

export async function getTelemetry(minutes: number): Promise<TelemetryResponse> {
  const now = Date.now();
  const since = now - minutes * 60_000;
  const byDevice =
    config.dataSource === "aws" ? await getAwsReadings(since) : await getLocalReadings(since);

  const devices = [...byDevice.entries()]
    .map(([id, readings]) => summarize(id, readings, now))
    .sort((a, b) => a.device_id.localeCompare(b.device_id));

  return {
    source: config.dataSource,
    generatedAt: now,
    minutes,
    thresholds: {
      alertTempC: config.alertTempC,
      lowBatteryPct: config.lowBatteryPct,
      offlineAfterS: config.offlineAfterS,
    },
    devices,
  };
}
