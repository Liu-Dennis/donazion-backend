import mysql from "mysql2"
import Papa from "papaparse"

const pool = mysql.createPool({
  host: process.env.RDS_HOST,
  user: process.env.RDS_USER,
  password: process.env.RDS_PASSWORD,
  database: process.env.RDS_DATABASE,
})

//Promise wrappers around the callback API
const getConnection = () =>
  new Promise((resolve, reject) =>
    pool.getConnection((err, conn) => (err ? reject(err) : resolve(conn)))
  )

const run = (conn, method, ...args) =>
  new Promise((resolve, reject) =>
    conn[method](...args, (err, res) => (err ? reject(err) : resolve(res)))
  )

//Turn the request body into a list of items
const readItems = (body) => {
  if (typeof body.csv === "string") {
    const parsed = Papa.parse(body.csv, {
      header: true,
      skipEmptyLines: true,
      transformHeader: (h) => h.trim().toLowerCase(),
    })
    if (parsed.errors.length > 0) {
      throw new Error("Invalid CSV: " + parsed.errors[0].message)
    }
    return parsed.data.map((row) => ({
      category: row[0]?.trim(),
      name: row[1]?.trim(),
      lowLimit: Number(row[2]),
      highLimit: Number(row[3]),}))
  }
  if (!Array.isArray(body.items)) {
    throw new Error("'items' must be an array or 'csv' must be a string")
  }
  return body.items
}

//Check every row up front; return ALL problems, not just the first
const validateItems = (items) => {
  const problems = []
  const seen = new Set()

  items.forEach((item, i) => {
    const row = `Row ${i + 1}`
    if (!item.category || !item.name) {
      problems.push(`${row}: category and name are required`)
      return
    }
    if (!Number.isFinite(item.lowLimit) || !Number.isFinite(item.highLimit)) {
      problems.push(`${row}: prices must be numbers`)
    } else if (item.lowLimit > item.highLimit) {
      problems.push(`${row}: low price is higher than high price`)
    }

    const key = `${item.category.toLowerCase()}|${item.name.toLowerCase()}`
    if (seen.has(key)) {
      problems.push(`${row}: duplicate of an earlier row (${item.name})`)
    }
    seen.add(key)
  })

  if (problems.length > 0) {
    throw new Error("No items were uploaded. " + problems.join("; "))
  }
}

export const handler = async (event) => {
  let result
  let code
  let conn

  try {
    const body = typeof event.body === "string" ? JSON.parse(event.body) : event
    const items = readItems(body)

    if (items.length === 0) {
      throw new Error("No items were provided")
    }

    validateItems(items) // fails here = database never touched

    conn = await getConnection()
    await run(conn, "beginTransaction")

    // Look up categories (case-insensitive match)
    const names = [...new Set(items.map((item) => item.category))]
    const categories = await run(
      conn,
      "query",
      "SELECT cat_id, cat_name FROM Category WHERE cat_name IN (?)",
      [names]
    )

    const catIds = new Map()
    categories.forEach((c) => catIds.set(c.cat_name.toLowerCase(), c.cat_id))

    const missing = names.filter((n) => !catIds.has(n.toLowerCase()))
    if (missing.length > 0) {
      throw new Error(
        "No items were uploaded. One or more categories does not exist: " +
          missing.join(", ")
      )
    }

    // One statement inserts everything
    const rows = items.map((item) => [
      item.name,
      item.lowLimit,
      item.highLimit,
      catIds.get(item.category.toLowerCase()),
    ])
    const insertResult = await run(
      conn,
      "query",
      "INSERT INTO Item (item_name, item_lowlimit, item_highlimit, cat_id) VALUES ?",
      [rows]
    )

    if (insertResult.affectedRows !== items.length) {
      throw new Error("No items were uploaded. Not every item could be saved")
    }

    await run(conn, "commit") // only now do the items become permanent

    result = {
      items: items.map((item, index) => ({
        category: item.category,
        itemID: insertResult.insertId + index,
        name: item.name,
        highPrice: item.highLimit,
        lowPrice: item.lowLimit,
      })),
    }
    code = 200
  } catch (error) {
    // undo anything done inside the transaction
    if (conn) {
      try {
        await run(conn, "rollback")
      } catch (_) {
        /* connection may already be closed; nothing was committed */
      }
    }
    result = { error: error.sqlMessage ? "Database error: " + error.sqlMessage : error.message }
    code = 400
  } finally {
    if (conn) conn.release() // always give the connection back to the pool
  }

  return {
    statusCode: code,
    headers: { "Access-Control-Allow-Origin": "*" },
    body: JSON.stringify(result),
  }
}