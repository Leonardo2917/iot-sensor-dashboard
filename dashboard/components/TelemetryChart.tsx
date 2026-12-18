"use client";

import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { DeviceSummary } from "@/lib/types";

export type Metric = "temperature_c" | "humidity_pct" | "battery_pct";

const UNITS: Record<Metric, string> = {
  temperature_c: "°C",
  humidity_pct: "%",
  battery_pct: "%",
};

const COLORS = ["#2a78d6", "#1aa37a", "#e08a00", "#a64fd6", "#d6483f", "#00a3b8"];

interface Props {
  devices: DeviceSummary[];
  metric: Metric;
  minutes: number;
  alertTempC?: number;
  lowBatteryPct?: number;
}

export default function TelemetryChart({ devices, metric, minutes, alertTempC, lowBatteryPct }: Props) {
  const threshold =
    metric === "temperature_c" ? alertTempC : metric === "battery_pct" ? lowBatteryPct : undefined;

  // Short ranges need seconds on the axis, long ones only hours and minutes.
  const time = (ts: number) =>
    new Date(ts).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      ...(minutes <= 60 ? { second: "2-digit" } : {}),
    });

  return (
    <div className="chart">
      <ResponsiveContainer width="100%" height={320}>
        <LineChart margin={{ top: 10, right: 20, bottom: 0, left: 0 }}>
          <CartesianGrid stroke="var(--grid)" vertical={false} />
          <XAxis
            dataKey="ts"
            type="number"
            scale="time"
            domain={["dataMin", "dataMax"]}
            tickFormatter={time}
            stroke="var(--muted)"
            fontSize={12}
            allowDuplicatedCategory={false}
          />
          <YAxis
            stroke="var(--muted)"
            fontSize={12}
            unit={UNITS[metric]}
            width={64}
            domain={[
              (min: number) => Math.floor(Math.min(min, threshold ?? min) - 2),
              (max: number) => Math.ceil(Math.max(max, threshold ?? max) + 2),
            ]}
            tickFormatter={(v: number) => v.toFixed(0)}
          />
          <Tooltip
            labelFormatter={(v) => new Date(Number(v)).toLocaleString()}
            formatter={(v) => `${Number(v).toFixed(1)} ${UNITS[metric]}`}
          />
          <Legend />
          {threshold !== undefined && (
            <ReferenceLine y={threshold} stroke="#d6483f" strokeDasharray="4 4" />
          )}
          {devices.map((d, i) => (
            <Line
              key={d.device_id}
              data={d.history}
              dataKey={metric}
              name={d.device_id}
              stroke={COLORS[i % COLORS.length]}
              strokeWidth={2}
              dot={false}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
