const CAMPAIGN_DURATION_MS = 10 * 24 * 60 * 60 * 1000;
const CLAIM_DURATION_MS = 14 * 24 * 60 * 60 * 1000;
const PROMOTION_BOOKING_DURATION_MS = 7 * 24 * 60 * 60 * 1000;
const OWNER_EMAIL = 'skyriftprod@gmail.com';
const TEST_EMAIL = 'lucas.soyer06@gmail.com';
const STORE_PROPERTY = 'ROULETTE_SPREADSHEET_ID';
const EMAIL_KEY_PROPERTY = 'ROULETTE_EMAIL_KEY';
const DEADLINE_PROPERTY = 'ROULETTE_DEADLINE';
const ENTRY_HEADERS = ['emailHash', 'prizeId', 'code', 'claimDeadline', 'createdAt', 'ownerSent', 'participantSent'];
const SESSION_TYPES = new Set([
  'Concert / spectacle',
  'Autre show ou événement',
  'Événementiel',
  'Portrait solo',
  'Portrait de couple',
  'Portrait Nature & Lifestyle',
  'Création de contenu',
  'Séance modèle / Urbex cinématique',
  'Portrait créatif',
  'Autre'
]);
const PRIZES = [
  { id: 'free-2h', label: 'Séance de 2 heures gratuite', emoji: '🎸', weight: 1 },
  { id: 'free-1h', label: 'Séance de 1 heure gratuite', emoji: '🎤', weight: 10 },
  { id: 'discount-60', label: '60 % de réduction sur une séance jusqu’à 2 h', emoji: '📸', weight: 50 },
  { id: 'discount-50', label: '50 % de réduction sur une séance jusqu’à 2 h', emoji: '🎟️', weight: 100 },
  { id: 'discount-40', label: '40 % de réduction sur une séance jusqu’à 2 h', emoji: '🥁', weight: 250 },
  { id: 'discount-30', label: '30 % de réduction sur une séance jusqu’à 2 h', emoji: '🎶', weight: 1000 },
  { id: 'discount-20', label: '20 % de réduction sur une séance jusqu’à 3 h', emoji: '🎹', weight: 2000 },
  { id: 'discount-10', label: '10 % de réduction sur une séance jusqu’à 3 h', emoji: '✨', weight: 3330 },
  { id: 'discount-5', label: '5 % de réduction sur une séance jusqu’à 3 h', emoji: '🔊', weight: 3259 }
];
const PRIZE_COLORS = ['rose', 'teal', 'terracotta', 'mauve', 'ochre', 'blue', 'berry', 'sage', 'copper'];

function doGet(e) {
  // API JSON utilisée par le site publié sur GitHub Pages.
  if (e && e.parameter && e.parameter.api === 'status') {
    return jsonOutput_(getRouletteStatus());
  }

  const page = e && e.parameter && e.parameter.page === 'roulette' ? 'roulette' : 'home';
  const template = HtmlService.createTemplateFromFile('Site');
  template.page = page;
  template.appUrl = ScriptApp.getService().getUrl();
  return template.evaluate()
    .setTitle(page === 'roulette' ? 'Roulette Guest | SkyRift Travel' : 'SkyRift Travel | Photographe Québec')
    .addMetaTag('viewport', 'width=device-width, initial-scale=1.0');
}

// Reçoit les envois du site statique (corps text/plain : { action, payload }).
function doPost(e) {
  let request;
  try {
    request = JSON.parse((e && e.postData && e.postData.contents) || '{}');
  } catch (_error) {
    return jsonOutput_(apiError_(400, 'Le contenu envoyé au service est invalide.'));
  }

  if (request.action === 'contact') {
    return jsonOutput_(sendContactRequest(request.payload));
  }
  if (request.action === 'participate') {
    return jsonOutput_(participateInRoulette(request.payload));
  }
  return jsonOutput_(apiError_(404, 'Action inconnue.'));
}

