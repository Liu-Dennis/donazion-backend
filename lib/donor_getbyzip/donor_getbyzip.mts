import mysql, { Pool } from "mysql2"

const pool: Pool = mysql.createPool({
  host: process.env.RDS_HOST!,
  user: process.env.RDS_USER!,
  password: process.env.RDS_PASSWORD!,
  database: process.env.RDS_DATABASE!,
})

type locationInfo = {
    name: string;
    coords: number[];
}

export const handler = async (event: any): Promise<locationInfo[] | any | []> => {
    let code
    let results
    try {
        //console.log(event.body)
        const zip: number = Number(JSON.parse(event.body))
        //console.log(zip)//to be removed
        const getDonationCenterInfo = () => {
            return new Promise ((resolve, reject) => {
                const selectQuery = "SELECT DonationCenter.dc_name as name, JSON_ARRAY(DonationCenter.dc_latitude, DonationCenter.dc_longitude) AS coords " +
                "FROM DonationCenter " + 
                "WHERE DonationCenter.dc_zipcode = ?"
                pool.query(selectQuery, [zip], (error, queryResults) => {
                    //console.log(queryResults)//to be removed
                    if (error) return reject(error)
                    if(Array.isArray(queryResults) && queryResults.length >= 1){
                        return resolve(queryResults || [])
                    } else {
                        return resolve([])
                    }
                }) 
            })
        }

        const donationCenterInformation = await getDonationCenterInfo() as locationInfo[]
        results = {
            donationCenterInformation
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