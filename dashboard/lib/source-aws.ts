import { DynamoDBClient } from "@aws-sdk/client-dynamodb";
import { DynamoDBDocumentClient, QueryCommand } from "@aws-sdk/lib-dynamodb";
import { config } from "./config";
import { isReading, type Reading } from "./types";

// AWS mode: readings are saved to DynamoDB by an IoT rule (see infra/).
// The table key is device_id (partition) + ts (sort), so each device's
// time range is a single efficient Query, never a Scan.

const doc = DynamoDBDocumentClient.from(new DynamoDBClient({ region: config.awsRegion }));

async function queryDevice(deviceId: string, sinceMs: number): Promise<Reading[]> {
  const items: Reading[] = [];
  let startKey: Record<string, unknown> | undefined;
  do {
    const res = await doc.send(
      new QueryCommand({
        TableName: config.tableName,
        KeyConditionExpression: "device_id = :d AND ts >= :from",
        ExpressionAttributeValues: { ":d": deviceId, ":from": sinceMs },
        ExclusiveStartKey: startKey,
      })
    );
    for (const item of res.Items ?? []) if (isReading(item)) items.push(item);
    startKey = res.LastEvaluatedKey;
  } while (startKey);
  return items;
}

export async function getAwsReadings(sinceMs: number): Promise<Map<string, Reading[]>> {
  if (!config.tableName) throw new Error("TABLE_NAME is not set");
  if (config.deviceIds.length === 0) throw new Error("DEVICE_IDS is not set");

  const results = await Promise.all(
    config.deviceIds.map(async (id) => [id, await queryDevice(id, sinceMs)] as const)
  );
  return new Map(results);
}
