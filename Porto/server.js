const express = require('express');
const nodemailer = require('nodemailer');
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
require('dotenv').config();

const app = express();
const port = Number(process.env.PORT) || 3000;
const campaignDurationMs = 10 * 24 * 60 * 60 * 1000;
const bookingClaimDurationMs = 14 * 24 * 60 * 60 * 1000;
const repeatableTestEmail = 'lucas.soyer06@gmail.com';
const campaignDirectory = path.resolve(
  process.env.CAMPAIGN_DATA_DIR || path.join(__dirname, '..', '.skyrift-private')
);
const campaignFile = path.join(campaignDirectory, 'roulette-campaign.json');
const sessionTypes = new Set([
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
const prizes = [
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
const totalPrizeWeight = prizes.reduce((sum, prize) => sum + prize.weight, 0);
const escapeHtml = (value) =>
  String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

if (totalPrizeWeight !== 10000) {
  throw new Error(`Les probabilités de la roulette totalisent ${totalPrizeWeight / 100} %, au lieu de 100 %.`);
}

fs.mkdirSync(campaignDirectory, { recursive: true });

const loadCampaign = () => {
  if (!fs.existsSync(campaignFile)) {
    const initialState = {
      deadline: new Date(Date.now() + campaignDurationMs).toISOString(),
      emailKey: crypto.randomBytes(32).toString('hex'),
      entries: {}
    };
    persistCampaign(initialState);
    return initialState;
  }

  const savedState = JSON.parse(fs.readFileSync(campaignFile, 'utf8'));
  if (
    typeof savedState.deadline !== 'string' ||
    !Number.isFinite(Date.parse(savedState.deadline)) ||
    typeof savedState.emailKey !== 'string' ||
    !/^[a-f0-9]{64}$/i.test(savedState.emailKey) ||
    !savedState.entries ||
    typeof savedState.entries !== 'object' ||
    Array.isArray(savedState.entries)
  ) {
    throw new Error('Le fichier persistant de la campagne est invalide.');
  }
  return savedState;
};

const persistCampaign = (state) => {
  const temporaryFile = `${campaignFile}.${process.pid}.tmp`;
  fs.writeFileSync(temporaryFile, JSON.stringify(state), { mode: 0o600 });
  fs.renameSync(temporaryFile, campaignFile);
};

const campaign = loadCampaign();
const campaignStartTime = Number.isFinite(Date.parse(campaign.startedAt))
  ? Date.parse(campaign.startedAt)
  : Date.parse(campaign.deadline) - campaignDurationMs;
const datePartsFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'America/Toronto',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit'
});
const localDateString = (timestamp) => {
  const parts = Object.fromEntries(
    datePartsFormatter.formatToParts(new Date(timestamp)).map(({ type, value }) => [type, value])
  );
  return `${parts.year}-${parts.month}-${parts.day}`;
};
const localDateTime = (dateString) => new Date(`${dateString}T12:00:00Z`);
const addCalendarDays = (dateString, days) => {
  const [year, month, day] = dateString.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
};
const campaignStartDate = localDateString(campaignStartTime);
const promoBookingDeadline = new Date(campaignStartTime + 7 * 24 * 60 * 60 * 1000).toISOString();
const promotions = {
  thisWeek: {
    percent: 30,
    sessionStart: campaignStartDate,
    sessionEnd: addCalendarDays(campaignStartDate, 6),
    bookingDeadline: promoBookingDeadline
  },
  nextWeek: {
    percent: 15,
    sessionStart: addCalendarDays(campaignStartDate, 7),
    sessionEnd: addCalendarDays(campaignStartDate, 13),
    bookingDeadline: promoBookingDeadline
  }
};

app.use(express.json({ limit: '1mb' }));
app.get(['/server.js', '/package.json', '/package-lock.json'], (req, res) => {
  res.sendStatus(404);
});
app.use(express.static(__dirname));

app.get('/health', (req, res) => {
  res.json({ status: 'ok' });
});

app.get('/api/roulette/status', (req, res) => {
  const deadline = Date.parse(campaign.deadline);
  res.json({
    deadline: campaign.deadline,
    serverTime: new Date().toISOString(),
    promotions,
    bookingDeadline: promoBookingDeadline,
    closed: Date.now() >= deadline
  });
});

app.post('/api/contact', async (req, res) => {
  const { name, email, sessionType, preferredDate, availabilityWindow, message } = req.body || {};

  if (!name || !email || !message) {
    return res.status(400).json({
      success: false,
      message: 'Nom, email et message sont requis.'
    });
  }

  const smtpUser = process.env.EMAIL_USER;
  const smtpPass = process.env.EMAIL_PASS;
  const destination = process.env.EMAIL_TO || smtpUser;

  if (!smtpUser || !smtpPass) {
    return res.status(503).json({
      success: false,
      message: 'Le serveur email n’est pas configuré. Ajoute EMAIL_USER et EMAIL_PASS dans le fichier .env.'
    });
  }

  try {
    const requestedDate = preferredDate || 'Non précisée';
    const requestedWindow = availabilityWindow || 'Non précisée';
    const safeMessage = escapeHtml(message).replace(/\n/g, '<br>');

    const transporter = nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: Number(process.env.SMTP_PORT) || 587,
      secure: process.env.SMTP_SECURE === 'true' || Number(process.env.SMTP_PORT) === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass
      }
    });

    const mailHtml = `
      <h2>Nouvelle demande de contact</h2>
      <p><strong>Nom :</strong> ${escapeHtml(name)}</p>
      <p><strong>Email :</strong> ${escapeHtml(email)}</p>
      <p><strong>Type de séance :</strong> ${escapeHtml(sessionType || 'Non spécifié')}</p>
      <p><strong>Date souhaitée :</strong> ${escapeHtml(requestedDate)}</p>
      <p><strong>Période souhaitée :</strong> ${escapeHtml(requestedWindow)}</p>
      <p><strong>Message :</strong></p>
      <p>${safeMessage}</p>
    `;

    await transporter.sendMail({
      from: `"SkyRift Travel" <${smtpUser}>`,
      to: destination,
      replyTo: email,
      subject: `Nouvelle demande de séance — ${sessionType || 'Contact'}`,
      text: `Nom: ${name}\nEmail: ${email}\nType de séance: ${sessionType || 'Non spécifié'}\nDate souhaitée: ${requestedDate}\nPériode souhaitée: ${requestedWindow}\n\nMessage:\n${message}`,
      html: mailHtml
    });

    return res.json({
      success: true,
      message: 'Votre demande a bien été envoyée. SkyRift Travel vous répondra rapidement.'
    });
  } catch (error) {
    console.error('Erreur d’envoi d’email :', error);
    return res.status(500).json({
      success: false,
      message: 'Une erreur est survenue lors de l’envoi. Vérifie les identifiants SMTP Gmail.'
    });
  }
});

