import mysql from "mysql2"
import { PDFDocument, StandardFonts } from "pdf-lib"

// define OUTSIDE so it closes automatically
const pool = mysql.createPool({
  host: process.env.RDS_HOST,
  user: process.env.RDS_USER,
  password: process.env.RDS_PASSWORD,
  database: process.env.RDS_DATABASE,
})

// Promise wrapper so every query can just be awaited
const query = (sql, params) => {
  return new Promise((resolve, reject) => {
    pool.query(sql, params, (error, rows) => {
      if (error) {
        console.error(error.sqlMessage)
        reject(new Error("Donation rejected"))
      } else {
        resolve(rows)
      }
    })
  })
}

// constrain text to be basic characters only for later pdf generation
const clean = (text, max = 40) => {
  const s = String(text ?? "").replace(/[^\x20-\x7E]/g, "?")
  return s.length > max ? s.slice(0, max - 3) + "..." : s // truncate to prevent page runoff
}

const money = (n) => `$${Number(n).toFixed(2)}`

const ADDRESS_COLUMNS = ["dc_street", "dc_city", "dc_state", "dc_zip"]

const buildAddress = (row) =>
  ADDRESS_COLUMNS.map((col) => row[col])
    .filter((part) => part !== undefined && part !== null && String(part).trim() !== "")
    .join(", ")

// Builds the donation receipt PDF and returns it as a Buffer
async function buildReceipt({ destination, address, lines, totalValue, notDonated }) {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)

  let page = pdf.addPage()
  let y = page.getHeight() - 50

  // column x-positions for the item table
  const X = { name: 50, qty: 300, value: 350, subtotal: 470 }

  const newPageIfNeeded = () => {
    if (y < 60) {
      page = pdf.addPage()
      y = page.getHeight() - 50
    }
  }

  const text = (str, x, size = 12, f = font) => {
    page.drawText(clean(str, 80), { x, y, size, font: f })
  }

  const line = (str, size = 12, f = font) => {
    newPageIfNeeded()
    text(str, 50, size, f)
    y -= size + 6
  }

  line("Donation Receipt", 20, bold)
  line(`Date: ${new Date().toLocaleDateString("en-US")}`)
  line(`Donated to: ${clean(destination, 60)}`)
  if (address) line(`Location: ${clean(address, 70)}`)
  y -= 10

  // table header
  newPageIfNeeded()
  text("Item", X.name, 11, bold)
  text("Qty", X.qty, 11, bold)
  text("Value (each)", X.value, 11, bold)
  text("Subtotal", X.subtotal, 11, bold)
  y -= 18

  // table rows
  for (const l of lines) {
    newPageIfNeeded()
    text(clean(l.name, 38), X.name)
    text(String(l.qty), X.qty)
    text(money(l.value), X.value)
    text(money(l.qty * l.value), X.subtotal)
    y -= 18
  }

  y -= 10
  line(`Total Fair Market Value: ${money(totalValue)}`, 14, bold)

  if (notDonated.length > 0) {
    y -= 10
    line("Items not accepted:", 11, bold)
    notDonated.forEach((m) => line(`Item ${clean(m.itemId, 20)}: ${m.reason}`, 10))
  }

  return Buffer.from(await pdf.save())
}

