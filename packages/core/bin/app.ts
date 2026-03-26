#!/usr/bin/env node
import 'source-map-support/register';
import { App, Stack } from 'aws-cdk-lib';
import { OpenChannelConstruct } from '../src/construct/openchannel-construct.js';

const app = new App();
const stack = new Stack(app, 'OpenChannelStack');
new OpenChannelConstruct(stack, 'OpenChannel', {
  enableCognito: app.node.tryGetContext('enableCognito') !== 'false',
  mainTableName: app.node.tryGetContext('mainTableName'),
  moderationTableName: app.node.tryGetContext('moderationTableName'),
});