const makeTransporter = () => {
  const smtpUser = process.env.EMAIL_USER;
  const smtpPass = process.env.EMAIL_PASS;
  const smtpPort = Number(process.env.SMTP_PORT) || 587;

  return {
    smtpUser,
    destination: process.env.EMAIL_TO || smtpUser,
    transporter: nodemailer.createTransport({
      host: process.env.SMTP_HOST || 'smtp.gmail.com',
      port: smtpPort,
      secure: process.env.SMTP_SECURE === 'true' || smtpPort === 465,
      auth: {
        user: smtpUser,
        pass: smtpPass
      }
    })
  };
};

const drawPrize = () => {
  let winningNumber = crypto.randomInt(totalPrizeWeight);
  for (const prize of prizes) {
    winningNumber -= prize.weight;
    if (winningNumber < 0) {
      return prize;
    }
  }
  throw new Error('Le tirage de la roulette n’a produit aucun résultat.');
};

const generatePrizeCode = () => {
  const usedCodes = new Set(
    Object.values(campaign.entries)
      .map((entry) => entry.code)
      .filter((code) => typeof code === 'string' && /^[A-Z]\d{3}$/.test(code))
  );

  for (let attempt = 0; attempt < 26000; attempt += 1) {
    const code = `${String.fromCharCode(65 + crypto.randomInt(26))}${String(crypto.randomInt(1000)).padStart(3, '0')}`;
    if (!usedCodes.has(code)) {
      return code;
    }
  }
  throw new Error('Tous les codes uniques de gain sont épuisés.');
};

