import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda'
import 'dotenv/config'
import mysql, { RowDataPacket } from 'mysql2/promise'

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "OPTIONS, POST",
}

const response = (body: any, statusCode: number = 200) => {
    return{
        statusCode,
        headers,
        body: JSON.stringify(body)
    }
}

interface item extends RowDataPacket{
    item_name: string
}

const pool = mysql.createPool({
  host: process.env.RDS_HOST,
  user: process.env.RDS_USER,
  password: process.env.RDS_PASSWORD,
  database: process.env.RDS_DATABASE,
})

export const handler = async (
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> => {
  try {
    JSON.parse(event.body!)
  } catch (error){
    console.log(error)
    return response ({message: "failure to parse JSON"}, 400)
  }
  try {
    const dcid = JSON.parse(event.body!).dc_id
    const [items] = await pool.query<item[]>(
      'SELECT i.item_name FROM Item i WHERE NOT EXISTS (SELECT 1 FROM WishlistItem w WHERE w.item_id = i.item_id AND w.dc_id = ?)', [dcid]
    )
    console.log(items)
    return response({ items: items })
  } catch (error) {
    console.log(error)
    return response({ message: "Database error"}, 500)
  }
}