function jsonOutput_(result) {
  return ContentService.createTextOutput(JSON.stringify(result))
    .setMimeType(ContentService.MimeType.JSON);
}

function include(filename) {
  return HtmlService.createHtmlOutputFromFile(filename).getContent();
}

function bootstrapPrivateCampaign(seed) {
  if (!seed || !/^[a-f0-9]{64}$/i.test(seed.emailKey) || !Number.isFinite(Date.parse(seed.deadline))) {
    throw new Error('La configuration initiale de la campagne est invalide.');
  }

  const properties = PropertiesService.getScriptProperties();
  if (properties.getProperty(STORE_PROPERTY)) {
    throw new Error('Le registre privé existe déjà; aucune donnée n’a été remplacée.');
  }

  const spreadsheet = SpreadsheetApp.create('SkyRift Travel — Roulette Guest (privé)');
  const sheet = spreadsheet.getSheets()[0];
  sheet.setName('Gains');
  sheet.getRange(1, 1, 1, ENTRY_HEADERS.length).setValues([ENTRY_HEADERS]);
  sheet.setFrozenRows(1);

  const entries = Array.isArray(seed.entries) ? seed.entries : [];
  const rows = entries.map((entry) => [
    entry.key,
    entry.prizeId,
    entry.code,
    entry.claimDeadline,
    entry.createdAt,
    Boolean(entry.ownerSent),
    Boolean(entry.participantSent)
  ]);
  if (rows.length) {
    sheet.getRange(2, 1, rows.length, ENTRY_HEADERS.length).setValues(rows);
  }

  properties.setProperties({
    [STORE_PROPERTY]: spreadsheet.getId(),
    [EMAIL_KEY_PROPERTY]: seed.emailKey,
    [DEADLINE_PROPERTY]: seed.deadline
  });
  return { initialized: true, existingEntries: rows.length };
}

function getRouletteStatus() {
  try {
    ensureCampaignInitialized_();
    const properties = PropertiesService.getScriptProperties();
    const deadline = properties.getProperty(DEADLINE_PROPERTY);
    const deadlineTime = Date.parse(deadline);
    if (!Number.isFinite(deadlineTime)) {
      throw new Error('La date de fin de la campagne est invalide.');
    }

    const campaignStartTime = deadlineTime - CAMPAIGN_DURATION_MS;
    const campaignStartDate = Utilities.formatDate(
      new Date(campaignStartTime),
      'America/Toronto',
      'yyyy-MM-dd'
    );
    const bookingDeadline = new Date(campaignStartTime + PROMOTION_BOOKING_DURATION_MS).toISOString();
    const promotions = {
      thisWeek: {
        percent: 30,
        sessionStart: campaignStartDate,
        sessionEnd: addCalendarDays_(campaignStartDate, 6),
        bookingDeadline: bookingDeadline
      },
      nextWeek: {
        percent: 15,
        sessionStart: addCalendarDays_(campaignStartDate, 7),
        sessionEnd: addCalendarDays_(campaignStartDate, 13),
        bookingDeadline: bookingDeadline
      }
    };

    return {
      status: 200,
      body: {
        deadline: deadline,
        serverTime: new Date().toISOString(),
        promotions: promotions,
        bookingDeadline: bookingDeadline,
        closed: Date.now() >= deadlineTime
      }
    };
  } catch (error) {
    console.error('Impossible de lire la campagne : ' + error.message);
    return { status: 503, body: { message: 'La roulette est temporairement indisponible.' } };
  }
}

