# 🕵️‍♂️ ภารกิจลับร่วมทริป (Secret Trip Mission)

ตัวกลางรับและสุ่มแจกภารกิจลับสำหรับทริปเที่ยว เล่นออนไลน์พร้อมกันจากมือถือของทุกคนได้ทันที

## จุดเด่น
- **สุ่มไขว้ชิ้นส่วน (Modular Mix):** แยกกรอก `[การกระทำ 2 ข้อ]` + `[เงื่อนไข / จังหวะเวลา 1 ข้อ]` แล้วสุ่มจับคู่ข้ามเจ้าของ โดยไม่ให้ผู้เล่นได้ชิ้นส่วนของตัวเอง เมื่อได้รับแล้วผู้เล่นเลือกทำ Action 1 ข้อจาก 2 ตัวเลือกให้เข้ากับจังหวะได้เอง
- **รหัสเข้าห้อง 4 หลัก:** รหัสห้องสั้น จำง่าย พิมพ์เข้าห้องได้เร็ว
- **ภารกิจจากเพื่อน 100%:** ใช้เฉพาะการกระทำและเงื่อนไขที่คนในทริปเขียนเข้ามาจริง ไม่มีภารกิจปลอมจากระบบมาปนให้เสียสมดุล
- **ความลับ 100%:** หน้าหลักของห้องแสดงเฉพาะสถานะว่าใครส่งแล้วหรือทำสำเร็จแล้ว ไม่มีใคร (รวมถึงหัวหน้าห้อง) แอบดูภารกิจคนอื่นได้จนกว่าจะกด **เฉลยหลังจบทริป**
- **PIN ส่วนตัว:** ผู้เล่นแต่ละคนตั้ง PIN 4–6 หลัก กันเพื่อนแอบกดเปิดดู หรือเข้าจากมือถือเครื่องอื่นได้

---

## วิธีรันในเครื่อง
ต้องมี Node.js เวอร์ชัน 20 ขึ้นไป

```bash
node src/server.js
```
*(หรือ `npm.cmd start` บน Windows PowerShell)*

จากนั้นเปิดเบราว์เซอร์ไปที่ `http://localhost:3000`

## วิธีรันทดสอบ
```bash
node --test tests/shuffle.test.js tests/api.test.js
```

---

## วิธีอัปขึ้น GitHub Repo แล้วเปิดใช้ออนไลน์ฟรี

### ขั้นตอนที่ 1: นำไฟล์ขึ้น GitHub
1. เข้า [GitHub](https://github.com) แล้วกด **New repository** (ตั้งชื่อ เช่น `secret-trip-mission`)
2. อัปโหลดไฟล์ในโฟลเดอร์นี้ขึ้น Repo:
   - **วิธีง่าย (ไม่ต้องลง Git):** กด **uploading an existing file** บนหน้า GitHub แล้วลากไฟล์และโฟลเดอร์ทั้งหมด (`package.json`, `render.yaml`, `Dockerfile`, `.gitignore`, `README.md`, `src/`, `public/`, `tests/`) ยกเว้นโฟลเดอร์ `data/` ขึ้นไป แล้วกด **Commit changes**
   - **วิธีใช้ Git CLI:** ติดตั้ง Git แล้วรันในโฟลเดอร์โปรเจกต์:
     ```bash
     git init
     git add .
     git commit -m "Initial commit: secret trip mission app"
     git branch -M main
     git remote add origin https://github.com/<username>/<repo>.git
     git push -u origin main
     ```

### ขั้นตอนที่ 2: Deploy ออนไลน์
- **Render (ใช้ไฟล์ `render.yaml` ที่เตรียมไว้ให้แล้ว):**
  1. เข้า [Render](https://render.com) -> **New +** -> **Blueprint** (หรือ **Web Service**)
  2. เลือก Repo `secret-trip-mission` ของคุณ (ถ้าเลือก Web Service ตั้ง Build Command ว่างไว้, Start Command เป็น `npm start`)
  3. กด Deploy แล้วจะได้ลิงก์ `https://....onrender.com` ส่งให้เพื่อนเข้าจากมือถือได้เลย
- **Railway / Fly.io (รองรับ Volume เก็บไฟล์ถาวร):**
  - สามารถ Deploy จาก GitHub Repo นี้ได้ทันที (มี `Dockerfile` และรองรับตัวแปร `PORT` กับ `DATA_FILE` เช่น `DATA_FILE=/data/rooms.json` เมื่อต่อ Volume)

> **หมายเหตุสำหรับโฮสต์ฟรีที่ไม่มี Persistent Disk (เช่น Render Free):** หากไม่มีคนเข้าเว็บเกิน ~15 นาที เซิร์ฟเวอร์จะหลับและอาจล้างไฟล์ `data/rooms.json` ชั่วคราว แนะนำให้สร้างห้องและกดสุ่มแจกตอนอยู่รวมกันแล้วแคปหน้าจอภารกิจไว้ หรือผูก Volume (บน Railway/Fly.io) หากต้องการเก็บห้องไว้หลายวันครับ
