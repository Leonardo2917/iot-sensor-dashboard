import mqtt, { type MqttClient } from "mqtt";
import { config } from "./config";
import { isReading, type Reading } from "./types";

// Local mode: the server subscribes to the MQTT broker and keeps the most
// recent readings in memory. Good for demos and development, no cloud needed.

const KEEP_MS = 24 * 60 * 60 * 1000;
const MAX_PER_DEVICE = 20_000;

interface Store {
  client: MqttClient;
  readings: Map<string, Reading[]>;
}

// Survive hot reloads in development by keeping the store on globalThis.
const g = globalThis as unknown as { __localTelemetry?: Store };

function getStore(): Store {
  if (g.__localTelemetry) return g.__localTelemetry;

  const readings = new Map<string, Reading[]>();
  const client = mqtt.connect(config.mqttUrl, {
    clientId: `dashboard-${Math.random().toString(16).slice(2, 10)}`,
    reconnectPeriod: 2000,
  });

  client.on("connect", () => {
    client.subscribe(`${config.topicPrefix}/+/telemetry`, { qos: 1 });
    console.log(`[local] subscribed to ${config.topicPrefix}/+/telemetry on ${config.mqttUrl}`);
  });
  client.on("error", (err) => console.error("[local] mqtt error:", err.message));

  client.on("message", (_topic, payload) => {
    let data: unknown;
    try {
      data = JSON.parse(payload.toString());
    } catch {
      return; // ignore malformed messages
    }
    if (!isReading(data)) return;

    const list = readings.get(data.device_id) ?? [];
    list.push(data);
    const cutoff = Date.now() - KEEP_MS;
    while (list.length && (list[0].ts < cutoff || list.length > MAX_PER_DEVICE)) list.shift();
    readings.set(data.device_id, list);
  });

  g.__localTelemetry = { client, readings };
  return g.__localTelemetry;
}

export async function getLocalReadings(sinceMs: number): Promise<Map<string, Reading[]>> {
  const store = getStore();
  const out = new Map<string, Reading[]>();
  for (const [id, list] of store.readings) {
    out.set(
      id,
      list.filter((r) => r.ts >= sinceMs)
    );
  }
  return out;
}
