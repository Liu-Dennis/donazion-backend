import * as cdk from 'aws-cdk-lib'
import { Construct } from 'constructs'
import * as apigw from "aws-cdk-lib/aws-apigateway"
import * as lambda from "aws-cdk-lib/aws-lambda"
import * as lambdaNodejs from 'aws-cdk-lib/aws-lambda-nodejs';
import * as path from 'node:path'
import * as ec2 from 'aws-cdk-lib/aws-ec2'
import { Duration } from 'aws-cdk-lib'
import * as cognito from "aws-cdk-lib/aws-cognito"
import 'dotenv/config';

export class ApiStack extends cdk.Stack {
  constructor(scope: Construct, id: string, props?: cdk.StackProps) {
    super(scope, id, props)

    // Pulls existing VPC
    const vpc = ec2.Vpc.fromVpcAttributes(this, 'VPC', {
        vpcId: 'vpc-0e60f0a4fbd4f0183',                                    
        availabilityZones: ['us-east-1a', 'us-east-1b', 'us-east-1c'],       
        privateSubnetIds: ['subnet-04b2d39e459725e17', 'subnet-0d8a653b772b55650', 'subnet-04e1b54924e5f9d3d'], 
    })

    // Pulls existing SG
    const securityGroup = ec2.SecurityGroup.fromSecurityGroupId(this, 'SG', 'sg-04a27b0bfdcd4b9f6', {
        mutable: false
    })

    const sharedUserPool = cognito.UserPool.fromUserPoolId(this, "shared-user-pool", "us-east-1_IZhc9ldTl")

    const db_env = {
      "RDS_USER": process.env.SQL_USER!,
      "RDS_PASSWORD": process.env.SQL_PASSWORD!,
      "RDS_DATABASE": process.env.SQL_DB!,
      "RDS_HOST": process.env.SQL_ENDPOINT!
    }

    // generic default handler for any API function that doesn't get its own Lambda method
    // Basically: This lambda functions runs for any request that aren't properly hooked up 
    const default_fn = new lambdaNodejs.NodejsFunction(this, 'LambdaDefaultFunction', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'default.handler',
      code: lambda.Code.fromAsset(path.join(__dirname, 'default')),
      vpc: vpc,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3),
    })

    
    const stageName = cdk.Stage.of(this)?.stageName
    const apiPrefix = stageName === "Prod" ? "" : `${stageName}-`
    const api_endpoint = new apigw.LambdaRestApi(this, `donazionAPI`, {
      handler: default_fn,
      restApiName: `${apiPrefix}donazionAPI`, 
      proxy: false,
      defaultCorsPreflightOptions: {
        allowOrigins: apigw.Cors.ALL_ORIGINS,
        allowMethods: apigw.Cors.ALL_METHODS,
      },
    })

  const corsResponseHeaders = {
    'Access-Control-Allow-Origin': "'*'",
    'Access-Control-Allow-Headers': "'Content-Type,Authorization'",
    'Access-Control-Allow-Methods': "'OPTIONS,GET,POST,PUT,DELETE'",
  }

  api_endpoint.addGatewayResponse('Default4xx', {
    type: apigw.ResponseType.DEFAULT_4XX,
    responseHeaders: corsResponseHeaders,
  })

  api_endpoint.addGatewayResponse('Default5xx', {
    type: apigw.ResponseType.DEFAULT_5XX,
    responseHeaders: corsResponseHeaders,
  })

    // Create a resource (e.g., '/calc')
    const mainResource = api_endpoint.root.addResource('api')
    const exampleResource = mainResource.addResource('example')
    const orgAddCatResource = mainResource.addResource('orgAddCat')
    const orgRemoveCatResource = mainResource.addResource('orgRemoveCat')
    const orgListCatResource = mainResource.addResource('orgListCat')
    const orgListCatItemsResource = mainResource.addResource('orgListCatItems')
    const orgListDCResource = mainResource.addResource('orgListDC')
    const orgUploadCatItemResource = mainResource.addResource('orgUploadCatItem')
    const onboardResource = mainResource.addResource('onboard')
    const dc_showdashboard = mainResource.addResource('dcShowDash')
    const dc_delete = mainResource.addResource('dcDelete')
    const donate = mainResource.addResource('donate')
    const orgRemoveCatItemResource = mainResource.addResource('orgRemoveCatItem')
    const dc_listinventory = mainResource.addResource('dcListInventory')
    const donor_listdonationcenter = mainResource.addResource('donorListDonationCenter')
    const donor_searchwishlist = mainResource.addResource('donorSearchWishlist')
    const donor_getbyzip = mainResource.addResource('getByZip')
    const showWishlist = mainResource.addResource('showWishlist')
    const addWishlistItem = mainResource.addResource('addWishlistItem')
    const removeWishlistItem = mainResource.addResource('removeWishlistItem')
    const editCategoryitem = mainResource.addResource('editCategoryItem')
    const pullItemName = mainResource.addResource('pullItemName')
    const pullDCName = mainResource.addResource('pullDCName')
    const pullNonWishlistedItems = mainResource.addResource('pullNonWishlistedItems')

    // Add a POST method to the '/api/example' resource
    const example_lambda_fnc = new lambdaNodejs.NodejsFunction(this, 'ExampleFunction', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'example', 'example.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3),
    })

    const onboard_lambda_fnc = new lambdaNodejs.NodejsFunction(this, 'OnboardFnc', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'onboard', 'onboard.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3)
    })
    
    // Add a POST method to the '/api/uploadCategoryItem' resource
    const uploadCategoryItem_fnc = new lambdaNodejs.NodejsFunction(this, 'UploadCategoryItemFunction', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'orgDashboard', 'uploadCategoryItem', 'uploadCategoryItem.mjs'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3)
    })

    const orgAddCat_fcn = new lambdaNodejs.NodejsFunction(this, 'addCategory', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'orgDashboard', 'addCategory', 'addCategory.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3),
    })

    const orgRemoveCategory_fcn = new lambdaNodejs.NodejsFunction(this, 'orgRemoveCategory',{
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'orgDashboard', 'removeCategory', 'removeCategory.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3)
    })

    const orgListCat_fcn = new lambdaNodejs.NodejsFunction(this, 'orgListCat',{
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'orgDashboard', 'listCategories', 'listCategories.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3)
    })

    const orgListCatItems_fcn = new lambdaNodejs.NodejsFunction(this, 'orgListCatItems',{
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'orgDashboard', 'listCategoryItems', 'listCategoryItems.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3)
    })

    const orgRemoveCatItem_fcn = new lambdaNodejs.NodejsFunction(this, 'orgRemoveCatItem', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'orgDashboard', 'removeCategoryItem', 'removeCategoryItem.mjs'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3),
    })

    const orgListDC_fcn = new lambdaNodejs.NodejsFunction(this, 'orgListDC',{
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'orgDashboard', 'listDC', 'listDC.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3)
    })
        
    const showdc_dashboard_fcn = new lambdaNodejs.NodejsFunction(this, 'dc_showdashboard', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'dc_showdashboard', 'dc_showdashboard.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3)
    })

    const dc_delete_fcn = new lambdaNodejs.NodejsFunction(this, 'dc_delete', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'dc_delete', 'dc_delete.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3)
    })
    const donate_fnc = new lambdaNodejs.NodejsFunction(this, 'donate',{
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'donate', 'donate.mjs'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(15),
    })

    const dc_listinventory_fcn = new lambdaNodejs.NodejsFunction(this, 'dc_listinventory',{
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'dc_listinventory', 'dc_listinventory.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(15),
    })

    const donor_listdonationcenter_fcn = new lambdaNodejs.NodejsFunction(this, 'donor_listdonationcenter',{
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'donor_listdonationcenter', 'donor_listdonationcenter.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(15),
    })
    
    const donor_searchwishlist_fcn = new lambdaNodejs.NodejsFunction(this, 'donor_searchwishlist',{
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'donor_searchwishlist', 'donor_searchwishlist.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(15),
    })

    const donor_getbyzip_fcn = new lambdaNodejs.NodejsFunction(this, 'donor_getbyzip',{
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'donor_getbyzip', 'donor_getbyzip.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(15),
    })

    const editCategoryitem_fcn = new lambdaNodejs.NodejsFunction(this, 'editCategoryItem', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname,'orgDashboard', 'editCategoryItem', 'editCategoryItem.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3),
    })

    const showWishlist_fcn = new lambdaNodejs.NodejsFunction(this, 'showWishlist', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'showWishlist', 'showWishlistLambda.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3),
    })

    const addWishlistItem_fcn = new lambdaNodejs.NodejsFunction(this, 'addWishlistItem', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'addWishlistItem', 'addWishlistLambda.mjs'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3),
    })

    const removeWishlistItem_fcn = new lambdaNodejs.NodejsFunction(this, 'removeWishlistItem', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'removeWishlistItem', 'removeWishlistItemLambda.mjs'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3),
    })

    const pullItemName_fcn = new lambdaNodejs.NodejsFunction(this, 'pullItemName',{
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'pullItemName', 'pullItemNameLambda.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(15),
    })

    const pullDCName_fcn = new lambdaNodejs.NodejsFunction(this, 'pullDCName',{
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'pullDCName', 'pullDCNameLambda.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(15),
    })

    const pullNonWishlistedItems_fcn = new lambdaNodejs.NodejsFunction(this, 'pullNonWishlistedItems', {
      runtime: lambda.Runtime.NODEJS_22_X,
      handler: 'handler',
      entry: path.join(__dirname, 'pullNonWishlistedItems', 'pullNonWishlistedItemsLambda.mts'),
      vpc: vpc,
      environment: db_env,
      securityGroups: [securityGroup],
      timeout: Duration.seconds(3),
    })
    
    //Authentication user protocals
    const auth = new apigw.CognitoUserPoolsAuthorizer(this, 'DonazionUserAuthorizer', {
      cognitoUserPools: [sharedUserPool]
    })

    //Adding method to lambda
    exampleResource.addMethod('POST', new apigw.LambdaIntegration(example_lambda_fnc), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    orgAddCatResource.addMethod('POST', new apigw.LambdaIntegration(orgAddCat_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    orgRemoveCatResource.addMethod('POST', new apigw.LambdaIntegration(orgRemoveCategory_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    orgListCatResource.addMethod('GET', new apigw.LambdaIntegration(orgListCat_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    orgListCatItemsResource.addMethod('GET', new apigw.LambdaIntegration(orgListCatItems_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    orgListDCResource.addMethod('GET', new apigw.LambdaIntegration(orgListDC_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })
    orgRemoveCatItemResource.addMethod('POST', new apigw.LambdaIntegration(orgRemoveCatItem_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    orgUploadCatItemResource.addMethod('POST', new apigw.LambdaIntegration(uploadCategoryItem_fnc), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    onboardResource.addMethod('POST', new apigw.LambdaIntegration(onboard_lambda_fnc), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })
    
    dc_showdashboard.addMethod('POST', new apigw.LambdaIntegration(showdc_dashboard_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    dc_delete.addMethod('POST', new apigw.LambdaIntegration(dc_delete_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })
    
    donate.addMethod('POST', new apigw.LambdaIntegration(donate_fnc), {
    })

    dc_listinventory.addMethod('POST', new apigw.LambdaIntegration(dc_listinventory_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    donor_listdonationcenter.addMethod('POST', new apigw.LambdaIntegration(donor_listdonationcenter_fcn), {
    })

    donor_searchwishlist.addMethod('POST', new apigw.LambdaIntegration(donor_searchwishlist_fcn), {
    })
    donor_getbyzip.addMethod('POST', new apigw.LambdaIntegration(donor_getbyzip_fcn), {
    })

    showWishlist.addMethod('POST', new apigw.LambdaIntegration(showWishlist_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    addWishlistItem.addMethod('POST', new apigw.LambdaIntegration(addWishlistItem_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    removeWishlistItem.addMethod('POST', new apigw.LambdaIntegration(removeWishlistItem_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })
    editCategoryitem.addMethod('POST', new apigw.LambdaIntegration(editCategoryitem_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })

    pullItemName.addMethod('GET', new apigw.LambdaIntegration(pullItemName_fcn), {
    })

    pullDCName.addMethod('GET', new apigw.LambdaIntegration(pullDCName_fcn), {
    })

    pullNonWishlistedItems.addMethod('POST', new apigw.LambdaIntegration(pullNonWishlistedItems_fcn), {
      authorizer: auth,
      authorizationType: apigw.AuthorizationType.COGNITO
    })
  }
}
