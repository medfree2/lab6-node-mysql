// Initialisation uniquement de la base jetable du service MySQL de ce workflow.
const mysql=require('mysql2/promise'),fs=require('node:fs');
(async()=>{const c=await mysql.createConnection({host:'127.0.0.1',user:'root',password:process.env.DB_PASSWORD,multipleStatements:true});try{for(const file of ['sql/create_database.sql',...(process.env.LAB_NUMBER==='7'?['sql/create_users.sql']:[]),'sql/seed_data.sql'])await c.query(fs.readFileSync(file,'utf8'));}finally{await c.end();}})().catch(e=>{console.error(e.code||'Échec SQL');process.exitCode=1;});