const rouletteEmails = ({ entry, prize, deadline, smtpUser, destination }) => {
  const safeFirstName = escapeHtml(entry.firstName);
  const safeLastName = escapeHtml(entry.lastName);
  const safeEmail = escapeHtml(entry.email);
  const safeSessionType = escapeHtml(entry.sessionType);
  const safePrize = escapeHtml(prize.label);
  const safeCode = escapeHtml(entry.code);
  const safeDeadline = escapeHtml(
    new Date(deadline).toLocaleString('fr-CA', {
      timeZone: 'America/Toronto',
      dateStyle: 'long',
      timeStyle: 'short'
    })
  );
  const formatDate = (dateString) =>
    localDateTime(dateString).toLocaleDateString('fr-CA', {
      day: 'numeric',
      month: 'long',
      timeZone: 'America/Toronto'
    });
  const safeThisWeekRange = escapeHtml(
    `${formatDate(promotions.thisWeek.sessionStart)} au ${formatDate(promotions.thisWeek.sessionEnd)}`
  );
  const safeNextWeekRange = escapeHtml(
    `${formatDate(promotions.nextWeek.sessionStart)} au ${formatDate(promotions.nextWeek.sessionEnd)}`
  );
  const frame = (content) => `
    <div style="margin:0;padding:36px 14px;background:#f5f2e8;font-family:Arial,sans-serif;color:#1d3048">
      <div style="max-width:600px;margin:0 auto;padding:36px;background:#fffdf7;border:1px solid #d9ddca;border-radius:18px">
        <p style="margin:0 0 24px;color:#69784a;font-size:13px;font-weight:bold;letter-spacing:3px;text-transform:uppercase">SkyRift Travel · Roulette Guest</p>
        ${content}
        <hr style="margin:30px 0;border:0;border-top:1px solid #d9ddca">
        <p style="margin:0;color:#536171;font-size:14px;line-height:1.7">
          Une question ? <a href="mailto:skyriftprod@gmail.com" style="color:#52643a">skyriftprod@gmail.com</a><br>
          Instagram : <a href="https://www.instagram.com/skyrift.travel" style="color:#52643a">@skyrift.travel</a>
        </p>
      </div>
    </div>`;

  return {
    owner: {
      from: `"SkyRift Travel" <${smtpUser}>`,
      to: destination,
      replyTo: entry.email,
      subject: 'Roulette Guest',
      text: [
        'Nouvelle participation à la Roulette Guest',
        `Prénom : ${entry.firstName}`,
        `Nom : ${entry.lastName}`,
        `Email : ${entry.email}`,
        `Type de séance : ${entry.sessionType}`,
        `Résultat : ${prize.label}`,
        `Code unique du gain : ${entry.code}`,
        `Date limite pour réclamer le gain : ${new Date(deadline).toLocaleString('fr-CA', { timeZone: 'America/Toronto' })}`,
        `Offre séance cette semaine (${safeThisWeekRange}) : -30 %, réservation avant la séance.`,
        `Offre séance la semaine prochaine (${safeNextWeekRange}) : -15 %, réservation dans les 7 jours.`,
        'Une seule de ces deux réductions hebdomadaires s’applique à la séance choisie; elle peut se cumuler avec le gain Roulette Guest.',
        'Pour les séances promotionnelles des 14 prochains jours, le lieu doit être à Québec ou dans ses environs; aucune résidence à Québec n’est exigée.'
      ].join('\n'),
      html: frame(`
        <h1 style="margin:0 0 20px;font-family:Georgia,serif;font-size:34px;font-weight:normal">Nouvelle participation</h1>
        <table style="width:100%;border-collapse:collapse;font-size:15px;line-height:1.8">
          <tr><td style="padding:6px 0;color:#69784a;font-weight:bold">Prénom</td><td>${safeFirstName}</td></tr>
          <tr><td style="padding:6px 0;color:#69784a;font-weight:bold">Nom</td><td>${safeLastName}</td></tr>
          <tr><td style="padding:6px 0;color:#69784a;font-weight:bold">Courriel</td><td>${safeEmail}</td></tr>
          <tr><td style="padding:6px 0;color:#69784a;font-weight:bold">Séance souhaitée</td><td>${safeSessionType}</td></tr>
          <tr><td style="padding:6px 0;color:#69784a;font-weight:bold">Gain</td><td>${safePrize}</td></tr>
          <tr><td style="padding:6px 0;color:#69784a;font-weight:bold">Code unique</td><td>${safeCode}</td></tr>
          <tr><td style="padding:6px 0;color:#69784a;font-weight:bold">Réclamer le gain avant</td><td>${safeDeadline}</td></tr>
        </table>`)
    },
    participant: {
      from: `"SkyRift Travel" <${smtpUser}>`,
      to: entry.email,
      replyTo: 'skyriftprod@gmail.com',
      subject: 'Votre résultat à la Roulette Guest',
      text: [
        `Bonjour ${entry.firstName},`,
        '',
        'Merci d’avoir participé à la Roulette Guest de SkyRift Travel.',
        `Votre gain : ${prize.label}.`,
        `Votre code unique de gain : ${entry.code}.`,
        `Type de séance choisi : ${entry.sessionType}.`,
        `Pour profiter de votre gain, contacte-moi avant le ${safeDeadline}. Toute réservation confirmée est ferme et non annulable.`,
        `Réduction supplémentaire, cumulable avec ton gain roulette : 30 % pour une séance du ${safeThisWeekRange}, à réserver avant la séance; ou 15 % pour une séance du ${safeNextWeekRange}, à réserver dans les 7 jours. Une seule de ces deux réductions hebdomadaires s’applique selon la date de la séance.`,
        'Pour ces séances promotionnelles, le lieu doit être à Québec ou dans ses environs; tu n’as pas besoin d’y résider.',
        'Le gain roulette n’est pas cumulable avec d’autres gains ou offres que ces deux réductions hebdomadaires.',
        'Si vous ne trouvez pas ce message dans votre boîte de réception, pensez à vérifier vos courriels indésirables (spams).',
        '',
        'Au plaisir de créer de belles images avec vous !',
        'SkyRift Travel',
        'skyriftprod@gmail.com',
        'Instagram : https://www.instagram.com/skyrift.travel'
      ].join('\n'),
      html: frame(`
        <p style="margin:0 0 10px;color:#536171;font-size:16px">Bonjour ${safeFirstName},</p>
        <h1 style="margin:0 0 16px;font-family:Georgia,serif;font-size:34px;font-weight:normal">La roulette vous réserve un gain !</h1>
        <p style="margin:0 0 22px;color:#536171;font-size:15px;line-height:1.7">Merci d’avoir participé. Voici le résultat de votre tirage :</p>
        <div style="margin:0 0 22px;padding:22px;border-radius:12px;background:#e8eadc;text-align:center">
          <p style="margin:0 0 8px;color:#69784a;font-size:12px;font-weight:bold;letter-spacing:2px;text-transform:uppercase">Votre gain</p>
          <p style="margin:0;color:#1d3048;font-family:Georgia,serif;font-size:25px;line-height:1.35">${safePrize}</p>
        </div>
        <p style="margin:0 0 22px;padding:14px;border:1px dashed #69784a;border-radius:10px;color:#1d3048;font-size:15px">
          Code unique de votre gain : <strong style="font-size:21px;letter-spacing:3px">${safeCode}</strong>
        </p>
        <p style="margin:0 0 16px;color:#536171;font-size:14px;line-height:1.7">
          Séance souhaitée : <strong style="color:#1d3048">${safeSessionType}</strong><br>
          Pour profiter de ton gain, contacte-moi avant le <strong style="color:#1d3048">${safeDeadline}</strong>.
          Toute réservation confirmée est ferme et non annulable.
        </p>
        <div style="margin:0 0 20px;padding:18px;border-left:4px solid #69784a;background:#f5f2e8">
          <p style="margin:0 0 8px;color:#1d3048;font-size:14px;font-weight:bold">Et une réduction spéciale s’ajoute à ton gain Roulette Guest :</p>
          <p style="margin:0 0 7px;color:#536171;font-size:13px;line-height:1.6"><strong style="color:#1d3048">−30 %</strong> pour une séance du ${safeThisWeekRange}, à réserver avant la séance.</p>
          <p style="margin:0 0 7px;color:#536171;font-size:13px;line-height:1.6"><strong style="color:#1d3048">−15 %</strong> pour une séance du ${safeNextWeekRange}, à réserver dans les 7 jours.</p>
          <p style="margin:8px 0 0;color:#536171;font-size:12px;line-height:1.6">Une seule réduction hebdomadaire s’applique selon la date de la séance. Pour ces séances promotionnelles, le lieu doit être à Québec ou dans ses environs; tu n’as pas besoin d’y résider.</p>
        </div>
        <p style="margin:0 0 16px;color:#536171;font-size:13px;line-height:1.6">Le gain Roulette Guest ne se cumule pas avec d’autres offres que ces deux réductions hebdomadaires. Toute réservation confirmée est ferme et non annulable.</p>
        <p style="margin:0 0 16px;color:#536171;font-size:13px;line-height:1.6">Si ce courriel n’apparaît pas dans votre boîte de réception, pensez à vérifier le dossier des courriels indésirables (spams).</p>
        <p style="margin:24px 0 0">
          <a href="mailto:skyriftprod@gmail.com?subject=R%C3%A9servation%20Roulette%20Guest" style="display:inline-block;padding:13px 20px;border-radius:999px;background:#1d3048;color:#fffdf7;font-size:14px;font-weight:bold;text-decoration:none">Réserver ma séance</a>
        </p>
        <p style="margin:22px 0 0;color:#536171;font-size:14px;line-height:1.7">Au plaisir de créer de belles images avec vous,<br><strong style="color:#1d3048">SkyRift Travel</strong></p>`)
    }
  };
};