function participateInRoulette(payload) {
  return withScriptLock_(function () {
    const limited = enforceRequestLimit_();
    if (limited) {
      return limited;
    }

    const body = payload || {};
    const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
    const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
    const email = typeof body.email === 'string' ? body.email.trim() : '';
    const sessionType = typeof body.sessionType === 'string' ? body.sessionType.trim() : '';

    if (body.website) {
      return apiError_(400, 'La participation n’a pas pu être validée.');
    }
    if (!firstName || firstName.length > 80 || !lastName || lastName.length > 80) {
      return apiError_(400, 'Entre un prénom et un nom valides.');
    }
    if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
      return apiError_(400, 'Entre une adresse courriel valide.');
    }
    if (!SESSION_TYPES.has(sessionType)) {
      return apiError_(400, 'Choisis le type de séance qui t’intéresse.');
    }
    if (body.ageConfirmed !== true) {
      return apiError_(400, 'Confirme que tu as 18 ans ou plus.');
    }
    if (body.locationConfirmed !== true) {
      return apiError_(400, 'Confirme que tu as pris connaissance des lieux des séances promotionnelles.');
    }

    ensureCampaignInitialized_();
    const emailHash = hashEmail_(email);
    const isTestAddress = email.toLowerCase() === TEST_EMAIL;
    const sheet = getEntrySheet_();
    const entries = readEntries_(sheet);
    let entry = isTestAddress
      ? entries.find((item) =>
          item.key.indexOf(emailHash + ':') === 0 &&
          (!item.ownerSent || !item.participantSent)
        )
      : entries.find((item) => item.key === emailHash);
    const isNewEntry = !entry;

    if (entry && entry.ownerSent && entry.participantSent) {
      const oldPrize = PRIZES.find((prize) => prize.id === entry.prizeId);
      if (!oldPrize) {
        return apiError_(500, 'Le résultat enregistré de cette participation est invalide.');
      }
      return {
        status: 200,
        body: {
          success: true,
          alreadyEntered: true,
          prize: { id: oldPrize.id, label: oldPrize.label, emoji: oldPrize.emoji },
          code: entry.code,
          claimDeadline: entry.claimDeadline,
          message: 'Cette adresse a déjà participé : voici le même gain, sans nouveau tirage. Vérifie aussi tes courriels indésirables (spams).'
        }
      };
    }

    const deadline = PropertiesService.getScriptProperties().getProperty(DEADLINE_PROPERTY);
    if (isNewEntry && Date.now() >= Date.parse(deadline)) {
      return apiError_(410, 'La période de participation est terminée.');
    }
    const emailsNeeded = Number(!entry || !entry.ownerSent) + Number(!entry || !entry.participantSent);
    if (MailApp.getRemainingDailyQuota() < emailsNeeded) {
      return apiError_(503, 'Le service de courriel a atteint sa limite quotidienne. Réessaie demain avec la même adresse pour garder ton gain.');
    }

    if (!entry) {
      const prize = drawPrize_();
      const code = generatePrizeCode_(entries);
      entry = {
        key: isTestAddress ? emailHash + ':' + code : emailHash,
        prizeId: prize.id,
        code: code,
        claimDeadline: new Date(Date.now() + CLAIM_DURATION_MS).toISOString(),
        createdAt: new Date().toISOString(),
        ownerSent: false,
        participantSent: false
      };
      appendEntry_(sheet, entry);
    }

    const prize = PRIZES.find((item) => item.id === entry.prizeId);
    if (!prize) {
      return apiError_(500, 'Le résultat enregistré de cette participation est invalide.');
    }

    const status = getRouletteStatus();
    if (status.status !== 200) {
      return status;
    }

    try {
      if (!entry.ownerSent) {
        MailApp.sendEmail({
          to: OWNER_EMAIL,
          replyTo: email,
          subject: 'Roulette Guest',
          body: ownerEmailText_(firstName, lastName, email, sessionType, prize, entry),
          htmlBody: ownerEmailHtml_(firstName, lastName, email, sessionType, prize, entry),
          name: 'SkyRift Travel'
        });
        entry.ownerSent = true;
        updateEntry_(sheet, entry);
      }

      if (!entry.participantSent) {
        MailApp.sendEmail({
          to: email,
          replyTo: OWNER_EMAIL,
          subject: 'Votre résultat à la Roulette Guest',
          body: participantEmailText_(firstName, sessionType, prize, entry, status.body),
          htmlBody: participantEmailHtml_(firstName, sessionType, prize, entry, status.body),
          name: 'SkyRift Travel'
        });
        entry.participantSent = true;
        updateEntry_(sheet, entry);
      }
    } catch (error) {
      console.error('Échec d’envoi des courriels Roulette Guest : ' + error.message);
      return apiError_(502, 'Le tirage est conservé, mais un courriel n’a pas pu être envoyé. Réessaie avec la même adresse pour retrouver le même gain.');
    }

    return {
      status: isNewEntry ? 201 : 200,
      body: {
        success: true,
        prize: { id: prize.id, label: prize.label, emoji: prize.emoji },
        code: entry.code,
        claimDeadline: entry.claimDeadline,
        message: 'Ton résultat et ton code ' + entry.code + ' ont été envoyés par courriel. Vérifie aussi tes courriels indésirables (spams).'
      }
    };
  });
}

