# ClinicDesk Pro

An offline-first, bilingual (English and Arabic, right to left) clinic management app. It is the second generation of [ClinicDesk](https://github.com/DrrNadaGamal/clinicdesk) and folds in the patient self-booking idea from [NG Clinic Studio](https://github.com/DrrNadaGamal/ng-clinic-studio).

**Live demo:** https://clinicdesk-pro.vercel.app  (pick a team member to sign in, no password; data is synthetic and stays in your browser)

![Dashboard](docs/dashboard.png)

## What it does

| Area | What you get |
|---|---|
| **Patient self-booking** | A public mobile-first page (`#/book`): pick a doctor, service, day and a free slot, enter name and phone, get a reference number. The request lands in the clinic's "Online booking requests"; staff confirm or decline. Booked slots disappear for everyone. Patients can check their booking status with reference and phone. |
| **Appointments** | Day board per doctor, status flow (scheduled, waiting, with doctor, completed, no-show, cancelled), queue numbers, conflict-proof slots. |
| **Waiting-room screen** | `#/queue`: a TV view with "now serving" and the waiting numbers per doctor, updating live across tabs. Names are shortened. |
| **Messages** | Confirmation, reminder and "could not confirm" texts in Arabic or English. One click opens WhatsApp, SMS or copy with the text filled in. A log keeps what was prepared. |
| **Patient file** | Visit timeline with diagnosis and notes, weight and height growth charts, allergies with a drug-allergy warning when prescribing. |
| **Diagnosis groups** | Patients are grouped automatically by the diagnosis written on each visit (spelling- and case-insensitive). Open a group to see its patients with phone, visit count and last visit; patient search also matches diagnoses. |
| **Measurement trends** | Any numeric measurement recorded on a visit (blood pressure, blood sugar, visual acuity…) becomes a trend chart in the patient's Trends tab, with latest and first values. Weight and height are included. |
| **Vascular & cath** | Inside the same patient file: an interactive arterial map (15 segments, click a vessel to mark normal, mild/severe stenosis, occlusion, bypass or stent, with a note and change history), a procedures list (type, date, vessel, side, access site, contrast volume, anticoagulation, outcome), and vascular visit fields (doppler ABI right/left, creatinine, eGFR) whose values also flow into the Trends charts. Additive to the dental record, same design. |
| **Photos and X-rays** | Upload images or PDFs to a patient's file (resized, stored locally). Viewer with brightness, contrast, invert and zoom. |
| **Dental chart** | Interactive 32-tooth chart (FDI numbering): healthy, cavity, filling, crown, root canal, implant, missing, a note per tooth and a change history. |
| **Branded prescription** | Clinic letterhead, doctor, patient, allergy line, medicines, advice, signature box. Print or save as PDF, in Arabic or English. |
| **Accounts** | Invoices with 14% VAT, partial payments, **installment plans** with due dates and overdue tracking, expenses by category, **profit report** (3/6/12 months), payments by method, CSV export. |
| **Roles and permissions** | Owner, doctor, receptionist, accountant. An editable permission matrix; the receptionist cannot open medical notes, the accountant cannot see patient medical data. |
| **Recycle bin and activity log** | Deletes are soft (patients, visits, invoices, expenses, files, appointments) and can be restored. Every action is logged with who and when. |
| **Offline** | A service worker caches the whole app. After the first load it opens and works with no connection; data is saved on the device. It can be installed from the browser menu. |

| Arterial map | Dental chart | Photos and X-rays | Profit report |
|---|---|---|---|
| ![Vascular](docs/vascular.png) | ![Dental](docs/dental.png) | ![Files](docs/xrays.png) | ![Profit](docs/profit.png) |

| Prescription | Arabic (RTL) | Phone booking |
|---|---|---|
| ![Rx](docs/prescription.png) | ![Arabic](docs/dashboard-ar.png) | ![Booking](docs/booking-mobile.png) |

More captures are in [`docs/`](docs): appointments board, installments, team permissions, waiting-room screen, X-ray viewer, offline mode.

## How it is built

React 18 + Vite, no UI library, hand-written SVG charts and dental chart. All data lives in the browser's IndexedDB behind a tiny store with a permission check on writes; a `BroadcastChannel` keeps other open tabs in sync (this is how the waiting-room screen updates). A service worker with a build-time precache manifest provides offline use. The interface is translated through a plain dictionary with `dir="rtl"` switching.

```bash
npm install
npm run dev        # http://localhost:5173
npm run build && npm run preview
npm test           # 9 unit tests: invoice maths, installments, slot rules, messages, diagnosis groups, trends
```

Verified in a real browser (headless Chrome): online booking blocks the taken slot, staff confirm opens a prefilled WhatsApp link, installment payment, file upload and viewer, soft delete and restore, role restrictions, and creating an expense with the network switched off.

## Honest limits (read before calling it a product)

- **Single browser, not a shared system.** Data lives in the browser it was entered in. The patient booking page and the clinic app only meet when opened in the same browser. A real clinic needs a server and database so a patient's phone and the reception PC share data. This demo cannot do that.
- **Permissions are not security.** Roles are enforced inside the app. Anyone who can open the browser tools can bypass them. Real sign-in and server-side checks are required before real patient data goes in. The demo has no passwords.
- **Messages are semi-automatic.** The app prepares the text and opens WhatsApp or SMS for a person to press send. Sending by itself (reminders the night before) needs a WhatsApp Business API or SMS gateway account and a server.
- **No real patient data.** Everything is synthetic, including the X-ray images, which are drawn by code. No security or privacy audit has been done.
- Not built: multi-branch support, recurring appointments, insurance claims, e-prescription integration, lab integration, patient login, online payment, DICOM X-ray files, automatic backups to the cloud (there is a manual JSON export).
- Offline caveat: the first visit needs internet to download the app.

## Compared with the ads that inspired it

ClinicDesk Pro covers the headline features of ClinicFlow Hub (patient self-booking), Ayadty (child file with visits, branded prescription, queue) and Molarix (teeth chart, photos and X-rays, expenses, installments, profit, permissions, recycle bin, activity log, offline). Version 2.1 adds two ideas seen in Tabib Record's public materials: automatic patient groups by diagnosis and per-visit measurement trend charts (their AI paper-record scanning is not built; entry here is manual). Those are commercial products with accounts, hosting, support and real notifications; this is a demonstration build.

## License

MIT
