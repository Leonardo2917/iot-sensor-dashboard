#!/usr/bin/env bash
# Registers a new device in AWS IoT Core and saves its certificates.
# Usage: ./infra/create-device.sh sensor-01 [stack-name]
set -euo pipefail

DEVICE_ID="${1:?usage: create-device.sh <device-id> [stack-name]}"
STACK="${2:-iot-sensor-demo}"
OUT="device/certs/${DEVICE_ID}"

POLICY=$(aws cloudformation describe-stacks --stack-name "$STACK" \
  --query "Stacks[0].Outputs[?OutputKey=='DevicePolicyName'].OutputValue" --output text)

mkdir -p "$OUT"
chmod 700 "$OUT"

echo "Creating thing ${DEVICE_ID}"
aws iot create-thing --thing-name "$DEVICE_ID" >/dev/null

echo "Creating certificate"
CERT_ARN=$(aws iot create-keys-and-certificate --set-as-active \
  --certificate-pem-outfile "$OUT/device.pem.crt" \
  --private-key-outfile "$OUT/private.pem.key" \
  --query certificateArn --output text)
chmod 600 "$OUT/private.pem.key"

aws iot attach-policy --policy-name "$POLICY" --target "$CERT_ARN"
aws iot attach-thing-principal --thing-name "$DEVICE_ID" --principal "$CERT_ARN"

curl -sS -o "$OUT/AmazonRootCA1.pem" https://www.amazontrust.com/repository/AmazonRootCA1.pem

ENDPOINT=$(aws iot describe-endpoint --endpoint-type iot:Data-ATS --query endpointAddress --output text)

echo
echo "Done. Certificates are in ${OUT} (keep them out of git)."
echo "Run the device with:"
echo "  cd device && MODE=aws DEVICE_ID=${DEVICE_ID} AWS_IOT_ENDPOINT=${ENDPOINT} python simulator.py"