function sendContactRequest(payload) {
  const limited = enforceRequestLimit_();
  if (limited) {
    return limited;
  }

  const body = payload || {};
  const name = typeof body.name === 'string' ? body.name.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!name || name.length > 160 || email.length > 254 ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) ||
      !message || message.length > 5000) {
    return apiError_(400, 'Entre un nom, un courriel valide et un message de 5 000 caractères maximum.');
  }

  try {
    const preferredDate = cleanText_(body.preferredDate, 80) || 'Non précisée';
    const availabilityWindow = cleanText_(body.availabilityWindow, 120) || 'Non précisée';
    const sessionType = cleanText_(body.sessionType, 120) || 'Non spécifié';
    MailApp.sendEmail({
      to: OWNER_EMAIL,
      replyTo: email,
      subject: 'Nouvelle demande de contact — SkyRift Travel',
      body: [
        'Nom : ' + name,
        'Courriel : ' + email,
        'Type de séance : ' + sessionType,
        'Date souhaitée : ' + preferredDate,
        'Période souhaitée : ' + availabilityWindow,
        '',
        message
      ].join('\n'),
      htmlBody: '<h2>Nouvelle demande de contact</h2>' +
        '<p><strong>Nom :</strong> ' + escapeHtml_(name) + '</p>' +
        '<p><strong>Courriel :</strong> ' + escapeHtml_(email) + '</p>' +
        '<p><strong>Type de séance :</strong> ' + escapeHtml_(sessionType) + '</p>' +
        '<p><strong>Date souhaitée :</strong> ' + escapeHtml_(preferredDate) + '</p>' +
        '<p><strong>Période souhaitée :</strong> ' + escapeHtml_(availabilityWindow) + '</p>' +
        '<p><strong>Message :</strong></p><p>' + escapeHtml_(message).replace(/\n/g, '<br>') + '</p>',
      name: 'SkyRift Travel'
    });
    return {
      status: 200,
      body: { success: true, message: 'Merci ! Votre message a bien été envoyé. SkyRift Travel vous répondra bientôt.' }
    };
  } catch (error) {
    console.error('Échec d’envoi du formulaire de contact : ' + error.message);
    return apiError_(502, 'Le message n’a pas pu être envoyé. Réessaie plus tard ou écris directement à skyriftprod@gmail.com.');
  }
}

function ensureCampaignInitialized_() {
  const properties = PropertiesService.getScriptProperties();
  if (!properties.getProperty(STORE_PROPERTY) ||
      !properties.getProperty(EMAIL_KEY_PROPERTY) ||
      !properties.getProperty(DEADLINE_PROPERTY)) {
    throw new Error('La campagne privée doit être initialisée avant sa publication.');
  }
}

function getEntrySheet_() {
  const spreadsheet = SpreadsheetApp.openById(
    PropertiesService.getScriptProperties().getProperty(STORE_PROPERTY)
  );
  const sheet = spreadsheet.getSheetByName('Gains');
  if (!sheet) {
    throw new Error('Le registre privé de la campagne est introuvable.');
  }
  return sheet;
}

