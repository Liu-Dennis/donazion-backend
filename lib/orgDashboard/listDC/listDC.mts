import { RowDataPacket } from "mysql2/promise"
import { isOrg, pool } from "../../shared/Methods.js"
import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda"

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "OPTIONS, POST",
}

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

// interface paginationBody {
//   limit: number
//   offset: number
// }

interface OrgDonationCenter extends RowDataPacket {
  dc_id: string
  dc_name: string
  dc_address: string
  dc_city: string
  dc_state: string
  dc_zipcode: string
  dc_latitude: number
  dc_longitude: number
  dc_qty: number
  dc_val: number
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
      return respond({ message: "User is not an Organization" }, 400)
    }
  } catch (error) {
    console.log(error)
    return respond({ message: "Error identifying user" }, 500)
  }

  // if missing or empty name
  const params_limit = event.queryStringParameters?.limit ?? 10
  const params_offset = event.queryStringParameters?.offset ?? 0

  if (isNaN(Number(params_limit)) || isNaN(Number(params_offset))) {
    return respond({ message: "Invalid limit or offset" }, 500)
  }

  // get dcs
  try {
    const [rows] = await pool.query<OrgDonationCenter[]>(
      `
    SELECT DonationCenter.dc_id, dc_name, dc_address, dc_city, dc_state, dc_zipcode, dc_latitude, dc_longitude,
          COALESCE(sum(II.inst_qty), 0) as "dc_qty",
          COALESCE(sum(II.inst_qty * II.inst_value), 0) as "dc_val"
    FROM DonationCenter LEFT JOIN ItemInstance II on DonationCenter.dc_id = II.dc_id
    WHERE orgo_id = ?
    GROUP BY DonationCenter.dc_id
    LIMIT ? OFFSET ?;
    `,
      [reqId, Number(params_limit) + 1, Number(params_offset)],
    )

    const hasMore = rows.length < Number(params_limit) + 1 ? false : true
    // done
    return respond({
      donationCenters: (hasMore ? rows.slice(0, -1) : rows),
      hasMore,
    })
  } catch (error) {
    console.log(error)
    return respond({ message: "Error accessing database" }, 500)
  }
}
