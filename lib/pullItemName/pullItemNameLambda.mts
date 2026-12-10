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
    item_id: number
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
    const [items] = await pool.query<item[]>('SELECT item_name, item_id FROM Item')
    console.log(items)
    return response({ items: items })
  } catch (error) {
    console.log(error)
    return response({ message: "Database error"}, 500)
  }
}