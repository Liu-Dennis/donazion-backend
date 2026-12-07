import mysql, { Pool } from "mysql2/promise"
import { UserDonationCenter } from "../shared/Types.js"
import { isOrg, isOnboarded } from "../shared/Methods.js"
import { APIGatewayProxyEvent, APIGatewayProxyResult } from "aws-lambda"

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "OPTIONS, POST",
}

export const pool: Pool = mysql.createPool({
  host: process.env.RDS_HOST!,
  user: process.env.RDS_USER!,
  password: process.env.RDS_PASSWORD!,
  database: process.env.RDS_DATABASE!,
})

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

  // check if account already exists
  try {
    const orgStatus: boolean = await isOrg(reqId, pool)
    const onboardStatus: boolean = await isOnboarded(reqId, pool)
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

  // insert acc into db
  try {
    await pool.query(
      `INSERT INTO DonationCenter 
        (dc_id, orgo_id, dc_name, dc_address, dc_city, dc_state, dc_zipcode, dc_latitude, dc_longitude)
        VALUES (?,?,?,?,?,?,?,?,?)`,
      [
        reqId,
        "04e8e488-5001-7005-4ca4-dac7ce5e637c",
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

  // done
  return {
    statusCode: 200,
    headers,
    body: JSON.stringify({ message: "Donation Center added successfully" }),
  }
}
