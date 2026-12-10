import { APIGatewayProxyEvent, APIGatewayProxyResult } from 'aws-lambda';
import 'dotenv/config';
import mysql, { Pool, RowDataPacket } from "mysql2/promise"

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

const response = (
  body: string,
  statusCode: number = 200,
): APIGatewayProxyResult => {
  return {
    statusCode,
    headers,
    body
  }
}

interface wishlistItem extends RowDataPacket {
  item_name: string
  item_id: number
  item_lowlimit: number
  item_highlimit: number
}

export const handler = async (
  event: APIGatewayProxyEvent,
): Promise<APIGatewayProxyResult> => {
  const dcid: string = JSON.parse(event.body!).dc_id
  try {
    const [items] = await pool.query<wishlistItem[]>(
      'SELECT Item.item_name, Item.item_lowlimit, Item.item_highlimit, Item.item_id FROM WishlistItem JOIN Item ON WishlistItem.item_id = Item.item_id WHERE dc_id = ?', [dcid]
    )
    console.log(items)
    return response(JSON.stringify({
      wishlistItems: items
    }))
  } catch (error){
    console.log(error)
    return response(JSON.stringify({
      message: "Database Connection Error"
    }), 500)
  }
}