let participationQueue = Promise.resolve();

app.post('/api/roulette/participate', async (req, res) => {
  const body = req.body || {};
  const firstName = typeof body.firstName === 'string' ? body.firstName.trim() : '';
  const lastName = typeof body.lastName === 'string' ? body.lastName.trim() : '';
  const email = typeof body.email === 'string' ? body.email.trim() : '';
  const sessionType = typeof body.sessionType === 'string' ? body.sessionType.trim() : '';

  if (!firstName || firstName.length > 80 || !lastName || lastName.length > 80) {
    return res.status(400).json({ success: false, message: 'Entre un prénom et un nom valides.' });
  }
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return res.status(400).json({ success: false, message: 'Entre une adresse courriel valide.' });
  }
  if (!sessionTypes.has(sessionType)) {
    return res.status(400).json({ success: false, message: 'Choisis le type de séance qui t’intéresse.' });
  }
  if (body.ageConfirmed !== true) {
    return res.status(400).json({
      success: false,
      message: 'Confirme que tu as 18 ans ou plus.'
    });
  }
  if (body.locationConfirmed !== true) {
    return res.status(400).json({
      success: false,
      message: 'Confirme que tu as pris connaissance des lieux des séances promotionnelles.'
    });
  }

  const smtpUser = process.env.EMAIL_USER;
  const smtpPass = process.env.EMAIL_PASS;
  if (!smtpUser || !smtpPass) {
    return res.status(503).json({
      success: false,
      message: 'Le service de courriel est temporairement indisponible. Réessaie plus tard.'
    });
  }

  const normalizedEmail = email.toLowerCase();
  const canRepeat = normalizedEmail === repeatableTestEmail;
  const emailHash = crypto
    .createHmac('sha256', Buffer.from(campaign.emailKey, 'hex'))
    .update(normalizedEmail)
    .digest('hex');

  const processParticipation = async () => {
    const pendingTestEntryKey = canRepeat
      ? Object.keys(campaign.entries).find((key) => {
          const candidate = campaign.entries[key];
          return (
            key.startsWith(`${emailHash}:`) &&
            candidate.email?.toLowerCase() === normalizedEmail &&
            (!candidate.ownerSent || !candidate.participantSent)
          );
        })
      : undefined;
    let entry = canRepeat
      ? pendingTestEntryKey ? campaign.entries[pendingTestEntryKey] : undefined
      : campaign.entries[emailHash];
    const isNewEntry = !entry;
    if (entry && entry.ownerSent && entry.participantSent && /^[A-Z]\d{3}$/.test(entry.code || '')) {
      const previousPrize = prizes.find((item) => item.id === entry.prizeId);
      if (!previousPrize) {
        throw new Error('Le résultat enregistré de cette participation est invalide.');
      }
      return {
        status: 200,
        body: {
          success: true,
          alreadyEntered: true,
          prize: {
            id: previousPrize.id,
            label: previousPrize.label,
            emoji: previousPrize.emoji
          },
          code: entry.code,
          claimDeadline: entry.claimDeadline,
          message: 'Cette adresse a déjà participé : voici le même gain, sans nouveau tirage. Le courriel du premier résultat reste valable.'
        }
      };
    }
    if (isNewEntry && Date.now() >= Date.parse(campaign.deadline)) {
      return {
        status: 410,
        body: { success: false, message: 'La période de participation est terminée.' }
      };
    }

    if (!entry) {
      const prize = drawPrize();
      entry = {
        firstName,
        lastName,
        email,
        sessionType,
        prizeId: prize.id,
        code: generatePrizeCode(),
        claimDeadline: new Date(Date.now() + bookingClaimDurationMs).toISOString(),
        createdAt: new Date().toISOString(),
        ownerSent: false,
        participantSent: false
      };
      campaign.entries[canRepeat ? `${emailHash}:${entry.code}` : emailHash] = entry;
      persistCampaign(campaign);
    } else if (!entry.code || !/^[A-Z]\d{3}$/.test(entry.code)) {
      entry.code = generatePrizeCode();
      entry.firstName = firstName;
      entry.lastName = lastName;
      entry.email = email;
      entry.sessionType = sessionType;
      entry.ownerSent = false;
      entry.participantSent = false;
      persistCampaign(campaign);
    }

    const prize = prizes.find((item) => item.id === entry.prizeId);
    if (!prize) {
      throw new Error('Le résultat enregistré de cette participation est invalide.');
    }
    const { transporter, destination } = makeTransporter();
    const emailContent = rouletteEmails({
      entry,
      prize,
      deadline: entry.claimDeadline,
      smtpUser,
      destination
    });

    try {
      if (!entry.ownerSent) {
        await transporter.sendMail(emailContent.owner);
        entry.ownerSent = true;
        persistCampaign(campaign);
      }
      if (!entry.participantSent) {
        await transporter.sendMail(emailContent.participant);
        entry.participantSent = true;
        persistCampaign(campaign);
      }
    } catch (error) {
      console.error('Erreur d’envoi des courriels de la roulette :', error);
      return {
        status: 502,
        body: {
          success: false,
          message: 'Le tirage est conservé, mais un courriel de confirmation n’a pas pu être envoyé. Réessaie avec la même adresse pour recevoir le même résultat.'
        }
      };
    }

    entry.firstName = null;
    entry.lastName = null;
    entry.email = null;
    entry.sessionType = null;
    persistCampaign(campaign);

    return {
      status: isNewEntry ? 201 : 200,
      body: {
        success: true,
        prize: {
          id: prize.id,
          label: prize.label,
          emoji: prize.emoji
        },
        code: entry.code,
        claimDeadline: entry.claimDeadline,
        message: `Ton résultat et ton code ${entry.code} ont été envoyés par courriel. Vérifie aussi tes courriels indésirables (spams).`
      }
    };
  };

  const queuedParticipation = participationQueue.then(processParticipation);
  participationQueue = queuedParticipation.catch((error) => {
    console.error('Erreur de traitement de la roulette :', error);
  });

  try {
    const result = await queuedParticipation;
    return res.status(result.status).json(result.body);
  } catch (error) {
    console.error('Erreur de participation à la roulette :', error);
    return res.status(500).json({
      success: false,
      message: 'Une erreur est survenue pendant le tirage. Aucun nouveau résultat ne sera attribué à cette adresse.'
    });
  }
});

app.get('*', (req, res) => {
  res.sendFile(path.join(__dirname, 'index.html'));
});

app.listen(port, () => {
  console.log(`Serveur démarré sur http://localhost:${port}`);
  console.log('Configure les variables EMAIL_USER et EMAIL_PASS avant d’envoyer le formulaire.');
});
