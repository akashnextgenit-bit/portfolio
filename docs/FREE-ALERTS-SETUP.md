# Enquiry notifications: email and Google Sheet

Every enquiry from the website form or chatbot is saved to the database, then:

1. **Email** goes to the team (`ADMIN_NOTIFICATION_EMAIL`) and an auto-reply goes to the enquirer. Needs SMTP settings.
2. **Google Sheet** gets a new row (timestamp, name, email, subject, message, ref). Needs the webhook settings.

Both are optional. If a setting is empty, that channel is skipped. A failure in either one is logged and never stops the enquiry from being saved.

## 1. Email (Gmail, free)
1. Turn on 2-Step Verification on the Gmail account.
2. Create an App Password at myaccount.google.com/apppasswords.
3. Set `SMTP_HOST=smtp.gmail.com`, `SMTP_PORT=587`, `SMTP_USER=<your gmail>`, `SMTP_PASS=<app password>`, `ADMIN_NOTIFICATION_EMAIL=<where you want alerts>`.

## 2. Google Sheet (free)
1. Create a Google Sheet. In row 1 add the headers: Timestamp, Name, Email, Subject, Message, Ref.
2. Go to Extensions > Apps Script, delete the default code and paste the script below.
3. Change `SECRET` to a long random text. Put the same text into `GOOGLE_SHEET_SECRET`.
4. Click Deploy > New deployment > Web app. Set "Execute as: Me" and "Who has access: Anyone". Copy the Web app URL into `GOOGLE_SHEET_WEBHOOK_URL`.

```javascript
const SECRET = 'replace-with-a-long-random-secret';

function doPost(e) {
  const body = JSON.parse(e.postData.contents || '{}');
  if (body.secret !== SECRET) {
    return ContentService.createTextOutput(JSON.stringify({ ok: false })).setMimeType(ContentService.MimeType.JSON);
  }
  SpreadsheetApp.getActiveSpreadsheet().getActiveSheet().appendRow(body.row);
  return ContentService.createTextOutput(JSON.stringify({ ok: true })).setMimeType(ContentService.MimeType.JSON);
}
```

Note: the Apps Script must be deployed again ("Manage deployments") after any change to the script, and the webhook URL stays the same only for that deployment.
