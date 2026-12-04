const {chromium}=require('playwright');
const fs=require('node:fs'),path=require('node:path'),assert=require('node:assert/strict');
const lab=Number(process.env.LAB_NUMBER),base='http://127.0.0.1:'+process.env.PORT,out='results/captures';
fs.mkdirSync(out,{recursive:true});const records=[],tokens=[];
async function save(page,index,title,method,endpoint,response,data,target){
 const displayed=await page.locator('body').innerText();for(const t of tokens)assert.ok(!displayed.includes(t),'Token visible');assert.ok(!displayed.includes(process.env.CAPTURE_PASSWORD));
 const file='lab'+lab+'-'+String(index).padStart(2,'0')+'.jpg';await (target||page).screenshot({path:path.join(out,file),type:'jpeg',quality:80,...(target?{}:{fullPage:true})});
 records.push({file,title,method,endpoint,status:response.status(),response:data?.token?{role:data.role,token_received:true}:data,captured_at:new Date().toISOString(),commit:process.env.GITHUB_SHA,environment:'Node.js, Express et MySQL 8.4 sur GitHub Actions, navigateur Chromium'});
 fs.writeFileSync(path.join(out,'provenance.json'),JSON.stringify(records,null,2));console.log(file+' — HTTP '+response.status());
}
async function lab6(browser){
 let productId,categoryId;
 const product={name:'Casque de capture',price:59.99,category_id:1};
 const cases=[
 ['get','/api/products',200,'Liste des produits MySQL'],
 ['post','/api/products',201,'Création d’un produit',product],
 ['put','/api/products/{id}',200,'Modification du produit',{...product,price:79.95},()=>productId],
 ['post','/api/products',400,'Validation des données invalides',{name:'',price:-1}],
 ['post','/api/products/with-category',201,'Transaction catégorie et produit',{name:'Produit transactionnel de capture',price:99.99,categoryName:'Audio de capture'}],
 ['get','/api/products/search',200,'Recherche et pagination',null,null,{name:'Casque de capture',limit:'1',page:'1'}],
 ['delete','/api/categories/{id}',409,'Suppression d’une catégorie utilisée refusée',null,()=>categoryId],
 ['delete','/api/products/{id}',204,'Suppression sans contenu',null,()=>productId]
 ];
 for(const [i,c] of cases.entries()){
  const [method,route,expected,title,body,id,query]=c,endpoint=route.replace('{id}',id?id():'');
  const page=await browser.newPage({viewport:{width:1440,height:1080}});await page.goto(base+'/api-docs/');
  const block=page.locator('.opblock-'+method).filter({has:page.locator('.opblock-summary-path[data-path="'+route+'"]')}).first();await block.waitFor({timeout:60000});await block.locator('.opblock-summary').click();await block.getByRole('button',{name:'Try it out',exact:true}).click();
  if(id)await block.locator('.parameters-container input').first().fill(String(id()));
  if(query){for(const input of await block.locator('.parameters-container input').all())await input.fill('');for(const [name,value]of Object.entries(query))await block.getByPlaceholder(name,{exact:true}).fill(value);}
  if(body)await block.locator('textarea').first().fill(JSON.stringify(body,null,2));
  const pending=page.waitForResponse(r=>new URL(r.url()).pathname===endpoint&&r.request().method()===method.toUpperCase());await block.getByRole('button',{name:'Execute',exact:true}).click();const r=await pending;assert.equal(r.status(),expected,title);const raw=await r.text();const data=raw?JSON.parse(raw):null;
  if(i===1){productId=data.id;assert.ok(productId);}
  if(i===4){categoryId=data.category_id;assert.ok(categoryId);}
  if(i===5){assert.equal(data.total,1);assert.equal(data.data[0].id,productId);}
  await block.locator('.live-responses-table').waitFor();await save(page,i+1,title,method.toUpperCase(),endpoint,r,data,block);await page.close();
 }
}
async function lab7(browser){
 const page=await browser.newPage({viewport:{width:1440,height:1080}});await page.goto(base+'/demo');
 await page.locator('#username').fill('capture7');await page.locator('#email').fill('capture7@example.test');await page.locator('#password').fill(process.env.CAPTURE_PASSWORD);
 let userId;const pool=require('../src/config/db');
 const cases=[['me','GET','/api/auth/me',401,'Profil sans token refusé'],['register','POST','/api/auth/register',201,'Inscription avec rôle USER'],['login','POST','/api/auth/login',200,'Connexion et JWT masqué'],['me','GET','/api/auth/me',200,'Profil USER authentifié'],['create','POST','/api/products',403,'Création refusée au rôle USER'],['refresh','POST','/api/auth/refresh',200,'Renouvellement du JWT'],['login','POST','/api/auth/login',200,'Connexion après promotion ADMIN de démonstration'],['create','POST','/api/products',201,'Création autorisée au rôle ADMIN']];
 try{for(const [i,c]of cases.entries()){
  const [button,method,endpoint,status,title]=c;if(i===6)await pool.execute("UPDATE users SET role='ADMIN' WHERE id=?",[userId]);
  const pending=page.waitForResponse(r=>new URL(r.url()).pathname===endpoint&&r.request().method()===method);await page.locator('#'+button).click();const r=await pending;assert.equal(r.status(),status,title);const data=await r.json();if(data.token)tokens.push(data.token);if(i===1)userId=data.id;if(i===6)assert.equal(data.role,'ADMIN');
  await page.locator('#status').getByText('HTTP '+status,{exact:false}).waitFor();await page.waitForTimeout(150);await save(page,i+1,title,method,endpoint,r,data);
 }}finally{await pool.end();await page.close();}
}
(async()=>{const browser=await chromium.launch({headless:true});try{if(lab===6)await lab6(browser);else await lab7(browser);}finally{await browser.close();}})().catch(e=>{console.error(e);process.exitCode=1;});
