import { defineBackend } from '@aws-amplify/backend'
import { Duration } from 'aws-cdk-lib'
import { CorsHttpMethod, HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2'
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations'
import { api } from './functions/api/resource'

const backend = defineBackend({ api })
const apiStack = backend.createStack('api-stack')

const httpApi = new HttpApi(apiStack, 'HttpApi', {
  apiName: 'imrf-api',
  corsPreflight: {
    allowOrigins: ['*'],
    allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.OPTIONS],
    allowHeaders: ['authorization', 'content-type', 'x-telegram-bot-api-secret-token'],
    maxAge: Duration.days(10),
  },
})

httpApi.addRoutes({
  path: '/api/{proxy+}',
  methods: [HttpMethod.ANY],
  integration: new HttpLambdaIntegration('ApiLambdaIntegration', backend.api.resources.lambda),
})

backend.addOutput({
  custom: {
    API: {
      endpoint: httpApi.url,
    },
  },
})
