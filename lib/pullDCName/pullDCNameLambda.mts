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

interface dc extends RowDataPacket{
    dc_name: string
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
    const [dcs] = await pool.query<dc[]>('SELECT dc_name FROM DonationCenter')
    console.log(dcs)
    return response({ dcs: dcs })
  } catch (error) {
    console.log(error)
    return response({ message: "Database error"}, 500)
  }
}