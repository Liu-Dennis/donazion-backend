import mysql, { Pool } from "mysql2"
import { queryObjects } from "v8";

const pool: Pool = mysql.createPool({
  host: process.env.RDS_HOST!,
  user: process.env.RDS_USER!,
  password: process.env.RDS_PASSWORD!,
  database: process.env.RDS_DATABASE!,
})


interface donationCenterInfo {
    dc_name: string;
    dc_id: string;
    dc_address: string;
    dc_city: string;
    dc_state: string
    dc_zipcode: number;
    dc_latitude: number;
    dc_longitude: number;
}

export const handler = async (event: any): Promise<donationCenterInfo[] | any | undefined> => {
    let code
    let results

    try {
        const offset: number = JSON.parse(event.body).offset
        const displayCount: number = JSON.parse(event.body).displayCount

        const getDonationCenterInfo = () => {
            return new Promise ((resolve, reject) => {
                const selectQuery = "SELECT DonationCenter.dc_name as dc_name, DonationCenter.dc_id as dc_id, DonationCenter.dc_address as dc_address, DonationCenter.dc_city as dc_city, DonationCenter.dc_state as dc_state, DonationCenter.dc_zipcode as dc_zipcode, DonationCenter.dc_latitude as dc_latitude, DonationCenter.dc_longitude as dc_longitude " +
                "FROM DonationCenter " + 
                "LIMIT ? " +
                "OFFSET ?;"
                pool.query(selectQuery, [displayCount, offset], (error, queryResults) => {
                    if (error) return reject(error)
                    if(Array.isArray(queryResults) && queryResults.length >= 1){
                        return resolve(queryResults || [])
                    } else {
                        return resolve([])
                    }
                }) 
            })
        }

        const donationCenterInformation = await getDonationCenterInfo() as donationCenterInfo[]
        results = {
            dcInfo: donationCenterInformation
        }
        code = 200
    } catch (error) {
        results = error instanceof Error ? error.message : "an unexpected error has occurred"
        code = 400
    }

    const response = {
        statusCode: code,
        headers: {
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Headers": "Content-Type",
            "Access-Control-Allow-Methods": "OPTIONS,POST"
        },
        body: JSON.stringify(results)
    }

    return response
}