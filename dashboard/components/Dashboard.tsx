"use client";

import { useEffect, useState } from "react";
import type { TelemetryResponse } from "@/lib/types";
import DeviceCard from "./DeviceCard";
import TelemetryChart, { type Metric } from "./TelemetryChart";

const RANGES = [
  { label: "15 min", minutes: 15 },
  { label: "1 h", minutes: 60 },
  { label: "6 h", minutes: 360 },
  { label: "24 h", minutes: 1440 },
];

const METRICS: { key: Metric; label: string }[] = [
  { key: "temperature_c", label: "Temperature" },
  { key: "humidity_pct", label: "Humidity" },
  { key: "battery_pct", label: "Battery" },
];

const REFRESH_MS = 3000;

export default function Dashboard() {
  const [minutes, setMinutes] = useState(15);
  const [metric, setMetric] = useState<Metric>("temperature_c");
  const [data, setData] = useState<TelemetryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        const res = await fetch(`/api/telemetry?minutes=${minutes}`, { cache: "no-store" });
        const body = await res.json();
        if (!res.ok) throw new Error(body.error ?? res.statusText);
        if (!cancelled) {
          setData(body);
          setError(null);
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : "Request failed");
      }
    };
    load();
    const id = setInterval(load, REFRESH_MS);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [minutes]);

  const devices = data?.devices ?? [];
  const online = devices.filter((d) => d.status === "online").length;
  const alerts = devices.reduce((n, d) => n + d.alerts.length, 0);

  return (
    <main className="page">
      <header className="header">
        <div>
          <h1>IoT Sensor Dashboard</h1>
          <p className="muted">
            Source: <strong>{data?.source === "aws" ? "AWS IoT + DynamoDB" : "Local MQTT"}</strong>
            {data && ` · updated ${new Date(data.generatedAt).toLocaleTimeString()}`}
          </p>
        </div>
        <div className="kpis">
          <div className="kpi">
            <span className="kpi-value">{devices.length}</span>
            <span className="muted">devices</span>
          </div>
          <div className="kpi">
            <span className="kpi-value ok">{online}</span>
            <span className="muted">online</span>
          </div>
          <div className="kpi">
            <span className={`kpi-value ${alerts ? "bad" : ""}`}>{alerts}</span>
            <span className="muted">alerts</span>
          </div>
        </div>
      </header>

      {error && <div className="banner">Could not load data: {error}</div>}
      {!error && data && devices.length === 0 && (
        <div className="banner info">Waiting for the first readings from the sensors…</div>
      )}

      <section className="grid">
        {devices.map((d) => (
          <DeviceCard key={d.device_id} device={d} />
        ))}
      </section>

      <section className="panel">
        <div className="toolbar">
          <div className="tabs">
            {METRICS.map((m) => (
              <button
                key={m.key}
                className={m.key === metric ? "active" : ""}
                onClick={() => setMetric(m.key)}
              >
                {m.label}
              </button>
            ))}
          </div>
          <div className="tabs">
            {RANGES.map((r) => (
              <button
                key={r.minutes}
                className={r.minutes === minutes ? "active" : ""}
                onClick={() => setMinutes(r.minutes)}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
        <TelemetryChart
          devices={devices}
          metric={metric}
          minutes={minutes}
          alertTempC={data?.thresholds.alertTempC}
          lowBatteryPct={data?.thresholds.lowBatteryPct}
        />
      </section>
    </main>
  );
}
