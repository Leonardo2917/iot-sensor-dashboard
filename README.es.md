# IoT Sensor Dashboard

Nodos de sensores en Raspberry Pi → MQTT / AWS IoT Core → DynamoDB → dashboard en tiempo real con Next.js.

[English version](README.md)

![Dashboard](docs/dashboard-desktop.png)

## Qué hace

- **Nodos de sensores** (Python, corren en una Raspberry Pi o cualquier computador) que publican temperatura, humedad y batería cada pocos segundos.
- **Buffer sin conexión:** si se cae la red, las lecturas se guardan en memoria y se envían en orden cuando vuelve la conexión.
- **Dos modos con el mismo código:**
  - `local`: broker Mosquitto, sin cuenta en la nube. Ideal para demos y desarrollo.
  - `aws`: AWS IoT Core con certificados X.509 (TLS mutuo); una regla IoT guarda cada lectura en DynamoDB.
- **Dashboard** (Next.js): tarjetas por dispositivo en vivo, estado en línea/fuera de línea, alertas (temperatura alta, batería baja, sin datos), mínimo/promedio/máximo y gráfica de 15 min a 24 h. Funciona en computador y celular, en modo claro y oscuro.

## Arquitectura

```mermaid
flowchart LR
  subgraph Borde
    S1[Nodo sensor<br/>Raspberry Pi]
    S2[Nodo sensor<br/>Raspberry Pi]
  end
  subgraph Modo local
    M[Broker Mosquitto]
  end
  subgraph Modo AWS
    IOT[AWS IoT Core<br/>mTLS + política por dispositivo]
    RULE[Regla IoT]
    DDB[(DynamoDB<br/>TTL 7 días)]
  end
  D[Dashboard Next.js<br/>API + UI]

  S1 & S2 -- MQTT --> M --> D
  S1 & S2 -- MQTT sobre TLS --> IOT --> RULE --> DDB --> D
```

## Inicio rápido (local, un solo comando)

Requiere Docker.

```bash
docker compose up --build
```

Abre http://localhost:3000. Arrancan tres sensores simulados; `sensor-02` genera picos de calor para que se vean las alertas.

### Sin Docker

```bash
# 1. broker MQTT (sirve cualquiera; aquí Mosquitto)
mosquitto -p 1883

# 2. un sensor
cd device
pip install -r requirements.txt
DEVICE_ID=sensor-01 python simulator.py

# 3. el dashboard
cd dashboard
npm install
npm run dev
```

## Despliegue en AWS

Requiere AWS CLI con credenciales.

```bash
# 1. almacenamiento, regla IoT y políticas
aws cloudformation deploy \
  --template-file infra/template.yaml \
  --stack-name iot-sensor-demo \
  --capabilities CAPABILITY_IAM

# 2. registrar un dispositivo (crea el Thing y su certificado)
./infra/create-device.sh sensor-01

# 3. correr el dispositivo en modo AWS (el script imprime el comando exacto)
cd device
MODE=aws DEVICE_ID=sensor-01 AWS_IOT_ENDPOINT=<tu-endpoint> python simulator.py

# 4. correr el dashboard leyendo de DynamoDB
cd dashboard
DATA_SOURCE=aws TABLE_NAME=<salida TableName> DEVICE_IDS=sensor-01 npm run dev
```

Asigna la política `DashboardReadPolicy` (sale en los outputs del stack) al usuario o rol IAM con el que corre el dashboard. Solo permite `dynamodb:Query` sobre la tabla de telemetría.

## Estructura

```
device/      Nodo sensor en Python, Dockerfile, servicio systemd para Raspberry Pi
infra/       Plantilla CloudFormation + script para registrar dispositivos
dashboard/   App Next.js: /api/telemetry + interfaz
mosquitto/   Configuración del broker para la demo local
docs/        Capturas de pantalla
```

## Decisiones de diseño

- **Seguridad por defecto:** cada dispositivo solo puede conectarse con su propio nombre de Thing y publicar en su propio tópico, así un certificado filtrado no puede suplantar a otros. Certificados y archivos `.env` están en `.gitignore`.
- **Control de costos:** DynamoDB bajo demanda, llave `device_id` + `ts` para que cada gráfica sea un solo `Query` (nunca un `Scan`), y TTL que borra las lecturas viejas automáticamente.
- **Gráficas livianas:** la API promedia las lecturas a máximo 300 puntos por dispositivo, sin importar el rango de tiempo.
- **El mismo código en un portátil y en una Pi:** las imágenes son multiarquitectura (amd64/arm64) y toda la configuración va por variables de entorno.

En modo local el dashboard guarda las lecturas en memoria, así que el histórico empieza cuando arranca el dashboard. En modo AWS el histórico completo queda en DynamoDB.

La tabla de variables de configuración está en el [README en inglés](README.md#configuration).

## Tecnologías

Python · paho-mqtt · MQTT · AWS IoT Core · AWS IoT Rules · DynamoDB · CloudFormation · IAM · Next.js · React · TypeScript · Recharts · Docker · systemd

## Licencia

MIT
