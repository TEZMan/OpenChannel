import { DynamoDBClient } from '@aws-sdk/client-dynamodb';
import { DynamoDBDocumentClient } from '@aws-sdk/lib-dynamodb';

const client = new DynamoDBClient({});
export const ddb = DynamoDBDocumentClient.from(client, {
  marshallOptions: { removeUndefinedValues: true },
});

export const env = {
  mainTable: process.env.OPENCHANNEL_MAIN_TABLE ?? 'OpenChannel_Main',
  moderationTable: process.env.OPENCHANNEL_MOD_TABLE ?? 'OpenChannel_Moderation',
  ipSalt: process.env.OPENCHANNEL_IP_SALT ?? 'openchannel-default-salt',
};
