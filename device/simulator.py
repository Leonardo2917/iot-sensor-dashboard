"""
Simulated IoT sensor node.

Publishes temperature, humidity and battery readings over MQTT, either to a
local broker (for demos) or to AWS IoT Core using mutual TLS (X.509 certs).

If the connection drops, readings are kept in an in-memory buffer and sent
in order when the connection comes back.
"""

import json
import logging
import math
import os
import random
import signal
import ssl
import time
from collections import deque

import paho.mqtt.client as mqtt

logging.basicConfig(
    level=os.getenv("LOG_LEVEL", "INFO"),
    format="%(asctime)s %(levelname)s %(message)s",
)
log = logging.getLogger("sensor")

# ---------------------------------------------------------------- settings
DEVICE_ID = os.getenv("DEVICE_ID", "sensor-01")
MODE = os.getenv("MODE", "local").lower()  # "local" or "aws"
INTERVAL_S = float(os.getenv("INTERVAL_S", "5"))
TOPIC = os.getenv("TOPIC_PREFIX", "demo/sensors") + f"/{DEVICE_ID}/telemetry"
BUFFER_MAX = int(os.getenv("BUFFER_MAX", "5000"))
SPIKE_CHANCE = float(os.getenv("SPIKE_CHANCE", "0.01"))  # chance of a heat spike per reading

# local mode
MQTT_HOST = os.getenv("MQTT_HOST", "localhost")
MQTT_PORT = int(os.getenv("MQTT_PORT", "1883"))

# aws mode
AWS_IOT_ENDPOINT = os.getenv("AWS_IOT_ENDPOINT", "")
CERT_DIR = os.getenv("CERT_DIR", f"./certs/{DEVICE_ID}")
CA_FILE = os.getenv("CA_FILE", os.path.join(CERT_DIR, "AmazonRootCA1.pem"))
CERT_FILE = os.getenv("CERT_FILE", os.path.join(CERT_DIR, "device.pem.crt"))
KEY_FILE = os.getenv("KEY_FILE", os.path.join(CERT_DIR, "private.pem.key"))


# ---------------------------------------------------------------- sensor model
class FakeSensor:
    """Produces believable readings: a daily temperature cycle, noise,
    humidity that moves against temperature, a slowly draining battery and
    an occasional heat spike so the dashboard alerts can be seen."""

    def __init__(self, seed: str):
        self.rng = random.Random(seed)
        self.base_temp = self.rng.uniform(21, 26)
        self.battery = self.rng.uniform(85, 100)
        self.spike_left = 0

    def read(self) -> dict:
        now = time.time()
        # one full "day" every 10 minutes so changes are visible in a demo
        cycle = math.sin(2 * math.pi * (now % 600) / 600)
        temp = self.base_temp + 4 * cycle + self.rng.gauss(0, 0.3)

        if self.spike_left == 0 and self.rng.random() < SPIKE_CHANCE:
            self.spike_left = self.rng.randint(3, 8)
        if self.spike_left > 0:
            temp += 14
            self.spike_left -= 1

        humidity = 55 - 8 * cycle + self.rng.gauss(0, 1.0)
        self.battery = max(5.0, self.battery - self.rng.uniform(0, 0.02))

        return {
            "device_id": DEVICE_ID,
            "ts": int(now * 1000),
            "temperature_c": round(temp, 2),
            "humidity_pct": round(min(100, max(0, humidity)), 1),
            "battery_pct": round(self.battery, 1),
        }


# ---------------------------------------------------------------- mqtt client
def build_client() -> mqtt.Client:
    client = mqtt.Client(
        callback_api_version=mqtt.CallbackAPIVersion.VERSION2,
        client_id=DEVICE_ID,  # in AWS mode this must equal the Thing name
        protocol=mqtt.MQTTv311,
    )
    client.reconnect_delay_set(min_delay=1, max_delay=60)

    if MODE == "aws":
        if not AWS_IOT_ENDPOINT:
            raise SystemExit("AWS_IOT_ENDPOINT is required when MODE=aws")
        client.tls_set(
            ca_certs=CA_FILE,
            certfile=CERT_FILE,
            keyfile=KEY_FILE,
            tls_version=ssl.PROTOCOL_TLS_CLIENT,
        )
    return client


def main() -> None:
    sensor = FakeSensor(DEVICE_ID)
    pending: deque = deque(maxlen=BUFFER_MAX)
    client = build_client()

    def flush() -> None:
        while pending and client.is_connected():
            msg = pending[0]
            info = client.publish(TOPIC, json.dumps(msg), qos=1)
            if info.rc != mqtt.MQTT_ERR_SUCCESS:
                break
            pending.popleft()

    def on_connect(c, userdata, flags, reason_code, properties):
        if reason_code.is_failure:
            log.error("connect failed: %s", reason_code)
            return
        log.info("connected (%s mode), %d buffered readings", MODE, len(pending))
        flush()

    def on_disconnect(c, userdata, flags, reason_code, properties):
        log.warning("disconnected: %s (will retry)", reason_code)

    client.on_connect = on_connect
    client.on_disconnect = on_disconnect

    host, port = (AWS_IOT_ENDPOINT, 8883) if MODE == "aws" else (MQTT_HOST, MQTT_PORT)
    log.info("device %s -> %s:%s topic %s", DEVICE_ID, host, port, TOPIC)
    client.connect_async(host, port, keepalive=30)
    client.loop_start()

    running = True

    def stop(*_):
        nonlocal running
        running = False

    signal.signal(signal.SIGINT, stop)
    signal.signal(signal.SIGTERM, stop)

    while running:
        reading = sensor.read()
        pending.append(reading)
        flush()
        if pending:
            log.debug("offline, %d readings waiting", len(pending))
        else:
            log.debug("sent %s", reading)
        time.sleep(INTERVAL_S)

    log.info("stopping")
    client.loop_stop()
    client.disconnect()


if __name__ == "__main__":
    main()
