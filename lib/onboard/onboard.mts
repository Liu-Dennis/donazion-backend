// import mysql, { Pool } from "mysql2"
import mysql, { Pool } from "mysql2/promise"
import { UserDonationCenter } from "../shared/Types.js"
import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda"

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "OPTIONS,POST",
}

export const pool: Pool = mysql.createPool({
  host: process.env.RDS_HOST!,
  user: process.env.RDS_USER!,
  password: process.env.RDS_PASSWORD!,
  database: process.env.RDS_DATABASE!,
})

const isOrg = async (id: string): Promise<boolean> => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM calc.Organization WHERE orgo_user = ?",
      [id],
    )
    console.log(JSON.stringify(rows))
    return Array.isArray(rows) && rows.length > 0 ? true : false
  } catch (error) {
    throw new Error("Failed accessing database", {
      cause: error,
    })
  }
}

const isOnboarded = async (id: string): Promise<boolean> => {
  try {
    const [rows] = await pool.query(
      "SELECT * FROM calc.DonationCenter WHERE dc_id = ?",
      [id],
    )
    console.log(JSON.stringify(rows))
    return Array.isArray(rows) && rows.length > 0 ? true : false
  } catch (error) {
    throw new Error("Failed accessing database", {
      cause: error,
    })
  }
}

const validateJSON = (obj: unknown): obj is UserDonationCenter => {
  if (typeof obj !== "object" || obj === null) return false
  const data = obj as Record<string, unknown>

  return (
    typeof data.name === "string" &&
    typeof data.address === "string" &&
    typeof data.city === "string" &&
    typeof data.state === "string" &&
    typeof data.zipcode === "string" &&
    typeof data.lat === "number" &&
    typeof data.long === "number"
  )
}

// check if user is a org, if so deny else create db entry
export const handler = async (
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> => {
  // This is behind auth, this should never fail
  const reqId: string = event.requestContext.authorizer!.claims.sub
  let body: UserDonationCenter

  try {
    if (event.body) {
      body = JSON.parse(event.body)
    } else {
      throw new Error("Error parsing body")
    }
  } catch (error) {
    console.log(JSON.stringify(error, null, 2))
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ message: "Invalid Body" }),
    }
  }

  if (!validateJSON(body)) {
    return {
      statusCode: 400,
      headers,
      body: JSON.stringify({ message: "Body missing fields" }),
    }
  }

  try {
    const orgStatus: boolean = await isOrg(reqId)
    const onboardStatus: boolean = await isOnboarded(reqId)
    if (orgStatus || onboardStatus) {
      return {
        statusCode: 400,
        headers,
        body: JSON.stringify({ message: "User not eligible" }),
      }
    }
  } catch (error) {
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ message: "Unable to get user identity", error }),
    }
  }

  // console.log(JSON.stringify(event, null, 2))

  try {
    await pool.query(
      `INSERT INTO DonationCenter 
        (dc_id, orgo_id, dc_name, dc_address, dc_city, dc_state, dc_zipcode, dc_latitude, dc_longitude)
        VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        reqId,
        "0",
        body.name,
        body.address,
        body.city,
        body.state,
        body.zipcode,
        body.lat,
        body.long,
      ],
    )
  } catch (error) {
    console.log(JSON.stringify(error, null, 2))
    return {
      statusCode: 500,
      headers,
      body: JSON.stringify({ message: "Database insert error" }),
    }
  }

  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({ message: "Donation Center added successfully" }),
  }
}
