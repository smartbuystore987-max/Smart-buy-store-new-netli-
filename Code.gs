/**
 * ============================================================================
 * SMART BUY STORE — GOOGLE APPS SCRIPT BACKEND (Code.gs)
 * ============================================================================
 * Permanent Database: Google Sheets (Products & Categories tabs)
 * Permanent Image Storage: Google Drive (Public Read-Only Links)
 *
 * SETUP QUICK REFERENCE:
 * 1. Set SPREADSHEET_ID below (or leave blank if this script is bound to your Sheet).
 * 2. Set your Admin Password in Apps Script:
 *    Project Settings (gear icon) -> Script Properties -> Add:
 *    Property: ADMIN_PASSWORD | Value: YourStrongPassword123!
 * 3. Optional: Run `setupDatabase()` once from the editor toolbar to create
 *    and format the Products & Categories tabs and image folder.
 * 4. Deploy -> New deployment -> Web app:
 *    - Execute as: Me
 *    - Who has access: Anyone
 * ============================================================================
 */

var CONFIG = {
  // Paste your Google Sheet ID (found in the Sheet URL between /d/ and /edit).
  // If you opened Apps Script from Extensions -> Apps Script inside your Sheet,
  // you may leave this as '' and it will automatically use that active Sheet.
  SPREADSHEET_ID: '',

  // Sheet tab names
  PRODUCTS_SHEET_NAME: 'Products',
  CATEGORIES_SHEET_NAME: 'Categories',

  // Optional: Paste a specific Google Drive Folder ID for uploaded product images.
  // Leave blank ('') to automatically create and use "SmartBuyStore_ProductImages".
  DRIVE_FOLDER_ID: '',
  DRIVE_FOLDER_NAME: 'SmartBuyStore_ProductImages',

  // Script Property key where your Admin Password is stored securely.
  ADMIN_PASSWORD_PROPERTY_KEY: 'ADMIN_PASSWORD',

  // Optional fallback password inside script ONLY if you cannot access Script Properties.
  // Recommended: leave this empty '' and set ADMIN_PASSWORD in Project Settings -> Script Properties.
  FALLBACK_ADMIN_PASSWORD: ''
};

var PRODUCT_HEADERS = [
  'product_id',
  'title',
  'description',
  'image_url',
  'current_price',
  'original_price',
  'discount',
  'category',
  'rating',
  'sold_count',
  'affiliate_url',
  'featured',
  'status',
  'created_at',
  'images_json'
];

var MAX_PRODUCT_IMAGES = 5;

var CATEGORY_HEADERS = [
  'category_id',
  'name',
  'slug',
  'description',
  'created_at'
];

var ALLOWED_IMAGE_MIME_TYPES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif'
];

/* ============================================================================
 * ONE-TIME SETUP & ADMIN PASSWORD HELPERS (Run inside Apps Script Editor)
 * ============================================================================ */

/**
 * Optional: Run this function once in the Apps Script Editor to verify
 * your Spreadsheet connection, create Products & Categories tabs with headers,
 * and initialize the Google Drive image storage folder.
 */
function setupDatabase() {
  var ss = getSpreadsheet_();
  var productsSheet = getOrCreateSheet_(ss, CONFIG.PRODUCTS_SHEET_NAME, PRODUCT_HEADERS);
  var categoriesSheet = getOrCreateSheet_(ss, CONFIG.CATEGORIES_SHEET_NAME, CATEGORY_HEADERS);
  var folder = getOrCreateImageFolder_();

  formatHeaderRow_(productsSheet, PRODUCT_HEADERS.length);
  formatHeaderRow_(categoriesSheet, CATEGORY_HEADERS.length);

  Logger.log('Setup complete!');
  Logger.log('Spreadsheet: ' + ss.getName() + ' (' + ss.getId() + ')');
  Logger.log('Products tab ready with ' + PRODUCT_HEADERS.length + ' columns.');
  Logger.log('Categories tab ready with ' + CATEGORY_HEADERS.length + ' columns.');
  Logger.log('Google Drive Image Folder: ' + folder.getName() + ' (' + folder.getId() + ')');
}

/**
 * Optional helper: Run once by editing the argument if you want to store
 * your admin password via Script Properties programmatically.
 */
