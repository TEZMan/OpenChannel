import path from 'node:path';
import { Duration } from 'aws-cdk-lib';
import * as appsync from 'aws-cdk-lib/aws-appsync';
import * as cognito from 'aws-cdk-lib/aws-cognito';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as iam from 'aws-cdk-lib/aws-iam';
import * as lambda from 'aws-cdk-lib/aws-lambda';
import * as lambdaNodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as s3 from 'aws-cdk-lib/aws-s3';
import { Construct } from 'constructs';

export interface OpenChannelProps {
  mainTableName?: string;
  moderationTableName?: string;
  enableCognito?: boolean;
  existingUserPoolId?: string;
  graphqlApiName?: string;
}

/** OpenChannel CDK construct: AppSync + DynamoDB + Lambda + optional Cognito + attachments bucket. */
export class OpenChannelConstruct extends Construct {
  public readonly api: appsync.GraphqlApi;
  constructor(scope: Construct, id: string, props: OpenChannelProps = {}) {
    super(scope, id);

    const mainTable = new dynamodb.Table(this, 'MainTable', {
      tableName: props.mainTableName ?? 'OpenChannel_Main',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecovery: true
    });
    mainTable.addGlobalSecondaryIndex({ indexName: 'GSI1', partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING }, sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING } });
    mainTable.addGlobalSecondaryIndex({ indexName: 'GSI2', partitionKey: { name: 'GSI2PK', type: dynamodb.AttributeType.STRING }, sortKey: { name: 'GSI2SK', type: dynamodb.AttributeType.STRING } });
    mainTable.addGlobalSecondaryIndex({ indexName: 'GSI3', partitionKey: { name: 'GSI3PK', type: dynamodb.AttributeType.STRING }, sortKey: { name: 'GSI3SK', type: dynamodb.AttributeType.STRING } });

    const moderationTable = new dynamodb.Table(this, 'ModerationTable', {
      tableName: props.moderationTableName ?? 'OpenChannel_Moderation',
      partitionKey: { name: 'PK', type: dynamodb.AttributeType.STRING },
      sortKey: { name: 'SK', type: dynamodb.AttributeType.STRING },
      billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
      pointInTimeRecovery: true,
    });
    moderationTable.addGlobalSecondaryIndex({ indexName: 'GSI1', partitionKey: { name: 'GSI1PK', type: dynamodb.AttributeType.STRING }, sortKey: { name: 'GSI1SK', type: dynamodb.AttributeType.STRING } });
    moderationTable.addGlobalSecondaryIndex({ indexName: 'GSI2', partitionKey: { name: 'GSI2PK', type: dynamodb.AttributeType.STRING }, sortKey: { name: 'GSI2SK', type: dynamodb.AttributeType.STRING } });

    const attachmentsBucket = new s3.Bucket(this, 'AttachmentsBucket', { enforceSSL: true, blockPublicAccess: s3.BlockPublicAccess.BLOCK_ALL });

    let userPool: cognito.IUserPool | undefined;
    if (props.enableCognito ?? true) {
      userPool = props.existingUserPoolId
        ? cognito.UserPool.fromUserPoolId(this, 'ExistingOpenChannelUserPool', props.existingUserPoolId)
        : new cognito.UserPool(this, 'OpenChannelUserPool', { selfSignUpEnabled: false, signInAliases: { email: true } });
    }

    this.api = new appsync.GraphqlApi(this, 'OpenChannelApi', {
      name: props.graphqlApiName ?? 'OpenChannelApi',
      schema: appsync.SchemaFile.fromAsset(path.resolve(__dirname, '../../../../docs/SCHEMA.graphql')),
      authorizationConfig: userPool
        ? { defaultAuthorization: { authorizationType: appsync.AuthorizationType.USER_POOL, userPoolConfig: { userPool } } }
        : { defaultAuthorization: { authorizationType: appsync.AuthorizationType.IAM } },
      xrayEnabled: true,
    });

    const resolverFn = new lambdaNodejs.NodejsFunction(this, 'ResolversFn', {
      runtime: lambda.Runtime.NODEJS_20_X,
      entry: path.resolve(__dirname, '../resolvers/index.ts'),
      handler: 'handler',
      timeout: Duration.seconds(20),
      bundling: { minify: true, target: 'node20', format: lambdaNodejs.OutputFormat.ESM },
      environment: {
        OPENCHANNEL_MAIN_TABLE: mainTable.tableName,
        OPENCHANNEL_MOD_TABLE: moderationTable.tableName,
      },
    });

    mainTable.grantReadWriteData(resolverFn);
    moderationTable.grantReadWriteData(resolverFn);
    attachmentsBucket.grantReadWrite(resolverFn);
    resolverFn.addToRolePolicy(new iam.PolicyStatement({ actions: ['appsync:GraphQL'], resources: ['*'] }));

    const ds = this.api.addLambdaDataSource('ResolverDataSource', resolverFn);
    const fields = [
      ['Query', 'me'], ['Query', 'getConversation'], ['Query', 'listMyConversations'], ['Query', 'listConversationMembers'], ['Query', 'listMessages'], ['Query', 'listReports'], ['Query', 'listBans'], ['Query', 'getNotificationPreference'],
      ['Mutation', 'createConversation'], ['Mutation', 'createDmConversation'], ['Mutation', 'createRequestGroupConversation'], ['Mutation', 'addConversationMembers'], ['Mutation', 'removeConversationMember'], ['Mutation', 'sendMessage'], ['Mutation', 'editMessage'], ['Mutation', 'removeMessage'], ['Mutation', 'createReport'], ['Mutation', 'resolveReport'], ['Mutation', 'createBan'], ['Mutation', 'revokeBan'], ['Mutation', 'updateNotificationPreference'],
    ];
    fields.forEach(([typeName, fieldName]) => ds.createResolver(`${typeName}${fieldName}`, { typeName, fieldName }));
  }
}
