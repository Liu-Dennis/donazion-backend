import mysql, { Pool } from "mysql2"
import { queryObjects } from "v8";

const pool: Pool = mysql.createPool({
  host: process.env.RDS_HOST!,
  user: process.env.RDS_USER!,
  password: process.env.RDS_PASSWORD!,
  database: process.env.RDS_DATABASE!,
})


interface donationCenterInfo {
    name: string;
    streetAddress: string;
    city: string;
    state: string
    zipcode: number;
    latitude: number;
    longitude: number;
}

export const handler = async (event: any): Promise<donationCenterInfo[] | any | undefined> => {
    let code
    let results

    try {
        const offset: number = JSON.parse(event.body).offset
        const displayCount: number = JSON.parse(event.body).displayCount

        const getDonationCenterInfo = () => {
            return new Promise ((resolve, reject) => {
                const selectQuery = "SELECT DonationCenter.dc_name as name, DonationCenter.dc_address as streetAddress, DonationCenter.dc_city as city, DonationCenter.dc_state as state, DonationCenter.dc_zipcode as zipcode, DonationCenter.dc_latitude as latitude, DonationCenter.dc_longitude as longitude " +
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