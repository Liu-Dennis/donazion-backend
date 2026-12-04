import mysql, { Pool, RowDataPacket } from "mysql2/promise"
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

interface OrgCategoryItem extends RowDataPacket {
  item_id: number
  item_name: string
  item_lowlimit: number
  item_highlimit: number
}

interface bodyCatID {
  cat_id: number
}

export const handler = async (
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> => {
  // This is behind auth, this should never fail
  const reqId: string = event.requestContext.authorizer!.claims.sub
  let body: bodyCatID

  // check if org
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
    return respond({ message: "Missing category id field" }, 400)
  }

  // get cats
  try {
    const [rows] = await pool.query<OrgCategoryItem[]>(
      `
    SELECT Item.item_id, Item.item_name, Item.item_lowlimit, Item.item_highlimit
    FROM Item INNER JOIN calc.Category C on Item.cat_id = C.cat_id
    WHERE C.orgo_id = ? AND C.cat_id = ?;
    `,
      [reqId, body.cat_id],
    )

    // done
    return respond({ categoryItems: rows })
  } catch (error) {
    console.log(error)
    return respond({ message: "Error accessing database" }, 500)
  }
}
