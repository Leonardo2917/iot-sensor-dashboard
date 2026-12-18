# IoT Sensor Dashboard

Raspberry Pi sensor nodes → MQTT / AWS IoT Core → DynamoDB → real-time Next.js dashboard.

[Versión en español](README.es.md)

![Dashboard](docs/dashboard-desktop.png)

## What it does

- **Sensor nodes** (Python, runs on a Raspberry Pi or any computer) publish temperature, humidity and battery readings every few seconds.
- **Offline buffer:** if the network drops, readings are kept in memory and sent in order when the connection comes back.
- **Two modes, same code:**
  - `local`: a Mosquitto broker, no cloud account needed. Good for demos and development.
  - `aws`: AWS IoT Core with X.509 certificates (mutual TLS); an IoT rule stores every reading in DynamoDB.
- **Dashboard** (Next.js): live device cards, online/offline status, alerts (high temperature, low battery, no data), min/avg/max and a chart for 15 min to 24 h. Works on desktop and mobile, light and dark mode.

## Architecture

```mermaid
flowchart LR
  subgraph Edge
    S1[Sensor node<br/>Raspberry Pi]
    S2[Sensor node<br/>Raspberry Pi]
  end
  subgraph Local mode
    M[Mosquitto broker]
  end
  subgraph AWS mode
    IOT[AWS IoT Core<br/>mTLS + per-device policy]
    RULE[IoT Rule]
    DDB[(DynamoDB<br/>TTL 7 days)]
  end
  D[Next.js dashboard<br/>API + UI]

  S1 & S2 -- MQTT --> M --> D
  S1 & S2 -- MQTT over TLS --> IOT --> RULE --> DDB --> D
```

## Quick start (local, one command)

Requires Docker.

```bash
docker compose up --build
```

Open http://localhost:3000. Three simulated sensors start sending data; `sensor-02` produces heat spikes so you can see the alerts.

### Without Docker

```bash
# 1. MQTT broker (any broker works; Mosquitto shown)
mosquitto -p 1883

# 2. a sensor
cd device
pip install -r requirements.txt
DEVICE_ID=sensor-01 python simulator.py

# 3. the dashboard
cd dashboard
npm install
npm run dev
```

## Deploy to AWS

Requires the AWS CLI with credentials.

```bash
# 1. storage, IoT rule and policies
aws cloudformation deploy \
  --template-file infra/template.yaml \
  --stack-name iot-sensor-demo \
  --capabilities CAPABILITY_IAM

# 2. register a device (creates the Thing and its certificate)
./infra/create-device.sh sensor-01

# 3. run the device in AWS mode (the script prints the exact command)
cd device
MODE=aws DEVICE_ID=sensor-01 AWS_IOT_ENDPOINT=<your-endpoint> python simulator.py

# 4. run the dashboard against DynamoDB
cd dashboard
DATA_SOURCE=aws TABLE_NAME=<TableName output> DEVICE_IDS=sensor-01 npm run dev
```

Attach the `DashboardReadPolicy` from the stack outputs to the IAM user or role the dashboard runs with. It only allows `dynamodb:Query` on the telemetry table.

## Project structure

```
device/      Python sensor node, Dockerfile, systemd service for Raspberry Pi
infra/       CloudFormation template + script to register devices
dashboard/   Next.js app: /api/telemetry + UI
mosquitto/   Broker config for the local demo
docs/        Screenshots
```

## Design decisions

- **Security by default:** each device can only connect with its own Thing name and publish to its own topic, so a leaked certificate cannot impersonate other devices. Certificates and `.env` files are git-ignored.
- **Cost control:** DynamoDB on-demand billing, a key of `device_id` + `ts` so every chart is a single `Query` (never a `Scan`), and TTL deletes old readings automatically.
- **Light charts:** the API averages readings into at most 300 points per device, whatever the time range.
- **Same code on a laptop and a Pi:** the images are multi-arch (amd64/arm64) and all settings are environment variables.

## Configuration

| Variable | Where | Default | Description |
|---|---|---|---|
| `DEVICE_ID` | device | `sensor-01` | Device name (Thing name in AWS) |
| `MODE` | device | `local` | `local` or `aws` |
| `INTERVAL_S` | device | `5` | Seconds between readings |
| `MQTT_HOST` / `MQTT_PORT` | device | `localhost` / `1883` | Broker for local mode |
| `AWS_IOT_ENDPOINT` | device | | Your IoT Core ATS endpoint |
| `CERT_DIR` | device | `./certs/<id>` | Folder with the device certificates |
| `SPIKE_CHANCE` | device | `0.01` | Chance of a simulated heat spike |
| `DATA_SOURCE` | dashboard | `local` | `local` or `aws` |
| `MQTT_URL` | dashboard | `mqtt://localhost:1883` | Broker for local mode |
| `TABLE_NAME`, `DEVICE_IDS`, `AWS_REGION` | dashboard | | AWS mode |
| `ALERT_TEMP_C` / `LOW_BATTERY_PCT` / `OFFLINE_AFTER_S` | dashboard | `35` / `20` / `30` | Alert rules |

In local mode the dashboard keeps readings in memory, so history starts when the dashboard starts. AWS mode keeps the full history in DynamoDB.

## Tech stack

Python · paho-mqtt · MQTT · AWS IoT Core · AWS IoT Rules · DynamoDB · CloudFormation · IAM · Next.js · React · TypeScript · Recharts · Docker · systemd

## License

MIT
