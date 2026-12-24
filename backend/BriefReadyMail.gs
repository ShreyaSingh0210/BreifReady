function doPost(e) {
  const reply = s => ContentService.createTextOutput(s);
  try {
    const p = JSON.parse(e.postData.contents);
    if (!/^[A-Za-z0-9_-]{43}$/.test(p.ticket) || !/^[0-9]{8}$/.test(p.code) ||
        typeof p.email !== "string" || !/^[^\s,;<>@]+@[^\s,;<>@]+$/.test(p.email)) return reply("invalid");
    const res = UrlFetchApp.fetch("https://briefready-studio.onrender.com/api/private/mail/confirm", {
      method: "post", contentType: "application/json", headers: {"X-BriefReady": "1"},
      payload: JSON.stringify({ticket:p.ticket, email:p.email, code:p.code}),
      followRedirects: false, muteHttpExceptions: true
    });
    if (res.getResponseCode() !== 200 || JSON.parse(res.getContentText()).accepted !== true) return reply("denied");
    MailApp.sendEmail(p.email, "Your BriefReady verification code",
      "Enter " + p.code + " in BriefReady within 10 minutes. Do not share this code. If you did not request it, ignore this email.",
      {name: "BriefReady"});
    return reply("sent");
  } catch (_) { return reply("failed"); }
}
