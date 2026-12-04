import mysql, { Pool, ResultSetHeader } from "mysql2/promise"
import { isOrg } from "../../shared/Methods.js"
import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda"

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "OPTIONS, POST",
}

const pool: Pool = mysql.createPool({
  host: process.env.RDS_HOST!,
  user: process.env.RDS_USER!,
  password: process.env.RDS_PASSWORD!,
  database: process.env.RDS_DATABASE!,
})

const respond = (
  body: object,
  statusCode: number = 200,
): APIGatewayProxyResult => {
  return {
    statusCode,
    headers,
    body: JSON.stringify(body),
  }
}

interface BodyCategoryID {
  cat_id: string
}

export const handler = async (
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> => {
  // This is behind auth, this should never fail
  const reqId: string = event.requestContext.authorizer!.claims.sub
  let body: BodyCategoryID

  try {
    const orgStatus: boolean = await isOrg(reqId, pool)
    if (!orgStatus) {
      return respond({ message: "User is not an Organization" }, 400)
    }
  } catch (error) {
    console.log(error)
    return respond({ message: "Error identifying user" }, 500)
  }

  try {
    body = JSON.parse(event.body!)
  } catch (error) {
    console.log(error)
    return respond({ message: "Error parsing JSON body" }, 500)
  }

  // if missing or empty name
  if (!body.cat_id) {
    return respond({ message: "Missing category id entry" }, 400)
  }

  try {
    const [result] = await pool.query<ResultSetHeader>(
      `
      DELETE FROM Category
      WHERE cat_id = ? AND orgo_id = ?
    `,
      [body.cat_id, reqId],
    )

    // done
    if (result.affectedRows !== 1) {
      return respond({ deleted: -1 })
    }

    return respond({ deleted: body.cat_id })
  } catch (error) {
    console.log(error)
    return respond({ message: "Error adding DB entry" }, 500)
  }
}
