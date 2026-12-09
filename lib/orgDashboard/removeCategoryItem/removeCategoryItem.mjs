import "dotenv/config"
import mysql from "mysql2/promise"

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type,Authorization",
  "Access-Control-Allow-Methods": "OPTIONS,POST",
}

const pool = mysql.createPool({
  host: process.env.RDS_HOST,
  user: process.env.RDS_USER,
  password: process.env.RDS_PASSWORD,
  database: process.env.RDS_DATABASE,
})

const respond = (body, statusCode = 200) => {
  return {
    statusCode,
    headers,
    body: JSON.stringify(body),
  }
}

export const handler = async (event) => {
  const reqId = event.requestContext.authorizer.claims.sub
  let body

  if (!reqId) {
    return respond({ message: "Error accessing user id" }, 500)
  }

  try {
    body = JSON.parse(event.body)
  } catch (error) {
    console.log(error)
    return respond({ message: "Error parsing event body" }, 500)
  }

  if (body.item_id === undefined) {
    return respond({ message: "item_id is required" }, 400)
  }

  try {
    const [removed] = await pool.query(
      `
      DELETE Item
      FROM Organization O JOIN Category C on O.orgo_id = C.orgo_id
      JOIN Item  on C.cat_id = Item.cat_id
      WHERE Item_id=? AND O.orgo_id = ?`,
      [body.item_id, reqId],
    )

    if (removed.affectedRows !== 1) {
      return respond({ item_id: -1 }, 200)
    }
    
    return respond({ "item_id": body.item_id }, 200)
  } catch (error) {
    console.log(error)
    return respond({ message: "Error accessing database" }, 500)
  }
}
