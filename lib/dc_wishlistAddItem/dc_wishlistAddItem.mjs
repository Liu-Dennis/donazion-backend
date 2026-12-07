import mysql from "mysql2"

// define OUTSIDE so it closes automatically
const pool = mysql.createPool({
  host: process.env.RDS_HOST,
  user: process.env.RDS_USER,
  password: process.env.RDS_PASSWORD,
  database: process.env.RDS_DATABASE,
})

export const handler = async (event) => {
  let result
  let code

  try {//takes in category item, thus we use item_id and item_name to add to the wishlist
    const { dc_id, item_name} = JSON.parse(event.body)
    
    //validate that the user is logged in and has a valid session
    //validate that the dc_id is valid and exists in the database
    const checkDonationCenter = (dc_id) => {
      return new Promise((resolve, reject) => {
        const dcQuery = "SELECT dc_id FROM DonationCenter WHERE dc_id = ?"
        pool.query(dcQuery, [dc_id], (error, rows) => {
          if (error) {
            reject(new Error("Database error: " + error.sqlMessage))
          }
          if (rows.length === 0) {
            return reject(new Error("Invalid donation center ID"))
          }
          return resolve(rows[0])
        })
      })
    }
    //validate that the item_id is valid and exists in the database
    const getItem =(item_name) => {
      return new Promise((resolve, reject) => {
        const itemQuery = "SELECT item_id FROM Item WHERE item_name = ?"
        pool.query(itemQuery, [item_name], (error, rows) => {
          if (error) {
            reject(new Error("Database error: " + error.sqlMessage))
          }
          if (rows.length === 0) {
            return reject(new Error("Invalid item name"))
          }
          return resolve(rows[0])
        })
      })
    }
    // no need to validate category because in the database a wihslisted item can only be added 
    // if it exists in the Item table which already has a category_id associated with it.
    // Thus, if the item exists, the category is valid.
    //validate that the item is not already in the wishlist
    const checkWishlist = (dc_id, item_id) => {
      return new Promise((resolve, reject) => { 
        const wishlistQuery = "SELECT * FROM Wishlist WHERE dc_id = ? AND item_id = ?"
        pool.query(wishlistQuery, [dc_id, item_id], (error, rows) => {
          if (error) {
            reject(new Error("Database error: " + error.sqlMessage))
          }
          if (rows.length > 0) {
            return reject(new Error("Item already in wishlist"))
          }
          resolve()
        })
      })
    }
    //add the item to the wishlist
    const addToWishlist = (dc_id, item_id) => {
      return new Promise((resolve, reject) => {
        const insertQuery = "INSERT INTO Wishlist (dc_id, item_id) VALUES (?, ?)"
        pool.query(insertQuery, [dc_id, item_id], (error, insertResult) => {
          if (error) {
            reject(new Error("Database error: " + error.sqlMessage))
          }
          return resolve(insertResult)
        })
      })
    }

    //code execution
    if(!dc_id || !item_name) { throw new Error("Missing required fields: dc_id and item_name are required") }

    await checkDonationCenter(dc_id)
    const item = await getItem(item_name)
    await checkWishlist(dc_id, item.item_id)
    await addToWishlist(dc_id, item.item_id)
    result = {"message": "Item added to wishlist successfully"}
    code = 200
  }catch (error) {
    result = { error: error.message }
    code = 400
  }
  const response = {
    statusCode: code,
    headers: { "Access-Control-Allow-Origin": "*" },
    body: JSON.stringify(result),
  }

  return response
}