function readEntries_(sheet) {
  const lastRow = sheet.getLastRow();
  if (lastRow < 2) {
    return [];
  }
  return sheet.getRange(2, 1, lastRow - 1, ENTRY_HEADERS.length).getValues().map((row, index) => ({
    rowNumber: index + 2,
    key: String(row[0]),
    prizeId: String(row[1]),
    code: String(row[2]),
    claimDeadline: String(row[3]),
    createdAt: String(row[4]),
    ownerSent: row[5] === true,
    participantSent: row[6] === true
  }));
}

function appendEntry_(sheet, entry) {
  sheet.appendRow([
    entry.key,
    entry.prizeId,
    entry.code,
    entry.claimDeadline,
    entry.createdAt,
    entry.ownerSent,
    entry.participantSent
  ]);
  entry.rowNumber = sheet.getLastRow();
}

function updateEntry_(sheet, entry) {
  sheet.getRange(entry.rowNumber, 1, 1, ENTRY_HEADERS.length).setValues([[
    entry.key,
    entry.prizeId,
    entry.code,
    entry.claimDeadline,
    entry.createdAt,
    entry.ownerSent,
    entry.participantSent
  ]]);
}

function hashEmail_(email) {
  const keyHex = PropertiesService.getScriptProperties().getProperty(EMAIL_KEY_PROPERTY);
  return hmacSha256Hex_(keyHex, email.trim().toLowerCase());
}

// This keeps the campaign's original raw-byte HMAC key compatible with the Node backend.
function utf8Bytes_(text) {
  const bytes = [];
  for (let index = 0; index < text.length; index += 1) {
    let codePoint = text.charCodeAt(index);
    if (codePoint >= 0xd800 && codePoint <= 0xdbff) {
      const next = text.charCodeAt(index + 1);
      if (next >= 0xdc00 && next <= 0xdfff) {
        codePoint = ((codePoint - 0xd800) << 10) + next - 0xdc00 + 0x10000;
        index += 1;
      } else {
        codePoint = 0xfffd;
      }
    } else if (codePoint >= 0xdc00 && codePoint <= 0xdfff) {
      codePoint = 0xfffd;
    }

    if (codePoint < 0x80) {
      bytes.push(codePoint);
    } else if (codePoint < 0x800) {
      bytes.push(0xc0 | (codePoint >> 6), 0x80 | (codePoint & 0x3f));
    } else if (codePoint < 0x10000) {
      bytes.push(0xe0 | (codePoint >> 12), 0x80 | ((codePoint >> 6) & 0x3f), 0x80 | (codePoint & 0x3f));
    } else {
      bytes.push(
        0xf0 | (codePoint >> 18),
        0x80 | ((codePoint >> 12) & 0x3f),
        0x80 | ((codePoint >> 6) & 0x3f),
        0x80 | (codePoint & 0x3f)
      );
    }
  }
  return bytes;
}

