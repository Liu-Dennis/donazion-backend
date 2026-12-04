import mysql, { Pool, QueryError } from 'mysql2/promise'

export const isOrg = async (id: string, pool: Pool): Promise<boolean> => {
    const [rows] = await pool.query(
      "SELECT * FROM calc.Organization WHERE orgo_id = ?",
      [id],
    )
    return Array.isArray(rows) && rows.length > 0 ? true : false
}

export const isOnboarded = async (id: string, pool: Pool): Promise<boolean> => {
  const [rows] = await pool.query(
    "SELECT * FROM calc.DonationCenter WHERE dc_id = ?",
    [id],
  )
  return Array.isArray(rows) && rows.length > 0 ? true : false
}

export const pool: Pool = mysql.createPool({
  host: process.env.RDS_HOST!,
  user: process.env.RDS_USER!,
  password: process.env.RDS_PASSWORD!,
  database: process.env.RDS_DATABASE!,
})

export function isQueryError(error: unknown): error is QueryError {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    "errno" in error
  )
}