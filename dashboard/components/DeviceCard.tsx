import type { DeviceSummary } from "@/lib/types";

function ago(ts: number) {
  const s = Math.max(0, Math.round((Date.now() - ts) / 1000));
  if (s < 60) return `${s}s ago`;
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return `${Math.round(s / 3600)} h ago`;
}

export default function DeviceCard({ device }: { device: DeviceSummary }) {
  const r = device.latest;
  return (
    <article className={`card ${device.alerts.length ? "has-alert" : ""}`}>
      <div className="card-head">
        <h2>{device.device_id}</h2>
        <span className={`pill ${device.status}`}>{device.status}</span>
      </div>

      {r ? (
        <>
          <div className="readings">
            <div>
              <span className="big">{r.temperature_c.toFixed(1)}</span>
              <span className="unit">°C</span>
            </div>
            <div>
              <span className="big">{r.humidity_pct.toFixed(0)}</span>
              <span className="unit">% RH</span>
            </div>
            <div>
              <span className="big">{r.battery_pct.toFixed(0)}</span>
              <span className="unit">% batt</span>
            </div>
          </div>
          {device.stats && (
            <p className="muted small">
              Temp in range: min {device.stats.min.toFixed(1)} · avg {device.stats.avg.toFixed(1)} · max{" "}
              {device.stats.max.toFixed(1)} °C
            </p>
          )}
          <p className="muted small">Last reading {ago(r.ts)}</p>
        </>
      ) : (
        <p className="muted">No readings in this time range</p>
      )}

      {device.alerts.length > 0 && (
        <ul className="alerts">
          {device.alerts.map((a) => (
            <li key={a}>{a}</li>
          ))}
        </ul>
      )}
    </article>
  );
}
