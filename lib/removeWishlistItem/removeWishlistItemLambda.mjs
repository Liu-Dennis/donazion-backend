import 'dotenv/config'
import mysql from 'mysql2/promise'

const headers = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "Content-Type, Authorization",
  "Access-Control-Allow-Methods": "OPTIONS, POST",
}

const response = (body, statusCode = 200) => {
    return{
        statusCode,
        headers,
        body: JSON.stringify(body)
    }
}

const pool = mysql.createPool({
  host: process.env.RDS_HOST,
  user: process.env.RDS_USER,
  password: process.env.RDS_PASSWORD,
  database: process.env.RDS_DATABASE,
})

export const handler = async (event) => {
    try {
        JSON.parse(event.body)
    } catch (error) {
        console.log(error)
        return response({ message: "Error parsing event body" }, 500)
  }
    const item_id = JSON.parse(event.body).item_id
    const dc_id = JSON.parse(event.body).dc_id
    if (item_id === undefined || dc_id === undefined){
        return response({message: "item_id and dc_id are required"}, 400)
    }
    try {
        const [removed] = await pool.query(
            'DELETE FROM WishlistItem WHERE item_id = ? AND dc_id = ?', [item_id, dc_id]
        )
        console.log(removed)
        if (removed === undefined){
            return response({"item_id" : item_id})
        }
    } catch (error){
        console.log(error)
        return response({message: "Error accessing database"}, 500)
    }
    return response({"item_id": item_id})
}