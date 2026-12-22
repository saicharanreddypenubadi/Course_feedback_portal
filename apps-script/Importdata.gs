/**
 * Programmatically imports the 4 raw tabs from Course Feedback Sample Data.xlsx
 * (or a Google Sheet copy) into this bound Google Sheet, then runs cleanFeedbackData().
 *
 * Uses Drive API v3 (enable via Services + -> Drive API).
 * Optional Script Property: SAMPLE_FILE_ID (exact Drive file ID of the sample workbook).
 */
var REQUIRED_RAW_TABS = ['Learners', 'Batches', 'Batch_Modules', 'Feedback_Responses'];

function findSampleFile_() {
  var propId = PropertiesService.getScriptProperties().getProperty('SAMPLE_FILE_ID');
  if (propId && String(propId).trim()) {
    return DriveApp.getFileById(String(propId).trim());
  }
  var names = ['Course Feedback Sample Data.xlsx', 'Course Feedback Sample Data'];
  for (var i = 0; i < names.length; i++) {
    var it = DriveApp.getFilesByName(names[i]);
    while (it.hasNext()) {
      var f = it.next();
      if (!f.isTrashed()) return f;
    }
  }
  throw new Error(
    'Could not find "Course Feedback Sample Data.xlsx" in Google Drive. ' +
    'Upload it to Drive or set Script Property SAMPLE_FILE_ID to its file ID.'
  );
}

function importSampleTabs() {
  var destSS = SpreadsheetApp.getActive();
  if (!destSS) throw new Error('Run this from a Google Sheet-bound Apps Script.');

  var srcFile = findSampleFile_();
  var mime = srcFile.getMimeType();
  var tempId = null;

  try {
    var srcSS;
    if (mime === MimeType.GOOGLE_SHEETS) {
      srcSS = SpreadsheetApp.openById(srcFile.getId());
    } else {
      if (typeof Drive === 'undefined' || !Drive.Files) {
        throw new Error('Enable Drive API first: Apps Script sidebar -> Services (+) -> Drive API -> Add.');
      }
      // Drive API v3 converts the .xlsx blob into a temporary Google Sheet
      var converted = Drive.Files.create(
        { name: '_TEMP_Course_Feedback_Import', mimeType: MimeType.GOOGLE_SHEETS },
        srcFile.getBlob()
      );
      tempId = converted.id;
      srcSS = SpreadsheetApp.openById(tempId);
    }

    var srcSheets = srcSS.getSheets();
    REQUIRED_RAW_TABS.forEach(function (tabName) {
      var srcSh = srcSS.getSheetByName(tabName);
      if (!srcSh) {
        var target = tabName.toLowerCase().trim();
        for (var j = 0; j < srcSheets.length; j++) {
          if (srcSheets[j].getName().toLowerCase().trim() === target) {
            srcSh = srcSheets[j];
            break;
          }
        }
      }
      if (!srcSh) throw new Error('Tab missing in source workbook: ' + tabName);

      // Copy first so the destination spreadsheet is never left with 0 sheets
      var existing = destSS.getSheetByName(tabName);
      var copied = srcSh.copyTo(destSS);
      if (existing) destSS.deleteSheet(existing);
      copied.setName(tabName);
    });

    // Remove empty default Sheet1 if present
    var sheet1 = destSS.getSheetByName('Sheet1');
    if (sheet1 && destSS.getSheets().length > 1 && sheet1.getLastRow() === 0) {
      destSS.deleteSheet(sheet1);
    }

    SpreadsheetApp.flush();
    destSS.toast('Imported 4 raw tabs via Apps Script.', 'Course Feedback', 6);
    return { ok: true, sourceFile: srcFile.getName(), tabs: REQUIRED_RAW_TABS };
  } finally {
    if (tempId) {
      try { DriveApp.getFileById(tempId).setTrashed(true); } catch (e) {}
    }
  }
}

/** One-click pipeline: load 4 raw tabs -> clean D1-D7 -> write Feedback, Rejected, Cleaning_Summary */
function importAndCleanAll() {
  var imp = importSampleTabs();
  var clean = cleanFeedbackData();
  Logger.log(JSON.stringify({ import: imp, clean: clean }, null, 2));
  return { import: imp, clean: clean };
}