export const handler = async (event) => {
  let result
  let code

  try {
    // API Gateway sends the JSON as a string in event.body
    const body = typeof event.body === "string" ? JSON.parse(event.body) : event

    // 400: missing fields
    if (
      !body ||
      typeof body.destination !== "string" ||
      body.destination.trim() === "" ||
      body.items === undefined
    ) {
      throw new Error("missing fields")
    }

    // 400: no items
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new Error("no items")
    }

    const items = body.items

    // Does the donation center exist + grab its organization and address
    const dcRows = await query(
      "SELECT * FROM DonationCenter WHERE dc_name = ?",
      [body.destination]
    )
    if (!Array.isArray(dcRows) || dcRows.length !== 1) {
      throw new Error("invalid destination") // 400
    }
    const dcId = dcRows[0].dc_id
    const orgoId = dcRows[0].orgo_id
    const dcAddress = buildAddress(dcRows[0]) // FIX 1: now defined

    // Check every item, skipping items that don't match the database and recording them as `malformed`
    const donated = [] // output to the Donor: { name, value }
    const merged = new Map() // saved to DB, key: "itemId|value" -> { itemId, name, value, qty }
    const malformed = [] // improperly entered items output to Donor: { itemId, value, reason }
    let totalValue = 0

    for (let i = 0; i < items.length; i++) {
      const item = items[i]
      const itemId = item?.itemId
      const value = item?.value

      // malformed: wrong shape
      if (!Number.isInteger(itemId) || typeof value !== "number" || !Number.isFinite(value) || value < 0) {
        malformed.push({ itemId, value, reason: "improper Item Entry" })
        continue
      }

      // malformed: item doesn't exist in this donation center's organization
      const itemRows = await query(
        "SELECT Item.item_name, Item.item_lowlimit, Item.item_highlimit FROM Item JOIN Category ON Item.cat_id = Category.cat_id WHERE Item.item_id = ? AND Category.orgo_id = ?",
        [itemId, orgoId]
      )
      if (!Array.isArray(itemRows) || itemRows.length === 0) {
        malformed.push({ itemId, value, reason: "item does not exist" })
        continue
      }

      // bind the value to the item's allowed range (below low -> low, above high -> high)
      // then round to cents so matching against stored values is reliable
      const found = itemRows[0]
      const boundedValue = Math.round(
        Math.min(
          Math.max(value, Number(found.item_lowlimit)),
          Number(found.item_highlimit)
        ) * 100
      ) / 100

      // good item
      donated.push({ name: found.item_name, value: boundedValue })

      // merge identical items (same item and value) into one line with a combined quantity
      const key = `${itemId}|${boundedValue}`
      // FIX 3: store the item name so the receipt can print it
      const line = merged.get(key) ?? { itemId, name: found.item_name, value: boundedValue, qty: 0 }
      line.qty += 1 // each donated item counts as 1
      merged.set(key, line)

      totalValue += boundedValue
    }

    // 400: every item was malformed -> nothing was donated
    if (merged.size === 0) {
      result = { error: "invalid category or items", malformed }
      code = 400
    } else {
      // Save the good items: raise the quantity of an existing instance when the
      // center already has the same item and value, otherwise create a new instance
      for (const line of merged.values()) {
        const updated = await query(
          "UPDATE ItemInstance SET inst_qty = inst_qty + ? " +
            "WHERE dc_id = ? AND item_id = ? AND inst_value = ? LIMIT 1",
          [line.qty, dcId, line.itemId, line.value]
        )

        // Nothing matched, so create a new instance
        if (updated.affectedRows === 0) {
          await query(
            "INSERT INTO ItemInstance (dc_id, item_id, inst_qty, inst_value) VALUES (?, ?, ?, ?)",
            [dcId, line.itemId, line.qty, line.value]
          )
        }
      }

      // FIX 2: total lives in the same block as the PDF code, so it is in scope
      const total = Math.round(totalValue * 100) / 100

      result = {
        message: "donation complete",
        donated,
        total_Value: total,
        not_Donated: malformed,
      }
      code = 200

      // FIX 2b: the PDF is only built on success (inside the else), never on a 400.
      // The donation is already saved, so a PDF failure must not turn a
      // successful donation into an error.
      try {
        const pdfBytes = await buildReceipt({
          destination: body.destination,
          address: dcAddress,
          lines: [...merged.values()],
          totalValue: total,
          notDonated: malformed,
        })
        result.pdf_link = `data:application/pdf;base64,${pdfBytes.toString("base64")}`
      } catch (pdfError) {
        console.error("PDF generation failed", pdfError)
      }
    }
  } catch (error) {
    console.error(error)
    // anything unexpected is a generic rejection
    const known = ["missing fields", "no items", "invalid destination", "Donation rejected"]
    result = { error: known.includes(error.message) ? error.message : "Donation rejected" }
    code = 400
  }

  return {
    statusCode: code,
    headers: {
      "Access-Control-Allow-Origin": "*",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Allow-Methods": "POST,OPTIONS",
    },
    body: JSON.stringify(result),
  }
}
