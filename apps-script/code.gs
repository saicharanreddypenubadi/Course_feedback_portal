/**
 * Course Feedback Portal - Google Apps Script backend (container-bound to the Google Sheet).
 * Sheets required: Learners, Batches, Batch_Modules, Feedback
 * Feedback columns: Timestamp, Email, Learner, Batch, Course, Module, Trainer,
 *                   Teaching, Content, Pace, Overall, Liked, Improve
 */
var FEEDBACK_HEADERS = ['Timestamp','Email','Learner','Batch','Course','Module','Trainer',
                        'Teaching','Content','Pace','Overall','Liked','Improve'];

function doGet(e) {
  var page = (e && e.parameter && e.parameter.page) || 'portal';
  if (page === 'dashboard') {
    var t = HtmlService.createTemplateFromFile('Dashboard');
    t.key = (e.parameter.key || '');
    return t.evaluate().setTitle('Feedback Dashboard')
      .addMetaTag('viewport', 'width=device-width, initial-scale=1');
  }
  return HtmlService.createTemplateFromFile('Portal').evaluate().setTitle('Course Feedback')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1');
}

/* ---------- helpers ---------- */
function str_(v) {
  if (v instanceof Date) {
    return Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd');
  }
  return v === null || v === undefined ? '' : String(v).trim();
}
function normEmail_(s) {
  return String(s || '').trim().toLowerCase();
}
function fmtTs_(v) {
  return v instanceof Date
    ? Utilities.formatDate(v, Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm')
    : String(v);
}
function toNum_(v) {
  if (v === '' || v === null || v === undefined) return null;
  var n = Number(v);
  return isNaN(n) ? null : n;
}
function table_(name) {
  var ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('Script is not bound to a Google Sheet.');
  var sh = ss.getSheetByName(name);
  if (!sh) throw new Error('Missing sheet: ' + name);
  var v = sh.getDataRange().getValues();
  if (v.length === 0) return [];
  var h = v.shift().map(function (k) { return String(k).trim(); });
  return v.filter(function (r) { return str_(r[0]) !== ''; }).map(function (r) {
    var o = {};
    h.forEach(function (k, i) { o[k] = r[i]; });
    return o;
  });
}
function feedbackSheet_() {
  var ss = SpreadsheetApp.getActive();
  if (!ss) throw new Error('Script is not bound to a Google Sheet.');
  var sh = ss.getSheetByName('Feedback');
  if (!sh) {
    sh = ss.insertSheet('Feedback');
    sh.appendRow(FEEDBACK_HEADERS);
  }
  return sh;
}

/* ---------- step 1: identify learner by registered email ---------- */
function lookupLearner(emailRaw) {
  try {
    var email = normEmail_(emailRaw);
    if (!/^[a-z0-9._+-]+@[a-z0-9-]+(\.[a-z0-9-]+)+$/.test(email))
      return { ok: false, error: 'Please enter a valid email address.' };
    var L = table_('Learners').filter(function (r) { return normEmail_(r['Email']) === email; })[0];
    if (!L) return { ok: false, error: 'This email is not registered. Use the email you registered with.' };
    var batch = str_(L['Batch Code']);
    var courseRow = table_('Batches').filter(function (b) { return str_(b['Batch Code']) === batch; })[0];
    var course = courseRow ? str_(courseRow['Course']) : '';
    feedbackSheet_();
    var done = {};
    table_('Feedback').forEach(function (r) {
      if (normEmail_(r['Email']) === email) done[str_(r['Module'])] = true;
    });
    var mods = table_('Batch_Modules').filter(function (m) { return str_(m['Batch Code']) === batch; })
      .map(function (m) {
        var modName = str_(m['Module']);
        return { module: modName, trainer: str_(m['Trainer']), submitted: !!done[modName] };
      });
    return { ok: true, name: str_(L['Learner Name']), batch: batch, course: course, modules: mods };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
}

/* ---------- step 2: submit (server re-validates everything) ---------- */
function submitFeedback(p) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var info = lookupLearner(p.email);
    if (!info.ok) return info;
    var m = info.modules.filter(function (x) { return x.module === str_(p.module); })[0];
    if (!m) return { ok: false, error: 'That module is not part of your batch.' };
    var ratings = {};
    ['Teaching','Content','Pace','Overall'].forEach(function (k) {
      var n = Number(p[k.toLowerCase()]);
      if (!(n >= 1 && n <= 5 && n % 1 === 0)) throw new Error('Please rate ' + k + ' from 1 to 5.');
      ratings[k] = n;
    });
    var clip = function (s) { return String(s || '').trim().slice(0, 500); };
    var email = normEmail_(p.email);
    var row = [
      Utilities.formatDate(new Date(), Session.getScriptTimeZone(), 'yyyy-MM-dd HH:mm'),
      email, info.name, info.batch, info.course, m.module, m.trainer,
      ratings.Teaching, ratings.Content, ratings.Pace, ratings.Overall, clip(p.liked), clip(p.improve)
    ];
    var sh = feedbackSheet_();
    var data = sh.getDataRange().getValues();
    var found = -1;
    for (var i = 1; i < data.length; i++) {
      if (normEmail_(data[i][1]) === email && str_(data[i][5]) === m.module) {
        found = i + 1;
        break;
      }
    }
    if (found > 0) sh.getRange(found, 1, 1, row.length).setValues([row]);
    else sh.appendRow(row);
    return { ok: true, updated: found > 0 };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  } finally {
    lock.releaseLock();
  }
}

/* ---------- dashboard data (no emails leave the server) ---------- */
function getDashboardData(key) {
  try {
    var need = PropertiesService.getScriptProperties().getProperty('DASHBOARD_KEY');
    if (need && key !== need) return { ok: false, error: 'Access key required: add &key=... to the URL.' };
    feedbackSheet_();
    var rows = table_('Feedback').map(function (r) {
      return {
        ts: fmtTs_(r['Timestamp']), batch: str_(r['Batch']), course: str_(r['Course']),
        module: str_(r['Module']), trainer: str_(r['Trainer']),
        teaching: toNum_(r['Teaching']), content: toNum_(r['Content']),
        pace: toNum_(r['Pace']), overall: toNum_(r['Overall']),
        liked: str_(r['Liked']), improve: str_(r['Improve'])
      };
    });
    var learners = {};
    table_('Learners').forEach(function (l) {
      var b = str_(l['Batch Code']);
      learners[b] = (learners[b] || 0) + 1;
    });
    var mods = {};
    table_('Batch_Modules').forEach(function (m) {
      var b = str_(m['Batch Code']);
      mods[b] = (mods[b] || 0) + 1;
    });
    var expected = {};
    Object.keys(learners).forEach(function (b) { expected[b] = learners[b] * (mods[b] || 0); });
    return { ok: true, rows: rows, expected: expected, updated: new Date().toISOString() };
  } catch (err) {
    return { ok: false, error: String(err.message || err) };
  }
}