function sha256Bytes_(message) {
  const constants = [
    0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
    0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
    0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
    0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
    0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
    0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
    0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
    0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
  ];
  const state = [
    0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a,
    0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
  ];
  const paddedLength = Math.ceil((message.length + 9) / 64) * 64;
  const padded = new Array(paddedLength).fill(0);
  message.forEach((byte, index) => { padded[index] = byte; });
  padded[message.length] = 0x80;
  const bitLength = message.length * 8;
  const highLength = Math.floor(bitLength / 0x100000000);
  const lowLength = bitLength >>> 0;
  for (let index = 0; index < 4; index += 1) {
    padded[paddedLength - 8 + index] = (highLength >>> (24 - index * 8)) & 0xff;
    padded[paddedLength - 4 + index] = (lowLength >>> (24 - index * 8)) & 0xff;
  }

  const rotateRight = (value, amount) => (value >>> amount) | (value << (32 - amount));
  for (let offset = 0; offset < padded.length; offset += 64) {
    const words = new Array(64);
    for (let index = 0; index < 16; index += 1) {
      const position = offset + index * 4;
      words[index] = (
        (padded[position] << 24) |
        (padded[position + 1] << 16) |
        (padded[position + 2] << 8) |
        padded[position + 3]
      ) >>> 0;
    }
    for (let index = 16; index < 64; index += 1) {
      const previous15 = words[index - 15];
      const previous2 = words[index - 2];
      const sigma0 = rotateRight(previous15, 7) ^ rotateRight(previous15, 18) ^ (previous15 >>> 3);
      const sigma1 = rotateRight(previous2, 17) ^ rotateRight(previous2, 19) ^ (previous2 >>> 10);
      words[index] = (words[index - 16] + sigma0 + words[index - 7] + sigma1) >>> 0;
    }

    let [a, b, c, d, e, f, g, h] = state;
    for (let index = 0; index < 64; index += 1) {
      const sum1 = rotateRight(e, 6) ^ rotateRight(e, 11) ^ rotateRight(e, 25);
      const choose = (e & f) ^ (~e & g);
      const temporary1 = (h + sum1 + choose + constants[index] + words[index]) >>> 0;
      const sum0 = rotateRight(a, 2) ^ rotateRight(a, 13) ^ rotateRight(a, 22);
      const majority = (a & b) ^ (a & c) ^ (b & c);
      const temporary2 = (sum0 + majority) >>> 0;
      h = g;
      g = f;
      f = e;
      e = (d + temporary1) >>> 0;
      d = c;
      c = b;
      b = a;
      a = (temporary1 + temporary2) >>> 0;
    }
    const working = [a, b, c, d, e, f, g, h];
    for (let index = 0; index < state.length; index += 1) {
      state[index] = (state[index] + working[index]) >>> 0;
    }
  }

  const digest = [];
  state.forEach((word) => {
    digest.push((word >>> 24) & 0xff, (word >>> 16) & 0xff, (word >>> 8) & 0xff, word & 0xff);
  });
  return digest;
}

function hmacSha256Hex_(keyHex, message) {
  const key = [];
  for (let index = 0; index < keyHex.length; index += 2) {
    key.push(parseInt(keyHex.slice(index, index + 2), 16));
  }
  const block = new Array(64).fill(0);
  key.forEach((byte, index) => { block[index] = byte; });
  const inner = block.map((byte) => byte ^ 0x36);
  const outer = block.map((byte) => byte ^ 0x5c);
  const innerDigest = sha256Bytes_(inner.concat(utf8Bytes_(message)));
  return bytesToHex_(sha256Bytes_(outer.concat(innerDigest)));
}

function bytesToHex_(bytes) {
  return bytes.map((value) => (value & 255).toString(16).padStart(2, '0')).join('');
}

function generatePrizeCode_(entries) {
  const usedCodes = new Set(entries.map((entry) => entry.code));
  for (let attempt = 0; attempt < 26000; attempt += 1) {
    const letter = String.fromCharCode(65 + Math.floor(Math.random() * 26));
    const digits = String(Math.floor(Math.random() * 1000)).padStart(3, '0');
    const code = letter + digits;
    if (!usedCodes.has(code)) {
      return code;
    }
  }
  throw new Error('Tous les codes de gains disponibles sont déjà attribués.');
}

function drawPrize_() {
  let number = Math.floor(Math.random() * 10000);
  for (let index = 0; index < PRIZES.length; index += 1) {
    number -= PRIZES[index].weight;
    if (number < 0) {
      return PRIZES[index];
    }
  }
  throw new Error('Le tirage n’a produit aucun résultat.');
}

