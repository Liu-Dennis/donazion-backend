import { Pool } from 'mysql2/promise'

export const isOrg = async (id: string, pool: Pool): Promise<boolean> => {
    const [rows] = await pool.query(
      "SELECT * FROM calc.Organization WHERE orgo_user = ?",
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