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
    let item_id
    try {
        JSON.parse(event.body)
    } catch (error) {
        console.log(error)
        return response({ message: "Error parsing event body" }, 500)
  }
    const item_name = JSON.parse(event.body).item_name
    const dc_id = JSON.parse(event.body).dc_id
    if (item_name === undefined || dc_id === undefined){
        return response({message: "item_name and dc_id are required"}, 400)
    }
    try {
        const [find_id] = await pool.query(
            'SELECT item_id FROM Item WHERE item_name = ?', [item_name]
        )
        item_id = find_id[0].item_id
    } catch (error){
        console.log(error)
        return response({message: "Error ocurred"}, 500)
    }
    try {
        const [insert] = await pool.query(
            'INSERT INTO WishlistItem (dc_id, item_id) VALUES (?, ?)', [dc_id, item_id]
        )
        if (insert === undefined){
            return response({"item_id" : -1})
        }
    } catch (error){
        console.log(error)
        return response({message: "Error accessing database"}, 500)
    }
    return response({"item_id": item_id})
}