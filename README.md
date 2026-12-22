# Course Feedback System Portal

Course Feedback Portal and Analytics Dashboard built with Google Sheets and Google Apps Script.

## Live Links
- **Learner Feedback Portal:** PASTE_WG44_URL_HERE
- **Analytics Dashboard (R1–R6):** PASTE_WG44_URL_HERE?page=dashboard
- **Google Sheet (Viewer):** PASTE_SHEET_LINK_HERE
- **GitHub Repository:** https://github.com/saicharanreddypenubadi/Course_feedback_portal
## Features
- **Automated Import & Cleaning (`Importdata.gs`, `Code.gs`):** Loads `Learners`, `Batches`, `Batch_Modules`, and `Feedback_Responses`; deduplicates keeping the latest response (D1), normalizes emails (D2), fuzzy-matches modules (D3), standardizes day-first dates (D4), and logs invalid rows to `Rejected` (D5–D7).
- **Portal (`Portal.html`):** Registered email lookup, auto-linked batch/course/module/trainer, duplicate-submission prevention, and confirmation screen.
- **Dashboard (`Dashboard.html`):** 6 views (R1 Overview, R2 Batch Comparison, R3 Pending Feedback, R4 Module Across Batches, R5 Trainer Profile, R6 Needs Attention with `Actions` tracking).

## Security
- `DASHBOARD_KEY` is stored in Apps Script **Project Settings → Script Properties** (never committed to GitHub) to protect learner emails and phone numbers in R3.
- Raw `.xlsx` and `.csv` data files are excluded from this repository.
