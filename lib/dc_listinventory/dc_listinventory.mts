import mysql, { Pool } from "mysql2"

const pool: Pool = mysql.createPool({
  host: process.env.RDS_HOST!,
  user: process.env.RDS_USER!,
  password: process.env.RDS_PASSWORD!,
  database: process.env.RDS_DATABASE!,
})

interface InventoryInfo {
    name: string;
    value: number;
    quantity: number;
    category: string;
}

interface WholeInventory {
    InventoryInfo: InventoryInfo[]
}

export const handler = async (event: any): Promise<InventoryInfo[] | any | undefined> => {
    let code
    let results
    try {
        //defining input variables
        const userId: string = JSON.parse(event.body).userId
        const offset: number = JSON.parse(event.body).offset
        const displayCount: number = JSON.parse(event.body).displayCount

        const getInventoryItemInfo = () => {
            return new Promise ((resolve, reject) => {
                const selectQuery = "SELECT Item.item_name as name, Category.cat_name as category, ItemInstance.inst_value as value, ItemInstance.inst_qty as quantity " +
                "FROM DonationCenter JOIN ItemInstance ON DonationCenter.dc_id = ItemInstance.dc_id JOIN Item ON ItemInstance.item_id = Item.item_id JOIN Category ON Item.cat_id = Category.cat_id " +
                "WHERE DonationCenter.dc_id = ? AND ItemInstance.inst_wishliststatus IS NULL " +
                "GROUP BY Category.cat_id, Category.cat_name " + 
                "LIMIT ? " + 
                "OFFSET ?" 
                pool.query(selectQuery, [userId, displayCount, offset], (error, queryResults) => {
                    if (error) return reject(error)
                    if(Array.isArray(queryResults) && queryResults.length >= 1){
                        return resolve(queryResults || [])
                    } else {
                        return resolve([])
                    }
                })
            })
        }

        const donationCenterInventoryInformation = await getInventoryItemInfo() as InventoryInfo[]
        results = {
            dcInventory: donationCenterInventoryInformation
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
            "Access-Control-Allow-Headers": "Content-Type,Authorization",
            "Access-Control-Allow-Methods": "OPTIONS,POST"
        },
        body: JSON.stringify(results)
    }

    return response
}