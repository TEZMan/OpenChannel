import { QueryCommand } from '@aws-sdk/lib-dynamodb';
import { ddb, env } from './dynamo.js';

export async function checkActiveBan(orgId: string, subjectType: 'USER' | 'IP', subjectId?: string): Promise<boolean> {
  if (!subjectId) return false;
  const now = new Date().toISOString();
  const res = await ddb.send(
    new QueryCommand({
      TableName: env.moderationTable,
      IndexName: 'GSI2',
      KeyConditionExpression: 'GSI2PK = :pk',
      ExpressionAttributeValues: {
        ':pk': `ORG#${orgId}#BAN_SUBJECT#${subjectType}#${subjectId}`,
      },
      Limit: 25,
    }),
  );

  return (res.Items ?? []).some((i) => i.active === true && (!i.expiresAt || i.expiresAt > now));
}
