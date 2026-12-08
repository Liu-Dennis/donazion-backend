import 'dotenv/config';
import mysql from 'mysql2/promise'

const pool = mysql.createPool({
  host: process.env.RDS_HOST,
  user: process.env.RDS_USER,
  password: process.env.RDS_PASSWORD,
  database: process.env.RDS_DATABASE,
})

export const handler = async (event) => {
  let cat_id
  //console.log(event)
  const item_id = JSON.parse(event.body).item_id
  //console.log(item_id)
  if (item_id === undefined) {
    return { 
      statusCode: 400,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
        "Access-Control-Allow-Methods": "OPTIONS,POST"
      },
       body: JSON.stringify({ message: 'item_id is required' }) }
  }
  try{
    const item = await pool.query(
        'SELECT cat_id FROM Item WHERE item_id = ?', [item_id]
    )
    //console.log(item)
    cat_id = item[0][0].cat_id
    //console.log(cat_id)
    const [removed] = await pool.query(
      'DELETE FROM Item WHERE item_id = ?', [item_id]
    )
    console.log(removed)
    if (removed.affectedRows != 1){
      return {
        statusCode: 400,
        headers: {
          "Access-Control-Allow-Origin": "*",
          "Access-Control-Allow-Headers": "Content-Type,Authorization",
          "Access-Control-Allow-Methods": "OPTIONS,POST"
        },
        body: JSON.stringify({
          message: 'Item was not deleted'
        })
      }
    }
  } catch (error){
    //console.log(error)
    return {
      statusCode: 500,
      headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
        "Access-Control-Allow-Methods": "OPTIONS,POST"
      },
      body: JSON.stringify({
        message: 'Database was not accessed'
      })
    }
  }
  return {
    statusCode: 200,
    headers: {
        "Access-Control-Allow-Origin": "*",
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
        "Access-Control-Allow-Methods": "OPTIONS,POST"
    },
    body: JSON.stringify(cat_id)
  }
}