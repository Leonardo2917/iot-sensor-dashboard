// All settings come from environment variables (see .env.example).
const num = (name: string, fallback: number) => {
  const v = Number(process.env[name]);
  return Number.isFinite(v) && process.env[name] !== "" ? v : fallback;
};

export const config = {
  dataSource: (process.env.DATA_SOURCE === "aws" ? "aws" : "local") as "local" | "aws",
  topicPrefix: process.env.TOPIC_PREFIX ?? "demo/sensors",

  // local mode
  mqttUrl: process.env.MQTT_URL ?? "mqtt://localhost:1883",

  // aws mode
  awsRegion: process.env.AWS_REGION ?? "us-east-1",
  tableName: process.env.TABLE_NAME ?? "",
  deviceIds: (process.env.DEVICE_IDS ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean),

  // business rules
  alertTempC: num("ALERT_TEMP_C", 35),
  lowBatteryPct: num("LOW_BATTERY_PCT", 20),
  offlineAfterS: num("OFFLINE_AFTER_S", 30),
};