function setAdminPassword(newPassword) {
  if (!newPassword || String(newPassword).trim().length < 6) {
    throw new Error('Admin password must be at least 6 characters.');
  }
  PropertiesService.getScriptProperties().setProperty(
    CONFIG.ADMIN_PASSWORD_PROPERTY_KEY,
    String(newPassword).trim()
  );
  Logger.log('ADMIN_PASSWORD saved securely to Script Properties.');
}

/* ============================================================================
 * HTTP ENTRY POINTS: doGet(e) & doPost(e)
 * ============================================================================ */

/**
 * Public read-only endpoints for the Smart Buy Store landing page.
 * Supports:
 * - ?action=ping
 * - ?action=getCatalog (published products + featured products + categories)
 * - ?action=getPublishedProducts
 * - ?action=getFeaturedProducts
 * - ?action=getCategories
 * - ?action=searchProducts&q=keyword&category=CategoryName
 */
function doGet(e) {
  try {
    var params = (e && e.parameter) ? e.parameter : {};
    var action = String(params.action || 'getCatalog').trim();

    if (action === 'ping') {
      return jsonResponse_({
        success: true,
        service: 'Smart Buy Store API',
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'getCatalog') {
      var publishedProducts = getPublishedProducts_();
      var featuredProducts = publishedProducts.filter(function(p) {
        return p.featured === true;
      });
      var categories = getAllCategories_();

      return jsonResponse_({
        success: true,
        products: publishedProducts,
        featuredProducts: featuredProducts,
        categories: categories,
        timestamp: new Date().toISOString()
      });
    }

    if (action === 'getPublishedProducts' || action === 'getProducts') {
      return jsonResponse_({
        success: true,
        products: getPublishedProducts_()
      });
    }

    if (action === 'getFeaturedProducts') {
      return jsonResponse_({
        success: true,
        products: getFeaturedProducts_()
      });
    }

    if (action === 'getCategories') {
      return jsonResponse_({
        success: true,
        categories: getAllCategories_()
      });
    }

    if (action === 'searchProducts') {
      var query = String(params.q || '').trim();
      var categoryFilter = String(params.category || '').trim();
      return jsonResponse_({
        success: true,
        products: searchProducts_(query, categoryFilter)
      });
    }

    return jsonResponse_({
      success: false,
      error: 'Unknown GET action: ' + action
    });
  } catch (err) {
    return jsonResponse_({
      success: false,
      error: err && err.message ? err.message : 'Unexpected server error in doGet.'
    });
  }
}

/**
 * Protected write & admin endpoints.
 * Expects JSON body sent as text/plain (avoids browser CORS preflight issues).
 * Every action requires valid admin authentication.
 */
function doPost(e) {
  var lock = LockService.getScriptLock();
  var lockAcquired = false;

  try {
    if (!e || !e.postData || !e.postData.contents) {
      return jsonResponse_({
        success: false,
        error: 'Empty request body.'
      });
    }

    var payload;
    try {
      payload = JSON.parse(e.postData.contents);
    } catch (parseErr) {
      return jsonResponse_({
        success: false,
        error: 'Invalid JSON request body.'
      });
    }

    var action = String(payload.action || '').trim();
    if (!action) {
      return jsonResponse_({
        success: false,
        error: 'Missing action parameter.'
      });
    }

    // Enforce admin authentication for ALL POST operations
    var authResult = authenticateAdmin_(payload.password);
    if (!authResult.valid) {
      return jsonResponse_({
        success: false,
        code: 'UNAUTHORIZED',
        error: authResult.error
      });
    }

    if (action === 'verifyAuth') {
      return jsonResponse_({
        success: true,
        authenticated: true
      });
    }

    if (action === 'getAdminData') {
      return jsonResponse_({
        success: true,
        products: getAllProducts_(),
        categories: getAllCategories_()
      });
    }

    // Acquire script lock for write mutations to prevent concurrent row conflicts
    lock.waitLock(20000);
    lockAcquired = true;

    if (action === 'uploadImage') {
      var uploadResult = uploadImageToDrive_(payload);
      return jsonResponse_(uploadResult);
    }

    if (action === 'createProduct') {
      var createdProduct = createProduct_(payload.product || {});
      return jsonResponse_({
        success: true,
        product: createdProduct,
        message: 'Product saved to Google Sheets.'
      });
    }

    if (action === 'updateProduct') {
      var productId = String(payload.product_id || (payload.product && payload.product.product_id) || '').trim();
      var updatedProduct = updateProduct_(productId, payload.product || {});
      return jsonResponse_({
        success: true,
        product: updatedProduct,
        message: 'Product updated in Google Sheets.'
      });
    }

    if (action === 'deleteProduct') {
      var deleteProdId = String(payload.product_id || '').trim();
      deleteProduct_(deleteProdId);
      return jsonResponse_({
        success: true,
        product_id: deleteProdId,
        message: 'Product removed from Google Sheets.'
      });
    }

    if (action === 'createCategory') {
      var createdCategory = createCategory_(payload.category || {});
      return jsonResponse_({
        success: true,
        category: createdCategory,
        message: 'Category saved to Google Sheets.'
      });
    }

    if (action === 'updateCategory') {
      var categoryId = String(payload.category_id || (payload.category && payload.category.category_id) || '').trim();
      var updatedCategory = updateCategory_(categoryId, payload.category || {});
      return jsonResponse_({
        success: true,
        category: updatedCategory,
        message: 'Category updated in Google Sheets.'
      });
    }

    if (action === 'deleteCategory') {
      var deleteCatId = String(payload.category_id || '').trim();
      deleteCategory_(deleteCatId);
      return jsonResponse_({
        success: true,
        category_id: deleteCatId,
        message: 'Category deleted from Google Sheets.'
      });
    }

    return jsonResponse_({
      success: false,
      error: 'Unknown POST action: ' + action
    });
  } catch (err) {
    return jsonResponse_({
      success: false,
      error: err && err.message ? err.message : 'Unexpected server error in doPost.'
    });
  } finally {
    if (lockAcquired) {
      lock.releaseLock();
    }
  }
}

/* ============================================================================
 * AUTHENTICATION & AUTHORIZATION
 * ============================================================================ */

function getConfiguredAdminPassword_() {
  var scriptProps = PropertiesService.getScriptProperties();
  var stored = scriptProps.getProperty(CONFIG.ADMIN_PASSWORD_PROPERTY_KEY);
  if (stored && String(stored).trim() !== '') {
    return String(stored).trim();
  }
  if (CONFIG.FALLBACK_ADMIN_PASSWORD && String(CONFIG.FALLBACK_ADMIN_PASSWORD).trim() !== '') {
    return String(CONFIG.FALLBACK_ADMIN_PASSWORD).trim();
  }
  return '';
}

function authenticateAdmin_(providedPassword) {
  var configured = getConfiguredAdminPassword_();
  if (!configured) {
    return {
      valid: false,
      error: 'Admin password is not configured in Google Apps Script. Go to Project Settings -> Script Properties and add ADMIN_PASSWORD.'
    };
  }

  var candidate = providedPassword !== undefined && providedPassword !== null ? String(providedPassword) : '';
  if (!candidate) {
    return {
      valid: false,
      error: 'Admin password is required.'
    };
  }

  // Constant-time-style character comparison
  if (candidate.length !== configured.length) {
    return {
      valid: false,
      error: 'Invalid admin password.'
    };
  }

  var mismatch = 0;
  for (var i = 0; i < configured.length; i++) {
    mismatch |= (candidate.charCodeAt(i) ^ configured.charCodeAt(i));
  }

  if (mismatch !== 0) {
    return {
      valid: false,
      error: 'Invalid admin password.'
    };
  }

  return { valid: true };
}

/* ============================================================================
 * GOOGLE SHEETS DATABASE CONNECTION
 * ============================================================================ */

function getSpreadsheet_() {
  var sheetId = String(CONFIG.SPREADSHEET_ID || '').trim();
  if (sheetId && sheetId !== 'YOUR_GOOGLE_SHEET_ID_HERE') {
    return SpreadsheetApp.openById(sheetId);
  }
  var active = SpreadsheetApp.getActiveSpreadsheet();
  if (active) {
    return active;
  }
  throw new Error('Google Sheet ID is not configured. Set CONFIG.SPREADSHEET_ID in Code.gs.');
}

function getOrCreateSheet_(ss, sheetName, expectedHeaders) {
  var sheet = ss.getSheetByName(sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(sheetName);
  }

  var lastCol = sheet.getLastColumn();
  var lastRow = sheet.getLastRow();

  if (lastRow === 0 || lastCol === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    formatHeaderRow_(sheet, expectedHeaders.length);
  } else {
    // Ensure all expected headers exist on row 1
    var currentHeaders = sheet.getRange(1, 1, 1, Math.max(lastCol, expectedHeaders.length)).getValues()[0];
    var needsHeaderRepair = false;
    for (var i = 0; i < expectedHeaders.length; i++) {
      if (String(currentHeaders[i] || '').trim() !== expectedHeaders[i]) {
        needsHeaderRepair = true;
        break;
      }
    }
    if (needsHeaderRepair && lastRow === 1) {
      sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
      formatHeaderRow_(sheet, expectedHeaders.length);
    } else if (lastCol < expectedHeaders.length) {
      // Safely append newly introduced trailing columns (e.g. images_json) without disturbing existing rows
      for (var c = lastCol; c < expectedHeaders.length; c++) {
        var existingHeader = String(currentHeaders[c] || '').trim();
        if (!existingHeader) {
          var cell = sheet.getRange(1, c + 1);
          cell.setValue(expectedHeaders[c]);
          cell.setFontWeight('bold');
          cell.setBackground('#F1F5F9');
          cell.setFontColor('#0F172A');
        }
      }
    }
  }

  return sheet;
}

function formatHeaderRow_(sheet, columnCount) {
  var headerRange = sheet.getRange(1, 1, 1, columnCount);
  headerRange.setFontWeight('bold');
  headerRange.setBackground('#F1F5F9');
  headerRange.setFontColor('#0F172A');
  sheet.setFrozenRows(1);
}

/* ============================================================================
 * PRODUCT CRUD & RETRIEVAL FUNCTIONS
 * ============================================================================ */

function getAllProducts_() {
  var ss = getSpreadsheet_();
  var sheet = getOrCreateSheet_(ss, CONFIG.PRODUCTS_SHEET_NAME, PRODUCT_HEADERS);
  var lastRow = sheet.getLastRow();

  if (lastRow <= 1) {
    return [];
  }

  var values = sheet.getRange(2, 1, lastRow - 1, PRODUCT_HEADERS.length).getValues();
  var products = [];

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var productId = String(row[0] || '').trim();
    if (!productId) {
      continue;
    }
    products.push(mapRowToProduct_(row));
  }

  // Sort newest first by created_at
  products.sort(function(a, b) {
    return new Date(b.created_at).getTime() - new Date(a.created_at).getTime();
  });

  return products;
}

function getPublishedProducts_() {
  var allProducts = getAllProducts_();
  return allProducts.filter(function(product) {
    return String(product.status).toLowerCase() === 'published';
  });
}

function getFeaturedProducts_() {
  var published = getPublishedProducts_();
  return published.filter(function(product) {
    return product.featured === true;
  });
}

function searchProducts_(query, categoryFilter) {
  var published = getPublishedProducts_();
  var normalizedQuery = String(query || '').toLowerCase().trim();
  var normalizedCategory = String(categoryFilter || '').toLowerCase().trim();

  return published.filter(function(product) {
    var matchesCategory = true;
    if (normalizedCategory && normalizedCategory !== 'all') {
      matchesCategory = String(product.category || '').toLowerCase().trim() === normalizedCategory;
    }

    var matchesQuery = true;
    if (normalizedQuery) {
      var haystack = (
        String(product.title || '') + ' ' +
        String(product.description || '') + ' ' +
        String(product.category || '')
      ).toLowerCase();
      matchesQuery = haystack.indexOf(normalizedQuery) !== -1;
    }

    return matchesCategory && matchesQuery;
  });
}

function createProduct_(input) {
  var validated = validateProductInput_(input);
  var ss = getSpreadsheet_();
  var sheet = getOrCreateSheet_(ss, CONFIG.PRODUCTS_SHEET_NAME, PRODUCT_HEADERS);

  var nowIso = new Date().toISOString();
  var productId = 'PRD-' + Utilities.getUuid().slice(0, 8).toUpperCase();

  var newRow = [
    productId,
    validated.title,
    validated.description,
    validated.image_url,
    validated.current_price,
    validated.original_price,
    validated.discount,
    validated.category,
    validated.rating,
    validated.sold_count,
    validated.affiliate_url,
    validated.featured,
    validated.status,
    nowIso,
    JSON.stringify(validated.images)
  ];

  sheet.appendRow(newRow);
  return mapRowToProduct_(newRow);
}

function updateProduct_(productId, input) {
  if (!productId) {
    throw new Error('Missing product_id for update.');
  }

  var validated = validateProductInput_(input);
  var ss = getSpreadsheet_();
  var sheet = getOrCreateSheet_(ss, CONFIG.PRODUCTS_SHEET_NAME, PRODUCT_HEADERS);
  var rowIndex = findRowIndexById_(sheet, productId);

  if (rowIndex === -1) {
    throw new Error('Product not found: ' + productId);
  }

  var existingRow = sheet.getRange(rowIndex, 1, 1, PRODUCT_HEADERS.length).getValues()[0];
  var createdAt = existingRow[13] ? String(existingRow[13]) : new Date().toISOString();

  var updatedRow = [
    productId,
    validated.title,
    validated.description,
    validated.image_url,
    validated.current_price,
    validated.original_price,
    validated.discount,
    validated.category,
    validated.rating,
    validated.sold_count,
    validated.affiliate_url,
    validated.featured,
    validated.status,
    createdAt,
    JSON.stringify(validated.images)
  ];

  sheet.getRange(rowIndex, 1, 1, PRODUCT_HEADERS.length).setValues([updatedRow]);
  return mapRowToProduct_(updatedRow);
}

function deleteProduct_(productId) {
  if (!productId) {
    throw new Error('Missing product_id for deletion.');
  }

  var ss = getSpreadsheet_();
  var sheet = getOrCreateSheet_(ss, CONFIG.PRODUCTS_SHEET_NAME, PRODUCT_HEADERS);
  var rowIndex = findRowIndexById_(sheet, productId);

  if (rowIndex === -1) {
    throw new Error('Product not found: ' + productId);
  }

  sheet.deleteRow(rowIndex);
}

function mapRowToProduct_(row) {
  var featuredVal = row[11];
  var isFeatured = featuredVal === true || String(featuredVal).toLowerCase() === 'true' || String(featuredVal) === '1';

  var statusVal = String(row[12] || 'unpublished').toLowerCase().trim();
  if (statusVal !== 'published') {
    statusVal = 'unpublished';
  }

  var primaryUrl = String(row[3] || '').trim();
  var images = parseProductImages_(row[14], primaryUrl);
  if (!primaryUrl && images.length > 0) {
    primaryUrl = images[0];
  }

  return {
    product_id: String(row[0] || ''),
    title: String(row[1] || ''),
    description: String(row[2] || ''),
    image_url: primaryUrl,
    images: images,
    current_price: roundTwoDecimals_(Number(row[4]) || 0),
    original_price: roundTwoDecimals_(Number(row[5]) || 0),
    discount: Math.max(0, Math.min(99, Math.round(Number(row[6]) || 0))),
    category: String(row[7] || ''),
    rating: Math.max(0, Math.min(5, Number(row[8]) || 0)),
    sold_count: Math.max(0, Math.round(Number(row[9]) || 0)),
    affiliate_url: String(row[10] || ''),
    featured: isFeatured,
    status: statusVal,
    created_at: row[13] instanceof Date ? row[13].toISOString() : String(row[13] || '')
  };
}

function parseProductImages_(imagesField, fallbackPrimaryUrl) {
  var collected = [];

  function pushUrl(candidate) {
    if (candidate === null || candidate === undefined) return;
    var str = String(candidate).trim();
    if (!str) return;

    if (str.charAt(0) === '[') {
      try {
        var parsed = JSON.parse(str);
        if (Array.isArray(parsed)) {
          for (var j = 0; j < parsed.length; j++) {
            pushUrl(parsed[j]);
          }
          return;
        }
      } catch (e) {
        // Fall through to plain parsing
      }
    }

    if (str.indexOf('\n') !== -1 || str.indexOf('|') !== -1) {
      var parts = str.split(/[\n|]+/);
      for (var p = 0; p < parts.length; p++) {
        pushUrl(parts[p]);
      }
      return;
    }

    if (isValidHttpUrl_(str) && collected.indexOf(str) === -1 && collected.length < MAX_PRODUCT_IMAGES) {
      collected.push(str);
    }
  }

  if (Array.isArray(imagesField)) {
    for (var i = 0; i < imagesField.length; i++) {
      pushUrl(imagesField[i]);
    }
  } else {
    pushUrl(imagesField);
  }

  // Ensure primary URL is present if not already in the list
  if (fallbackPrimaryUrl) {
    var trimmedFallback = String(fallbackPrimaryUrl).trim();
    if (isValidHttpUrl_(trimmedFallback) && collected.indexOf(trimmedFallback) === -1) {
      if (collected.length === 0) {
        collected.push(trimmedFallback);
      } else if (collected.length < MAX_PRODUCT_IMAGES) {
        collected.unshift(trimmedFallback);
      }
    }
  }

  return collected.slice(0, MAX_PRODUCT_IMAGES);
}

function validateProductInput_(input) {
  var title = String(input.title || '').trim();
  if (!title) {
    throw new Error('Product title is required.');
  }
  if (title.length > 200) {
    throw new Error('Product title must be 200 characters or fewer.');
  }

  var description = String(input.description || '').trim();
  var rawImages = input.images || input.image_urls || input.images_json || '';
  var images = parseProductImages_(rawImages, input.image_url);
  if (images.length === 0) {
    throw new Error('At least 1 valid product image URL (https://...) is required. Please upload an image first.');
  }
  var imageUrl = images[0];

  var currentPrice = Number(input.current_price);
  if (isNaN(currentPrice) || currentPrice < 0) {
    throw new Error('Current price must be a valid non-negative number.');
  }
  currentPrice = roundTwoDecimals_(currentPrice);

  var originalPrice = input.original_price !== undefined && input.original_price !== '' && input.original_price !== null
    ? Number(input.original_price)
    : currentPrice;
  if (isNaN(originalPrice) || originalPrice < 0) {
    throw new Error('Original price must be a valid non-negative number.');
  }
  originalPrice = roundTwoDecimals_(originalPrice);
  if (originalPrice < currentPrice) {
    originalPrice = currentPrice;
  }

  var discount;
  if (input.discount !== undefined && input.discount !== '' && input.discount !== null) {
    discount = Math.round(Number(input.discount));
    if (isNaN(discount) || discount < 0 || discount > 99) {
      throw new Error('Discount percentage must be between 0 and 99.');
    }
  } else if (originalPrice > currentPrice && originalPrice > 0) {
    discount = Math.round(((originalPrice - currentPrice) / originalPrice) * 100);
  } else {
    discount = 0;
  }

  var category = String(input.category || '').trim();
  if (!category) {
    throw new Error('Product category is required.');
  }

  var rating = input.rating !== undefined && input.rating !== '' && input.rating !== null
    ? Number(input.rating)
    : 4.8;
  if (isNaN(rating) || rating < 0 || rating > 5) {
    throw new Error('Rating must be between 0 and 5.');
  }
  rating = Math.round(rating * 10) / 10;

  var soldCount = input.sold_count !== undefined && input.sold_count !== '' && input.sold_count !== null
    ? Math.round(Number(input.sold_count))
    : 0;
  if (isNaN(soldCount) || soldCount < 0) {
    throw new Error('Sold count must be a non-negative integer.');
  }

  var affiliateUrl = String(input.affiliate_url || '').trim();
  if (!affiliateUrl || !isValidHttpUrl_(affiliateUrl)) {
    throw new Error('A valid affiliate URL starting with http:// or https:// is required.');
  }

  var featured = input.featured === true || String(input.featured).toLowerCase() === 'true';
  var status = String(input.status || 'published').toLowerCase().trim() === 'published'
    ? 'published'
    : 'unpublished';

  return {
    title: title,
    description: description,
    image_url: imageUrl,
    images: images,
    current_price: currentPrice,
    original_price: originalPrice,
    discount: discount,
    category: category,
    rating: rating,
    sold_count: soldCount,
    affiliate_url: affiliateUrl,
    featured: featured,
    status: status
  };
}

/* ============================================================================
 * CATEGORY CRUD & RETRIEVAL FUNCTIONS
 * ============================================================================ */

function getAllCategories_() {
  var ss = getSpreadsheet_();
  var sheet = getOrCreateSheet_(ss, CONFIG.CATEGORIES_SHEET_NAME, CATEGORY_HEADERS);
  var lastRow = sheet.getLastRow();

  if (lastRow <= 1) {
    return [];
  }

  var values = sheet.getRange(2, 1, lastRow - 1, CATEGORY_HEADERS.length).getValues();
  var categories = [];

  for (var i = 0; i < values.length; i++) {
    var row = values[i];
    var categoryId = String(row[0] || '').trim();
    if (!categoryId) {
      continue;
    }
    categories.push(mapRowToCategory_(row));
  }

  categories.sort(function(a, b) {
    return a.name.localeCompare(b.name);
  });

  return categories;
}

function createCategory_(input) {
  var validated = validateCategoryInput_(input);
  var ss = getSpreadsheet_();
  var sheet = getOrCreateSheet_(ss, CONFIG.CATEGORIES_SHEET_NAME, CATEGORY_HEADERS);

  var existing = getAllCategories_();
  for (var i = 0; i < existing.length; i++) {
    if (existing[i].name.toLowerCase() === validated.name.toLowerCase() || existing[i].slug === validated.slug) {
      throw new Error('A category named "' + validated.name + '" already exists.');
    }
  }

  var categoryId = 'CAT-' + Utilities.getUuid().slice(0, 8).toUpperCase();
  var nowIso = new Date().toISOString();

  var newRow = [
    categoryId,
    validated.name,
    validated.slug,
    validated.description,
    nowIso
  ];

  sheet.appendRow(newRow);
  return mapRowToCategory_(newRow);
}

function updateCategory_(categoryId, input) {
  if (!categoryId) {
    throw new Error('Missing category_id for update.');
  }

  var validated = validateCategoryInput_(input);
  var ss = getSpreadsheet_();
  var sheet = getOrCreateSheet_(ss, CONFIG.CATEGORIES_SHEET_NAME, CATEGORY_HEADERS);
  var rowIndex = findRowIndexById_(sheet, categoryId);

  if (rowIndex === -1) {
    throw new Error('Category not found: ' + categoryId);
  }

  var existingRow = sheet.getRange(rowIndex, 1, 1, CATEGORY_HEADERS.length).getValues()[0];
  var oldName = String(existingRow[1] || '').trim();
  var createdAt = existingRow[4] ? String(existingRow[4]) : new Date().toISOString();

  var allCategories = getAllCategories_();
  for (var i = 0; i < allCategories.length; i++) {
    if (allCategories[i].category_id !== categoryId && allCategories[i].name.toLowerCase() === validated.name.toLowerCase()) {
      throw new Error('Another category named "' + validated.name + '" already exists.');
    }
  }

  var updatedRow = [
    categoryId,
    validated.name,
    validated.slug,
    validated.description,
    createdAt
  ];

  sheet.getRange(rowIndex, 1, 1, CATEGORY_HEADERS.length).setValues([updatedRow]);

  // Keep existing products synchronized if the category was renamed
  if (oldName && oldName !== validated.name) {
    syncRenamedCategoryOnProducts_(ss, oldName, validated.name);
  }

  return mapRowToCategory_(updatedRow);
}

function deleteCategory_(categoryId) {
  if (!categoryId) {
    throw new Error('Missing category_id for deletion.');
  }

  var ss = getSpreadsheet_();
  var sheet = getOrCreateSheet_(ss, CONFIG.CATEGORIES_SHEET_NAME, CATEGORY_HEADERS);
  var rowIndex = findRowIndexById_(sheet, categoryId);

  if (rowIndex === -1) {
    throw new Error('Category not found: ' + categoryId);
  }

  sheet.deleteRow(rowIndex);
}

function syncRenamedCategoryOnProducts_(ss, oldCategoryName, newCategoryName) {
  var productsSheet = getOrCreateSheet_(ss, CONFIG.PRODUCTS_SHEET_NAME, PRODUCT_HEADERS);
  var lastRow = productsSheet.getLastRow();
  if (lastRow <= 1) {
    return;
  }

  var categoryRange = productsSheet.getRange(2, 8, lastRow - 1, 1);
  var values = categoryRange.getValues();
  var changed = false;

  for (var i = 0; i < values.length; i++) {
    if (String(values[i][0] || '').trim().toLowerCase() === oldCategoryName.toLowerCase()) {
      values[i][0] = newCategoryName;
      changed = true;
    }
  }

  if (changed) {
    categoryRange.setValues(values);
  }
}

function mapRowToCategory_(row) {
  return {
    category_id: String(row[0] || ''),
    name: String(row[1] || ''),
    slug: String(row[2] || ''),
    description: String(row[3] || ''),
    created_at: row[4] instanceof Date ? row[4].toISOString() : String(row[4] || '')
  };
}

function validateCategoryInput_(input) {
  var name = String(input.name || '').trim();
  if (!name) {
    throw new Error('Category name is required.');
  }
  if (name.length > 80) {
    throw new Error('Category name must be 80 characters or fewer.');
  }

  var slug = toSlug_(input.slug ? String(input.slug) : name);
  var description = String(input.description || '').trim();

  return {
    name: name,
    slug: slug,
    description: description
  };
}

/* ============================================================================
 * GOOGLE DRIVE PERMANENT IMAGE UPLOAD & URL GENERATION
 * ============================================================================ */

function getOrCreateImageFolder_() {
  var configuredId = String(CONFIG.DRIVE_FOLDER_ID || '').trim();
  if (configuredId) {
    try {
      return DriveApp.getFolderById(configuredId);
    } catch (e) {
      throw new Error('Configured DRIVE_FOLDER_ID could not be accessed: ' + configuredId);
    }
  }

  var folders = DriveApp.getFoldersByName(CONFIG.DRIVE_FOLDER_NAME);
  if (folders.hasNext()) {
    return folders.next();
  }

  var newFolder = DriveApp.createFolder(CONFIG.DRIVE_FOLDER_NAME);
  newFolder.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  return newFolder;
}

function uploadImageToDrive_(payload) {
  var base64Data = String(payload.base64Data || '').trim();
  var mimeType = String(payload.mimeType || 'image/jpeg').toLowerCase().trim();
  var rawFileName = String(payload.fileName || 'product-image.jpg').trim();

  if (!base64Data) {
    throw new Error('No image data received.');
  }

  // Strip optional data URL prefix if included
  var commaIndex = base64Data.indexOf(',');
  if (commaIndex !== -1 && base64Data.indexOf('data:') === 0) {
    base64Data = base64Data.substring(commaIndex + 1);
  }

  if (ALLOWED_IMAGE_MIME_TYPES.indexOf(mimeType) === -1) {
    throw new Error('Unsupported image format. Allowed formats: JPEG, PNG, WebP, GIF.');
  }

  var decodedBytes = Utilities.base64Decode(base64Data);
  // Limit individual uploaded image to 10 MB for reliability
  if (decodedBytes.length > 10 * 1024 * 1024) {
    throw new Error('Image file is too large (max 10 MB).');
  }

  var safeName = rawFileName.replace(/[^a-zA-Z0-9._-]/g, '_');
  var timestampedName = 'smartbuy_' + Date.now() + '_' + safeName;

  var blob = Utilities.newBlob(decodedBytes, mimeType, timestampedName);
  var folder = getOrCreateImageFolder_();
  var file = folder.createFile(blob);

  // Set permanent public read-only sharing so the landing page can display it forever
  file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);

  var fileId = file.getId();

  // Permanent CDN-backed Google Drive image URL (reliable in <img> tags across browsers)
  var permanentImageUrl = 'https://lh3.googleusercontent.com/d/' + fileId + '=w1200';
  var thumbnailUrl = 'https://drive.google.com/thumbnail?id=' + fileId + '&sz=w1200';
  var viewUrl = 'https://drive.google.com/file/d/' + fileId + '/view';

  return {
    success: true,
    fileId: fileId,
    fileName: file.getName(),
    imageUrl: permanentImageUrl,
    thumbnailUrl: thumbnailUrl,
    driveUrl: viewUrl
  };
}

/* ============================================================================
 * UTILITIES & RESPONSE HELPERS
 * ============================================================================ */

function findRowIndexById_(sheet, id) {
  var lastRow = sheet.getLastRow();
  if (lastRow <= 1) {
    return -1;
  }
  var ids = sheet.getRange(2, 1, lastRow - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (String(ids[i][0] || '').trim() === id) {
      return i + 2;
    }
  }
  return -1;
}

function isValidHttpUrl_(url) {
  var trimmed = String(url || '').trim();
  return /^https?:\/\/[^\s/$.?#].[^\s]*$/i.test(trimmed);
}

function toSlug_(text) {
  return String(text || '')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'category';
}

function roundTwoDecimals_(num) {
  return Math.round((num + Number.EPSILON) * 100) / 100;
}

function jsonResponse_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
