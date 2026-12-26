# Smart Buy Store — Google Sheets & Apps Script Setup Guide

Follow these plain-language steps to connect your permanent **Google Sheets** database, **Google Drive** image storage, and **Google Apps Script (`Code.gs`)** backend to **Smart Buy Store**.

---

## Step 1: Create a Google Sheet
1. Open [https://sheets.google.com](https://sheets.google.com) in your browser and sign in with your Google account.
2. Click **Blank spreadsheet**.
3. Rename the spreadsheet at the top-left to **Smart Buy Store Database**.
4. Look at your browser address bar. The URL looks like:
   `https://docs.google.com/spreadsheets/d/1AbCDefGhIjKlMnOpQrStUvWxYz1234567890/edit`
   Copy the long ID between `/d/` and `/edit` — that is your **Google Sheet ID**.

---

## Step 2: Create the `Products` and `Categories` Sheets
1. At the bottom of the spreadsheet, double-click **Sheet1** and rename it to **`Products`** (exact capitalization).
2. Click the **`+`** button at the bottom-left to add a second tab and name it **`Categories`** (exact capitalization).
3. You do not even need to type the column headers manually — `Code.gs` automatically creates and formats all 15 `Products` columns (`product_id`, `title`, `description`, `image_url`, `current_price`, `original_price`, `discount`, `category`, `rating`, `sold_count`, `affiliate_url`, `featured`, `status`, `created_at`, `images_json`) and 5 `Categories` columns (`category_id`, `name`, `slug`, `description`, `created_at`). If your sheet already has 14 columns, the updated `Code.gs` automatically appends `images_json` as column 15.

---

## Step 3: Open Extensions -> Apps Script
1. Inside your Google Sheet top menu, click **Extensions** -> **Apps Script**.
2. A new Apps Script editor tab will open showing a file named `Code.gs` with a starter `myFunction()`.

---

## Step 4: Paste the Complete `Code.gs` Code
1. Select everything inside the Apps Script editor (`Ctrl+A` / `Cmd+A`) and delete it.
2. Open the `/Code.gs` file in this project (or click **API Setup -> Copy Complete Code.gs** in the website).
3. Paste the entire `Code.gs` code into the Apps Script editor.
4. Press `Ctrl+S` (or `Cmd+S`) to save.

---

## Step 5: Configure the Google Sheet ID
1. Near the top of `Code.gs`, find `var CONFIG = {`.
2. Paste your Google Sheet ID into `SPREADSHEET_ID: 'YOUR_SHEET_ID_HERE'` (or leave it as `''` since you opened Apps Script directly from your Sheet).
3. Press `Ctrl+S` to save.

---

## Step 6: Configure Image Upload Storage (Google Drive)
- By default, `DRIVE_FOLDER_ID` in `Code.gs` is `''`.
- When you upload your first product image from the Admin Panel, `Code.gs` automatically creates a folder named **`SmartBuyStore_ProductImages`** in your Google Drive, configures public read-only link permissions (`Anyone with the link -> Viewer`), and saves the permanent `https://lh3.googleusercontent.com/d/...` image URL into Google Sheets.
- (Optional) If you want images stored in a specific existing Drive folder, open that folder in Drive, copy its ID from the URL, and paste it into `CONFIG.DRIVE_FOLDER_ID`.
- (Optional) Click the function dropdown in the Apps Script toolbar, select **`setupDatabase`**, and click **Run** once to initialize both sheet tabs and the Drive folder immediately (approve the permission prompt when asked).

---

## Step 7: Configure Admin Password Securely
1. In the left sidebar of the Apps Script editor, click the **Gear icon (Project Settings)**.
2. Scroll down to **Script Properties** and click **Add script property**.
3. Set:
   - **Property**: `ADMIN_PASSWORD`
   - **Value**: Enter a strong password you will use to sign in to the website's Admin Panel.
4. Click **Save script properties**.

---

## Step 8: Deploy Apps Script as a Web App
1. Click the blue **Deploy** button in the top-right corner of Apps Script.
2. Click **New deployment**.
3. Click the **Gear icon** next to **Select type** and choose **Web app**.

---

## Step 9: Deployment Settings to Select
Fill in the deployment form with these exact settings:
- **Description**: `Smart Buy Store API v1`
- **Execute as**: **Me** (your Google account)
- **Who has access**: **Anyone** *(Required so public visitors can load products without needing a Google login, while admin actions stay protected by your `ADMIN_PASSWORD`)*

Click **Deploy**, then click **Authorize access** and allow Google Sheets & Google Drive permissions for your script.

---

## Step 10: Copy the Web App URL
1. Once deployed, Google Apps Script displays a **Web app URL** ending in `/exec` (for example: `https://script.google.com/macros/s/AKfycb.../exec`).
2. Click **Copy**.

---

## Step 11: Connect the Web App URL Permanently (So Visitors Never Have to Connect Anything)
Choose **one** of these two ways so every visitor immediately sees your saved products:

1. **In Netlify Environment Variables (Recommended):**
   - Go to your Netlify site → **Site configuration** → **Environment variables** → **Add a variable**.
   - **Key**: `VITE_APPS_SCRIPT_URL`
   - **Value**: Paste your Google Apps Script `/exec` URL.
   - Trigger a new deploy (**Deploys → Trigger deploy → Deploy site**).
2. **Or directly in `/src/config/apiConfig.ts`:**
   - Open `/src/config/apiConfig.ts` and paste your `/exec` URL inside `APPS_SCRIPT_URL`:
     ```ts
     export const API_CONFIG = {
       APPS_SCRIPT_URL: (import.meta.env.VITE_APPS_SCRIPT_URL as string | undefined)?.trim() || 'https://script.google.com/macros/s/YOUR_DEPLOYMENT_ID/exec',
       REQUEST_TIMEOUT_MS: 30000,
     };
     ```

---

## Deploying to Netlify
`netlify.toml` is already configured in the project (`npm run build` → `dist/`).
1. Push your project to GitHub (or connect your GitHub repo in [app.netlify.com](https://app.netlify.com) → **Add new site → Import an existing project**).
2. Confirm build settings (auto-detected from `netlify.toml`):
   - **Build command:** `npm run build`
   - **Publish directory:** `dist`
3. Add `VITE_APPS_SCRIPT_URL` under **Environment variables** (unless already pasted in `src/config/apiConfig.ts`).
4. Click **Deploy site**.

---

## Updating an Existing Apps Script Deployment (Required for 1–5 Product Images)
If you already deployed an earlier version of `Code.gs`, update it without changing your `/exec` URL:
1. Open your Google Sheet → **Extensions → Apps Script**, replace all code in `Code.gs` with the latest `/Code.gs` from this project, and press `Ctrl+S` / `Cmd+S`.
2. Click **Deploy → Manage deployments → Edit (pencil icon)**.
3. Under **Version**, select **New version**, then click **Deploy**. (Your `/exec` URL stays the same.)

---

## Step 12: Testing Product Upload, Editing, Deletion & Multi-Image Upload
1. **Open Admin Panel**: Scroll to the very bottom-right of the landing page footer and click **Admin**. Sign in with your `ADMIN_PASSWORD`.
2. **Create a Category**: Open the **Categories** tab, add a category (e.g., `Electronics`), click **Save Category**, and verify a new row appears in your Google Sheet's `Categories` tab.
3. **Add a Product & Upload 1–5 Images**: Switch to the **Products** tab, click **Add Product**, select 1 to 5 product photos (JPEG/PNG/WebP), reorder them or pick the **Main** cover image, and confirm the permanent Drive previews load. Fill in title, description, current price, original price, discount, category, rating, sold count, affiliate URL, set visibility to **Published**, and click **Publish / Save Product**.
4. **Verify Public Landing Page & Product Page**: Close the Admin Panel and refresh the browser (`F5` / `Cmd+R`). Your product appears immediately with its primary image and **Buy Now** button. Clicking **Buy Now** (or the image/title) opens the dedicated **Product Page** showing all uploaded photos (1–5), full description, the **Click & Buy** affiliate button, and **You May Also Like** (strictly same-category products only).
5. **Verify Editing & Deletion**: Re-open Admin, edit the product price/images or toggle **Unpublished**, refresh the landing page to confirm the update, and test **Delete** to confirm the row is removed from Google Sheets and disappears from the public store.
