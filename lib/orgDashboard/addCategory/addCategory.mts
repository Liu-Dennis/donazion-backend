import mysql, {
  Pool,
  RowDataPacket,
  QueryError,
  ResultSetHeader,
} from "mysql2/promise"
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

interface OrgCategory extends RowDataPacket {
  cat_name: string
  cat_id: number
  org_id: string
}

interface BodyCategoryName {
  cat_name: string
}

function isQueryError(error: unknown): error is QueryError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    "errno" in error
  )
}

export const handler = async (
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> => {
  // This is behind auth, this should never fail
  const reqId: string = event.requestContext.authorizer!.claims.sub
  let body: BodyCategoryName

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
  if (!body.cat_name || body.cat_name === "") {
    return respond({ message: "Missing category name entry" }, 400)
  }

  try {
    const [result] = await pool.query<ResultSetHeader>(
      `
      INSERT INTO Category (cat_name, orgo_id)
      VALUES (?,?)
    `,
      [body.cat_name, reqId],
    )

    const [rows] = await pool.query<OrgCategory[]>(
      `
      SELECT * 
      FROM Category
      WHERE cat_id = ?
    `,
      [result.insertId],
    )

    // done
    return respond({ addCategory: rows[0] })
  } catch (error) {
    console.log(error)
    if (isQueryError(error) && error.code === "ER_DUP_ENTRY") {
      return respond({ message: "Category name not unique" }, 400)
    }
    return respond({ message: "Error adding DB entry" }, 500)
  }
}
