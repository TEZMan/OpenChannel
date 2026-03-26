#!/usr/bin/env node
"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
require("source-map-support/register");
const aws_cdk_lib_1 = require("aws-cdk-lib");
const openchannel_construct_js_1 = require("../src/construct/openchannel-construct.js");
const app = new aws_cdk_lib_1.App();
const stack = new aws_cdk_lib_1.Stack(app, 'OpenChannelStack');
new openchannel_construct_js_1.OpenChannelConstruct(stack, 'OpenChannel', {
    enableCognito: app.node.tryGetContext('enableCognito') !== 'false',
    mainTableName: app.node.tryGetContext('mainTableName'),
    moderationTableName: app.node.tryGetContext('moderationTableName'),
});
//# sourceMappingURL=app.js.map