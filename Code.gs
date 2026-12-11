/** SPS SALES | Google Apps Script Web App
 * Database: Google Sheets. Roles: STAFF (record sales), MANAGER (reports + settings).
 * Run setupSpsSales() once from the script editor.
 */
const CFG = {
  SPREADSHEET_ID: 'ใส่_SPREADSHEET_ID_ที่นี่',
  TIMEZONE: 'Asia/Bangkok',
  SHEETS: { SALES:'SALES', PRODUCTS:'PRODUCTS', TARGET:'TARGET', USERS:'USERS', SETTINGS:'SETTINGS', AUDIT:'AUDIT' }
};

function doGet() {
  const t = HtmlService.createTemplateFromFile('Index');
  return t.evaluate().setTitle('SPS SALES | ระบบยอดขายรายวัน')
    .addMetaTag('viewport','width=device-width, initial-scale=1');
}
function include(name) { return HtmlService.createHtmlOutputFromFile(name).getContent(); }

function db_() {
  if (!CFG.SPREADSHEET_ID || CFG.SPREADSHEET_ID.indexOf('ใส่_') === 0)
    throw new Error('กรุณากำหนด SPREADSHEET_ID ใน Code.gs ก่อน');
  return SpreadsheetApp.openById(CFG.SPREADSHEET_ID);
}
function setupSpsSales() {
  const ss = db_();
  const defs = {
    SALES: [['SaleID','SaleDate','ProductID','ProductName','Qty','UnitPrice','SalesAmount','Commission','Note','CreatedBy','CreatedAt','UpdatedAt']],
    PRODUCTS: [['ProductID','ProductName','Category','UnitPrice','CommissionType','CommissionValue','Active']],
    TARGET: [['Month','SalesTarget','ASeriesTarget']],
    USERS: [['Email','Name','Role','Active']],
    SETTINGS: [['Key','Value']],
    AUDIT: [['Timestamp','Email','Action','RecordID','Details']]
  };
  Object.keys(defs).forEach(k=>{
    let sh=ss.getSheetByName(CFG.SHEETS[k]);
    if(!sh) sh=ss.insertSheet(CFG.SHEETS[k]);
    if(sh.getLastRow()===0) sh.getRange(1,1,1,defs[k][0].length).setValues(defs[k]);
    sh.setFrozenRows(1);
    sh.getRange(1,1,1,defs[k][0].length).setFontWeight('bold').setBackground('#123b70').setFontColor('#ffffff');
  });
  const p=ss.getSheetByName('PRODUCTS');
  if(p.getLastRow()===1) p.getRange(2,1,1,7).setValues([['DEMO-A','ตัวอย่าง Galaxy A Series','A Series',0,'PER_UNIT',0,true]]);
  const s=ss.getSheetByName('SETTINGS');
  if(s.getLastRow()===1) s.getRange(2,1,4,2).setValues([
    ['STORE_NAME','SPS - TG - LOTUS KAMTIENG'],
    ['CURRENCY','THB'],['ALLOW_STAFF_EDIT_OWN','TRUE'],['APP_VERSION','1.0.0']
  ]);
  SpreadsheetApp.flush();
  return 'สร้างโครงสร้างฐานข้อมูลเรียบร้อยแล้ว กรุณาตั้งค่า USERS และ PRODUCTS';
}
function currentUser_() {
  const email=(Session.getActiveUser().getEmail()||'').toLowerCase().trim();
  if(!email) throw new Error('ไม่สามารถอ่านอีเมลผู้ใช้ได้ กรุณาใช้บัญชี Google ที่ได้รับอนุญาต และตรวจสอบการตั้งค่า Deploy');
  const rows=readRows_('USERS');
  const u=rows.find(r=>String(r.Email||'').toLowerCase().trim()===email && truthy_(r.Active));
  if(!u) throw new Error('บัญชีนี้ยังไม่ได้รับอนุญาตให้ใช้ระบบ: '+email);
  const role=String(u.Role||'').toUpperCase();
  if(!['STAFF','MANAGER'].includes(role)) throw new Error('กำหนด Role ได้เฉพาะ STAFF หรือ MANAGER');
  return {email, name:String(u.Name||email), role};
}
function api_bootstrap() {
  const user=currentUser_();
  return {user, storeName:getSetting_('STORE_NAME')||'SPS SALES',
    products:readRows_('PRODUCTS').filter(p=>truthy_(p.Active)).map(p=>({
      id:String(p.ProductID),name:String(p.ProductName),category:String(p.Category||''),
      price:num_(p.UnitPrice),commissionType:String(p.CommissionType||'PER_UNIT'),
      commissionValue:num_(p.CommissionValue)
    }))};
}
function api_saveSale(payload) {
  const user=currentUser_();
  if(!payload || !/^\d{4}-\d{2}-\d{2}$/.test(payload.date||'')) throw new Error('กรุณาเลือกวันที่ขายให้ถูกต้อง');
  const items=Array.isArray(payload.items)?payload.items:[];
  if(!items.length) throw new Error('กรุณาเพิ่มรายการสินค้า');
  const products=readRows_('PRODUCTS');
  const byId={}; products.forEach(p=>byId[String(p.ProductID)]=p);
  const sh=db_().getSheetByName('SALES'), now=new Date();
  const out=[];
  items.forEach(it=>{
    const p=byId[String(it.productId)];
    const qty=Math.floor(Number(it.qty));
    if(!p || !truthy_(p.Active)) throw new Error('พบสินค้าที่ไม่มีอยู่หรือปิดใช้งาน');
    if(!Number.isFinite(qty)||qty<1||qty>999) throw new Error('จำนวนเครื่องต้องอยู่ระหว่าง 1–999');
    const price=Number(it.unitPrice);
    if(!Number.isFinite(price)||price<0||price>10000000) throw new Error('ราคาขายไม่ถูกต้อง');
    const amount=round2_(price*qty);
    const ctype=String(p.CommissionType||'PER_UNIT').toUpperCase();
    const cval=num_(p.CommissionValue);
    const commission=round2_(ctype==='PERCENT'?amount*cval/100:cval*qty);
    out.push([Utilities.getUuid(),payload.date,String(p.ProductID),String(p.ProductName),qty,price,amount,commission,String(payload.note||'').slice(0,500),user.email,now,now]);
  });
  sh.getRange(sh.getLastRow()+1,1,out.length,out[0].length).setValues(out);
  audit_(user,'CREATE_SALE',out.map(r=>r[0]).join(','),'rows='+out.length);
  return {success:true,count:out.length,total:round2_(out.reduce((a,r)=>a+r[6],0))};
}
function api_getSales(filters) {
  const user=currentUser_(), f=filters||{};
  const start=f.start||Utilities.formatDate(new Date(),CFG.TIMEZONE,'yyyy-MM-01');
  const end=f.end||Utilities.formatDate(new Date(),CFG.TIMEZONE,'yyyy-MM-dd');
  let rows=readRows_('SALES').filter(r=>{
    const d=dateString_(r.SaleDate);
    return d>=start && d<=end && (user.role==='MANAGER'||String(r.CreatedBy).toLowerCase()===user.email);
  });
  if(f.productId) rows=rows.filter(r=>String(r.ProductID)===String(f.productId));
  return rows.map(r=>({
    id:String(r.SaleID),date:dateString_(r.SaleDate),productId:String(r.ProductID),
    product:String(r.ProductName),qty:num_(r.Qty),price:num_(r.UnitPrice),
    amount:num_(r.SalesAmount),commission:num_(r.Commission),note:String(r.Note||''),
    createdBy:String(r.CreatedBy||'')
  })).sort((a,b)=>b.date.localeCompare(a.date));
}
function api_deleteSale(id) {
  const user=currentUser_(); const sh=db_().getSheetByName('SALES');
  const data=sh.getDataRange().getValues(); const h=data[0];
  const idCol=h.indexOf('SaleID'), ownerCol=h.indexOf('CreatedBy');
  for(let i=1;i<data.length;i++) if(String(data[i][idCol])===String(id)){
    if(user.role!=='MANAGER' && String(data[i][ownerCol]).toLowerCase()!==user.email)
      throw new Error('คุณไม่มีสิทธิ์ลบรายการนี้');
    sh.deleteRow(i+1); audit_(user,'DELETE_SALE',id,''); return {success:true};
  }
  throw new Error('ไม่พบรายการที่ต้องการลบ');
}
function api_getReport(month) {
  const user=currentUser_(); if(user.role!=='MANAGER') throw new Error('เฉพาะผู้จัดการเท่านั้น');
  if(!/^\d{4}-\d{2}$/.test(month||'')) throw new Error('รูปแบบเดือนต้องเป็น YYYY-MM');
  const sales=api_getSales({start:month+'-01',end:month+'-31'});
  const target=readRows_('TARGET').find(r=>String(r.Month)===month)||{};
  const total=sales.reduce((a,r)=>a+r.amount,0), qty=sales.reduce((a,r)=>a+r.qty,0);
  const commission=sales.reduce((a,r)=>a+r.commission,0);
  const aQty=sales.filter(r=>/a\s*series/i.test(productCategory_(r.productId))).reduce((a,r)=>a+r.qty,0);
  const byProduct={}; const byDay={};
  sales.forEach(r=>{
    if(!byProduct[r.product]) byProduct[r.product]={product:r.product,qty:0,amount:0,commission:0};
    byProduct[r.product].qty+=r.qty; byProduct[r.product].amount+=r.amount; byProduct[r.product].commission+=r.commission;
    if(!byDay[r.date]) byDay[r.date]={date:r.date,qty:0,amount:0};
    byDay[r.date].qty+=r.qty; byDay[r.date].amount+=r.amount;
  });
  return {month,total,qty,commission,count:sales.length,aQty,
    salesTarget:num_(target.SalesTarget),aTarget:num_(target.ASeriesTarget),
    byProduct:Object.values(byProduct).sort((a,b)=>b.amount-a.amount),
    byDay:Object.values(byDay).sort((a,b)=>a.date.localeCompare(b.date)),sales};
}
function productCategory_(id) {
  const p=readRows_('PRODUCTS').find(x=>String(x.ProductID)===String(id));
  return p?String(p.Category||''):'';
}
function api_saveTarget(payload) {
  const user=currentUser_(); if(user.role!=='MANAGER') throw new Error('เฉพาะผู้จัดการเท่านั้น');
  const month=String(payload.month||'');
  if(!/^\d{4}-\d{2}$/.test(month)) throw new Error('เดือนที่ระบุไม่ถูกต้อง');
  const salesTarget=num_(payload.salesTarget), aTarget=num_(payload.aTarget);
  if(salesTarget<0||aTarget<0) throw new Error('เป้าหมายต้องไม่ติดลบ');
  const sh=db_().getSheetByName('TARGET'), values=sh.getDataRange().getValues(), h=values[0];
  let row=values.findIndex((r,i)=>i>0&&String(r[h.indexOf('Month')])===month);
  const record=[month,salesTarget,aTarget];
  if(row<0) sh.appendRow(record); else sh.getRange(row+1,1,1,3).setValues([record]);
  audit_(user,'SAVE_TARGET',month,JSON.stringify(record)); return {success:true};
}
function api_exportCsv(month) {
  const user=currentUser_(); if(user.role!=='MANAGER') throw new Error('เฉพาะผู้จัดการเท่านั้น');
  const rows=api_getSales({start:month+'-01',end:month+'-31'});
  const header=['วันที่','รุ่นสินค้า','จำนวน','ราคาต่อเครื่อง','ยอดขาย','ค่าคอมมิชชัน','หมายเหตุ','ผู้บันทึก'];
  const data=rows.map(r=>[r.date,r.product,r.qty,r.price,r.amount,r.commission,r.note,r.createdBy]);
  const csv='\uFEFF'+[header,...data].map(row=>row.map(v=>'"'+String(v??'').replace(/"/g,'""')+'"').join(',')).join('\r\n');
  return {filename:'SPS_SALES_'+month+'.csv',content:csv};
}
function readRows_(sheetName) {
  const sh=db_().getSheetByName(sheetName); if(!sh) throw new Error('ไม่พบชีต '+sheetName);
  const v=sh.getDataRange().getValues(); if(v.length<2) return [];
  const headers=v[0].map(String);
  return v.slice(1).filter(r=>r.some(x=>x!==''&&x!==null)).map(r=>{
    const o={}; headers.forEach((h,i)=>o[h]=r[i]); return o;
  });
}
function getSetting_(key) { const x=readRows_('SETTINGS').find(r=>String(r.Key)===key); return x?String(x.Value):''; }
function audit_(u,action,id,details) { db_().getSheetByName('AUDIT').appendRow([new Date(),u.email,action,id,details]); }
function num_(v) { const n=Number(v); return Number.isFinite(n)?n:0; }
function round2_(n) { return Math.round((n+Number.EPSILON)*100)/100; }
function truthy_(v) { return v===true || String(v).toUpperCase()==='TRUE' || String(v)==='1'; }
function dateString_(v) {
  if(v instanceof Date) return Utilities.formatDate(v,CFG.TIMEZONE,'yyyy-MM-dd');
  return String(v||'').slice(0,10);
}