function enforceRequestLimit_() {
  const cache = CacheService.getScriptCache();
  const bucket = 'requests:' + Utilities.formatDate(new Date(), 'UTC', 'yyyyMMddHHmm');
  const count = Number(cache.get(bucket) || 0);
  if (count >= 60) {
    return apiError_(429, 'Trop de demandes pour le moment. Réessaie dans une minute.');
  }
  cache.put(bucket, String(count + 1), 120);
  return null;
}

function withScriptLock_(callback) {
  const lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) {
    return apiError_(503, 'La roulette est occupée. Réessaie dans quelques secondes.');
  }
  try {
    return callback();
  } finally {
    lock.releaseLock();
  }
}

function apiError_(status, message) {
  return { status: status, body: { success: false, message: message } };
}

function addCalendarDays_(dateString, days) {
  const parts = dateString.split('-').map(Number);
  return Utilities.formatDate(
    new Date(Date.UTC(parts[0], parts[1] - 1, parts[2] + days, 12)),
    'UTC',
    'yyyy-MM-dd'
  );
}

function cleanText_(value, maximumLength) {
  return typeof value === 'string' ? value.trim().slice(0, maximumLength) : '';
}

function escapeHtml_(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function ownerEmailText_(firstName, lastName, email, sessionType, prize, entry) {
  return [
    'Nouvelle participation à la Roulette Guest',
    'Prénom : ' + firstName,
    'Nom : ' + lastName,
    'Courriel : ' + email,
    'Type de séance : ' + sessionType,
    'Gain : ' + prize.label,
    'Code unique : ' + entry.code,
    'À réclamer avant le : ' + formatDeadline_(entry.claimDeadline),
    'Vérifie les détails des réductions hebdomadaires dans la page de résultat.'
  ].join('\n');
}

function ownerEmailHtml_(firstName, lastName, email, sessionType, prize, entry) {
  return emailFrame_(
    '<h1>Nouvelle participation</h1><table style="width:100%;border-collapse:collapse;line-height:1.8">' +
    emailRow_('Prénom', firstName) +
    emailRow_('Nom', lastName) +
    emailRow_('Courriel', email) +
    emailRow_('Séance souhaitée', sessionType) +
    emailRow_('Gain', prize.emoji + ' ' + prize.label) +
    emailRow_('Code unique', entry.code) +
    emailRow_('Réclamer avant', formatDeadline_(entry.claimDeadline)) +
    '</table>'
  );
}

function participantEmailText_(firstName, sessionType, prize, entry, status) {
  const promotions = status.promotions;
  return [
    'Bonjour ' + firstName + ',',
    '',
    'Merci d’avoir participé à la Roulette Guest de SkyRift Travel.',
    'Votre gain : ' + prize.label + '.',
    'Votre code unique : ' + entry.code + '.',
    'Type de séance choisi : ' + sessionType + '.',
    'Pour profiter de votre gain, contacte-moi avant le ' + formatDeadline_(entry.claimDeadline) + '.',
    'Une séance cette semaine (' + formatDate_(promotions.thisWeek.sessionStart) + ' au ' +
      formatDate_(promotions.thisWeek.sessionEnd) + ') donne 30 % de réduction; la semaine prochaine (' +
      formatDate_(promotions.nextWeek.sessionStart) + ' au ' + formatDate_(promotions.nextWeek.sessionEnd) +
      '), 15 %. Une seule réduction hebdomadaire s’applique et elle se cumule avec le gain roulette.',
    'Les séances promotionnelles ont lieu à Québec ou dans ses environs; tu n’as pas besoin d’y résider.',
    'Si le message ne se trouve pas dans ta boîte de réception, vérifie tes courriels indésirables (spams).',
    '',
    'SkyRift Travel',
    OWNER_EMAIL,
    'Instagram : https://www.instagram.com/skyrift.travel'
  ].join('\n');
}

function participantEmailHtml_(firstName, sessionType, prize, entry, status) {
  const promotions = status.promotions;
  const safePrize = escapeHtml_(prize.emoji + ' ' + prize.label);
  const safeCode = escapeHtml_(entry.code);
  return emailFrame_(
    '<p>Bonjour ' + escapeHtml_(firstName) + ',</p>' +
    '<h1>La roulette vous réserve un gain !</h1>' +
    '<p>Merci d’avoir participé. Voici le résultat de votre tirage :</p>' +
    '<div style="margin:20px 0;padding:22px;border-radius:12px;background:#e8eadc;text-align:center">' +
    '<p style="margin:0 0 8px;color:#69784a;font-size:12px;font-weight:bold;letter-spacing:2px;text-transform:uppercase">Votre gain</p>' +
    '<p style="margin:0;color:#1d3048;font-family:Georgia,serif;font-size:25px">' + safePrize + '</p></div>' +
    '<p style="padding:14px;border:1px dashed #69784a;border-radius:10px;text-align:center">Code unique : ' +
    '<strong style="font-size:21px;letter-spacing:3px">' + safeCode + '</strong></p>' +
    '<p>Séance souhaitée : <strong>' + escapeHtml_(sessionType) + '</strong><br>' +
    'Pour profiter de ton gain, contacte-moi avant le <strong>' +
    escapeHtml_(formatDeadline_(entry.claimDeadline)) + '</strong>.</p>' +
    '<div style="padding:18px;border-left:4px solid #69784a;background:#f5f2e8">' +
    '<p><strong>Et une réduction spéciale s’ajoute à ton gain :</strong></p>' +
    '<p>−30 % pour une séance du ' + escapeHtml_(formatDate_(promotions.thisWeek.sessionStart)) +
    ' au ' + escapeHtml_(formatDate_(promotions.thisWeek.sessionEnd)) + '.</p>' +
    '<p>−15 % pour une séance du ' + escapeHtml_(formatDate_(promotions.nextWeek.sessionStart)) +
    ' au ' + escapeHtml_(formatDate_(promotions.nextWeek.sessionEnd)) + '.</p>' +
    '<p>Une seule réduction hebdomadaire s’applique selon la date de la séance. Les séances promotionnelles se déroulent à Québec et dans ses environs; tu n’as pas besoin d’y résider.</p></div>' +
    '<p>Si ce courriel n’apparaît pas dans ta boîte de réception, vérifie tes courriels indésirables (spams).</p>' +
    '<p>Au plaisir de créer de belles images avec vous,<br><strong>SkyRift Travel</strong></p>'
  );
}

function emailFrame_(content) {
  return '<div style="margin:0;padding:36px 14px;background:#f5f2e8;font-family:Arial,sans-serif;color:#1d3048">' +
    '<div style="max-width:600px;margin:0 auto;padding:32px;background:#fffdf7;border:1px solid #d9ddca;border-radius:18px">' +
    '<p style="margin:0 0 24px;color:#69784a;font-size:13px;font-weight:bold;letter-spacing:3px;text-transform:uppercase">SkyRift Travel · Roulette Guest</p>' +
    content +
    '<hr style="margin:28px 0;border:0;border-top:1px solid #d9ddca">' +
    '<p>Une question ? <a href="mailto:' + OWNER_EMAIL + '">' + OWNER_EMAIL + '</a><br>' +
    'Instagram : <a href="https://www.instagram.com/skyrift.travel">@skyrift.travel</a></p></div></div>';
}

function emailRow_(label, value) {
  return '<tr><td style="padding:6px 0;color:#69784a;font-weight:bold">' +
    escapeHtml_(label) + '</td><td>' + escapeHtml_(value) + '</td></tr>';
}

function formatDate_(dateString) {
  const parts = dateString.split('-').map(Number);
  return Utilities.formatDate(
    new Date(Date.UTC(parts[0], parts[1] - 1, parts[2], 12)),
    'America/Toronto',
    'd MMMM'
  );
}

function formatDeadline_(deadline) {
  return Utilities.formatDate(new Date(deadline), 'America/Toronto', 'd MMMM yyyy à HH:mm');
}
