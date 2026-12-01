import mysql from "mysql2"
import { PDFDocument, StandardFonts } from "pdf-lib"
import { S3Client, PutObjectCommand, GetObjectCommand } from "@aws-sdk/client-s3"
import { getSignedUrl } from "@aws-sdk/s3-request-presigner"
import { randomUUID } from "node:crypto"

// define OUTSIDE so it closes automatically
const pool = mysql.createPool({
  host: process.env.RDS_HOST,
  user: process.env.RDS_USER,
  password: process.env.RDS_PASSWORD,
  database: process.env.RDS_DATABASE,
})

const s3 = new S3Client({})
const RECEIPT_BUCKET = process.env.RECEIPT_BUCKET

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

// Standard PDF fonts only support Latin-1, so replace anything else to avoid a crash
const safe = (s) => String(s).replace(/[^\x20-\x7E\xA0-\xFF]/g, "?")

// Build the receipt PDF in memory
async function buildReceiptPdf({ destination, donated, totalValue, malformed }) {
  const pdf = await PDFDocument.create()
  const font = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)

  let page = pdf.addPage([612, 792]) // US Letter
  let y = 740
  const x = 50

  const line = (text, { size = 11, f = font, indent = 0 } = {}) => {
    if (y < 60) {
      page = pdf.addPage([612, 792])
      y = 740
    }
    page.drawText(safe(text), { x: x + indent, y, size, font: f })
    y -= size + 6
  }

  line("Donation Receipt", { size: 20, f: bold })
  line(`Destination: ${destination}`)
  line(`Date: ${new Date().toLocaleString("en-US", { timeZone: "America/New_York" })}`)
  y -= 10

  line("Items donated", { size: 14, f: bold })
  for (const d of donated) {
    line(`${d.name}  -  $${d.value.toFixed(2)}`, { indent: 10 })
  }
  y -= 6
  line(`Total value: $${totalValue.toFixed(2)}`, { f: bold })

  if (malformed.length > 0) {
    y -= 10
    line("Items not donated", { size: 14, f: bold })
    for (const m of malformed) {
      line(`Item ${m.itemId ?? "?"} (value ${m.value ?? "?"}): ${m.reason}`, { indent: 10 })
    }
  }

  return await pdf.save() // Uint8Array
}

// Upload to S3 and return a download link that expires in 1 hour
async function uploadPdfAndGetLink(pdfBytes) {
  // clear message instead of a confusing AWS error when the env var is missing
  if (!RECEIPT_BUCKET) {
    throw new Error("RECEIPT_BUCKET environment variable is not set on the Lambda")
  }

  const key = `receipts/${randomUUID()}.pdf`

  await s3.send(
    new PutObjectCommand({
      Bucket: RECEIPT_BUCKET,
      Key: key,
      Body: pdfBytes,
      ContentType: "application/pdf",
      ContentDisposition: 'attachment; filename="donation-receipt.pdf"', // forces download
    })
  )

  return await getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: RECEIPT_BUCKET, Key: key }),
    { expiresIn: 3600 }
  )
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
      throw new Error("missing fields") //400: generic missing fields
    }

    // 400: no items
    if (!Array.isArray(body.items) || body.items.length === 0) {
      throw new Error("no items")
    }

    const items = body.items

    //Does the donation center exist + grab its organization
    const dcRows = await query(
      "SELECT dc_id, orgo_id FROM DonationCenter WHERE dc_name = ?",
      [body.destination]
    )
    if (!Array.isArray(dcRows) || dcRows.length !== 1) {
      throw new Error("invalid destination") // 400
    }
    const dcId = dcRows[0].dc_id
    const orgoId = dcRows[0].orgo_id

    //Check every item skipping items that don't match the database and record them as `malformed`
    const donated = [] // what will later be output to the Donor: { name, value }
    const merged = new Map() // what goes in the database, key: "itemId|value" -> { itemId, value, qty }
    const malformed = [] // Improperly input items output to Donor: { itemId, value, reason }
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
      const line = merged.get(key) ?? { itemId, value: boundedValue, qty: 0 }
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
      // TODO Validate: with testing that the insert worked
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

      const roundedTotal = Math.round(totalValue * 100) / 100

      // The donation is already saved at this point, so a PDF failure
      // shouldn't turn a successful donation into an error
      let receiptUrl = null
      let pdfDebug = null // DEBUG: remove once the PDF works
      try {
        const pdfBytes = await buildReceiptPdf({
          destination: body.destination,
          donated,
          totalValue: roundedTotal,
          malformed,
        })
        receiptUrl = await uploadPdfAndGetLink(pdfBytes)
      } catch (pdfError) {
        console.error("PDF generation failed", pdfError)
        pdfDebug = `${pdfError.name}: ${pdfError.message}` // DEBUG: remove once the PDF works
      }

      result = {
        message: "donation complete",
        donated,
        total_Value: roundedTotal,
        not_Donated: malformed,
        document: receiptUrl,
        pdf_error: pdfDebug, // DEBUG: remove once the PDF works
      }
      code = 200
    }
  } catch (error) {
    console.error(error)
    //anything unexpected is a generic rejection
    const known = ["missing fields", "no items", "invalid destination", "Donation rejected"]
    result = { error: known.includes(error.message) ? error.message : "Donation rejected" }
    code = 400
  }

  return {
    statusCode: code,
    headers: { "Access-Control-Allow-Origin": "*" },
    body: JSON.stringify(result),
  }
}