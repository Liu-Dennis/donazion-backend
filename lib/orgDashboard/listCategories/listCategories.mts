import { RowDataPacket } from "mysql2/promise"
import { isOrg, pool } from "../../shared/Methods.js"
import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda"

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "OPTIONS, POST",
}

const respond = (
  body: string,
  statusCode: number = 200,
): APIGatewayProxyResult => {
  return {
    statusCode,
    headers,
    body,
  }
}

interface OrgCategory extends RowDataPacket {
  cat_name: string
  cat_id: number
  cat_qty: number
}

export const handler = async (
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> => {
  // This is behind auth, this should never fail
  const reqId: string = event.requestContext.authorizer!.claims.sub

  // check if org
  try {
    const orgStatus: boolean = await isOrg(reqId, pool)
    if (!orgStatus) {
      return respond(
        JSON.stringify({ message: "User is not an Organization" }),
        400,
      )
    }
  } catch (error) {
    console.log(error)
    return respond(JSON.stringify({ message: "Error identifying user" }), 500)
  }

  // get cats
  try {
    const [rows] = await pool.query<OrgCategory[]>(
      `
      SELECT Category.cat_id, Category.cat_name, COALESCE(COUNT(item_id), 0) as cat_qty
      FROM Category LEFT JOIN Item on Category.cat_id = Item.cat_id
      WHERE orgo_id = ?
      GROUP BY cat_name;
    `,
      [reqId],
    )

    // done
    return respond(JSON.stringify({ donationCenters: rows }))
  } catch (error) {
    console.log(error)
    return respond(JSON.stringify({ message: "Error accessing database" }), 500)
  }
}
