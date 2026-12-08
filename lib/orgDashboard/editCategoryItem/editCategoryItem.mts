import {
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise"
import { isOrg, pool, isQueryError } from "../../shared/Methods.js"
import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda"

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "OPTIONS, POST",
}

const respond = (
    body: object,
    statusCode: number = 200
): APIGatewayProxyResult => {
    return {
        statusCode,
        headers,
        body: JSON.stringify(body)
    }
}

interface BodyUpdateInformation {
  item_id: number
  new_name: string
  new_low: number
  new_high: number
}

export const handler = async ( event: APIGatewayProxyEvent): Promise<APIGatewayProxyResult> => {
  const reqId: string = event.requestContext.authorizer!.claims.sub
  let body: BodyUpdateInformation


  try {
    const orgStatus: boolean = await isOrg(reqId, pool)
    if(!orgStatus){
      return respond({message: "User is not an Organization"}, 500)
    }
  } catch (error) {
    console.log(error)
    return respond({ message: "Error Identifying User"}, 500)
  }

  try {
    body = JSON.parse(event.body!)
  } catch (error) {
    //console.log(error)
    return respond({ message: "Error Parsing JSON body" }, 500)
  }

  //checking for validity of each input item

  if(!body.item_id || body.item_id === 0){
    return respond({message: "Missing Item ID"}, 400)
  }
  if(!body.new_name || body.new_name === ""){
    return respond({message: "Missing New Item Name"}, 400)
  }
  if(!body.new_low || body.new_low === -1){
    return respond({message: "Invalid Item Low Amount"}, 400)
  }
  if(!body.new_high || body.new_high === -1 || body.new_high < body.new_low){
    return respond({message: "Invalid Item Low Amount"}, 400)
  }

  try {
    const [result] = await pool.query<ResultSetHeader>(
      `
      UPDATE Item
      SET item_name = ?, item_highlimit = ?, item_lowlimit = ?
      WHERE item_id = ?`,
      [body.new_name, body.new_high, body.new_low, body.item_id]
    )

    return respond({result})
  } catch (error) {
    if(isQueryError(error)){
      return respond({message: "SQL query error"}, 500)
    }
    return respond({message: "Error updating DB entry"}, 500)
  }

}

