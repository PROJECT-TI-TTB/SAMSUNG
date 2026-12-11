SPS SALES — ติดตั้ง Google Apps Script

สิ่งที่ต้องมี
- บัญชี Google สำหรับเจ้าของระบบ
- Google Sheets สำหรับฐานข้อมูล
- บัญชี Google ของพนักงาน/ผู้จัดการ 1–3 คน

ติดตั้ง
1) สร้าง Google Sheets ชื่อ SPS SALES DATABASE
2) คัดลอก Spreadsheet ID จาก URL ระหว่าง /d/ และ /edit
3) เปิด Extensions > Apps Script
4) สร้างไฟล์ Code.gs, Index.html, Styles.html, JavaScript.html แล้ววางโค้ดจากไฟล์ชื่อเดียวกัน
5) ใน Code.gs เปลี่ยน CFG.SPREADSHEET_ID เป็น ID ของชีต
6) Save แล้วเลือกฟังก์ชัน setupSpsSales และ Run หนึ่งครั้ง อนุญาตสิทธิ์
7) กลับไป Google Sheets เติมข้อมูล PRODUCTS:
   ProductID ไม่ซ้ำ, ProductName, Category, UnitPrice, CommissionType, CommissionValue, Active
   CommissionType ใช้ PER_UNIT (ค่าคอมต่อเครื่อง) หรือ PERCENT (เปอร์เซ็นต์จากยอดขาย)
   ตัวอย่าง: A17-128 | Galaxy A17 5G 8/128GB | A Series | 10999 | PER_UNIT | 100 | TRUE
   หมายเหตุ: ราคาและค่าคอมด้านบนเป็นเพียงตัวอย่าง ต้องแทนด้วยข้อมูลจริงของร้าน
8) เติม USERS:
   Email | Name | Role | Active
   พนักงานใช้ STAFF, ผู้จัดการใช้ MANAGER, Active ใส่ TRUE
   ตัวอย่าง: staff@gmail.com | พนักงาน 1 | STAFF | TRUE
9) Deploy > New deployment > Web app
   Execute as: Me
   Who has access: เลือกเฉพาะผู้ใช้ที่ได้รับอนุญาต/ภายในโดเมนตามตัวเลือกที่บัญชีมี
10) คัดลอก URL ส่งให้ผู้ใช้งาน

สิทธิ์
- STAFF: บันทึกยอดขาย ดูรายการที่ตนเองบันทึก และลบรายการของตนเอง
- MANAGER: ดูยอดรวมของทุกคน ดูรายงาน ตั้งเป้าหมาย ส่งออก CSV
- ระบบตรวจอีเมล Google กับ USERS ทุกครั้งที่เรียก API

ข้อควรทราบ
- ต้องใช้บัญชี Google ที่ Apps Script อ่านอีเมลได้; บัญชี Gmail ส่วนบุคคลบางการตั้งค่าอาจคืนอีเมลว่างเมื่อ Deploy แบบ execute as me / ผู้ใช้เข้าถึงเว็บแอป
- สำหรับการใช้งานจริงให้ทดสอบด้วยบัญชีพนักงานและผู้จัดการก่อนส่ง URL
- CSV เปิดด้วย Excel ได้ (เลือก UTF-8 หากถาม encoding)
- โค้ดนี้คำนวณค่าคอมตาม PRODUCTS: PER_UNIT = CommissionValue × จำนวน; PERCENT = SalesAmount × CommissionValue ÷ 100
- ยังไม่ได้กำหนดสูตรคอมมิชชันจริงของร้าน จึงตั้งค่าได้ในชีต PRODUCTS แทนการฝังสูตรตายตัว
- สำรอง Google Sheets เป็นประจำ และจำกัดสิทธิ์แชร์ไฟล์ฐานข้อมูลให้เฉพาะผู้ดูแล
- หากแก้โค้ดหลัง Deploy ให้ Deploy > Manage deployments > Edit > New version
