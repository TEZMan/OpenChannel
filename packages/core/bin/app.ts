#!/usr/bin/env node
import 'source-map-support/register';
import { App, Stack } from 'aws-cdk-lib';
import { OpenChannelConstruct } from '../src/construct/openchannel-construct.js';

const app = new App();
const stack = new Stack(app, 'OpenChannelStack');
new OpenChannelConstruct(stack, 'OpenChannel', {
  enableCognito: app.node.tryGetContext('enableCognito') !== 'false',
  existingUserPoolId: app.node.tryGetContext('existingUserPoolId') ?? 'us-east-2_Ruo9igf8s',
  mainTableName: app.node.tryGetContext('mainTableName'),
  moderationTableName: app.node.tryGetContext('moderationTableName'),
});
