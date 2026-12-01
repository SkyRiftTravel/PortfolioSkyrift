const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const privateCampaignPath = path.resolve(projectRoot, '..', '.skyrift-private', 'roulette-campaign.json');
const photoDirectory = path.join(projectRoot, 'images', 'portfolio');
const photoIds = JSON.parse(fs.readFileSync(path.join(__dirname, 'photo-file-ids.json'), 'utf8'));

const readSource = (name) => fs.readFileSync(path.join(projectRoot, name), 'utf8');
const extractBody = (html, fileName) => {
  const match = html.match(/<body(?:\s+class="([^"]*)")?[^>]*>([\s\S]*?)<\/body>/i);
  if (!match) {
    throw new Error(`Impossible d’extraire le contenu HTML de ${fileName}.`);
  }
  return { bodyClass: match[1] || '', content: match[2] };
};

const localPhotoFiles = fs.readdirSync(photoDirectory).filter((name) => /\.jpe?g$/i.test(name)).sort();
const mappedPhotoFiles = Object.keys(photoIds).sort();
if (JSON.stringify(localPhotoFiles) !== JSON.stringify(mappedPhotoFiles)) {
  throw new Error('Les 26 photos locales et leurs identifiants Drive ne correspondent pas.');
}
if (localPhotoFiles.length !== 26) {
  throw new Error(`26 photos sont attendues; ${localPhotoFiles.length} ont été trouvées.`);
}
for (const [name, id] of Object.entries(photoIds)) {
  if (!/^[\w-]{20,}$/.test(id)) {
    throw new Error(`L’identifiant Drive de ${name} est invalide.`);
  }
}

const replaceSiteLinks = (html) => html
  .replace(/href="(?:\/)?roulette\.html"/g, 'href="__APP_URL__?page=roulette" target="_top"')
  .replace(/href="\.?\/(#contact)?"/g, (_match, fragment = '') => `href="__APP_URL__${fragment}" target="_top"`)
  .replace(/(src|data-full)="images\/portfolio\/(thumbs\/)?([^"\/?]+)(?:\?v=\w+)?"/g, (_match, attribute, thumbs, encodedName) => {
    let name;
    try {
      name = decodeURIComponent(encodedName);
    } catch (error) {
      throw new Error(`Un nom d’image du portfolio n’est pas encodé correctement: ${encodedName}`);
    }
    const id = photoIds[name];
    if (!id) {
      throw new Error(`Aucun identifiant Drive n’est configuré pour ${name}.`);
    }
    return `${attribute}="https://drive.google.com/thumbnail?id=${id}&amp;sz=${thumbs ? 'w1000' : 'w1600'}"`;
  });

const stripLocalScripts = (html) => html.replace(
  /^\s*<script\s+src="(?:api-bridge|campaign|script|roulette)\.js(?:\?v=[^"]*)?"><\/script>\s*$/gim,
  ''
);

const home = extractBody(readSource('index.html'), 'index.html');
const roulette = extractBody(readSource('roulette.html'), 'roulette.html');
const homeHtml = replaceSiteLinks(stripLocalScripts(home.content));
const rouletteHtml = replaceSiteLinks(stripLocalScripts(roulette.content));
const styles = `${readSource('styles.css')}\n${readSource('roulette.css')}`;
const siteTemplate = `<!DOCTYPE html>
<html lang="fr">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta name="theme-color" content="#f5f2e8">
  <meta name="description" content="SkyRift Travel — photographie de concerts, portraits et séances urbex à Québec et Lévis.">
  <title><?= page === 'roulette' ? 'Roulette Guest | SkyRift Travel' : 'SkyRift Travel | Photographe Québec' ?></title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Fraunces:wght@500;600;700&family=Inter:wght@400;500;600;700&display=swap" rel="stylesheet">
  <style><?!= include('Styles'); ?></style>
</head>
<body class="<?= page === 'roulette' ? 'roulette-page' : '' ?>">
<? if (page === 'roulette') { ?>
  <?!= include('Roulette').replace(/__APP_URL__/g, appUrl); ?>
<? } else { ?>
  <?!= include('Home').replace(/__APP_URL__/g, appUrl); ?>
<? } ?>
  <script><?!= include('ApiBridge'); ?></script>
  <script><?!= include('Campaign'); ?></script>
<? if (page === 'roulette') { ?>
  <script><?!= include('RouletteClient'); ?></script>
<? } else { ?>
  <script><?!= include('PortfolioClient'); ?></script>
<? } ?>
</body>
</html>`;

const htmlFiles = {
  'Site.html': siteTemplate,
  'Home.html': homeHtml,
  'Roulette.html': rouletteHtml,
  'Styles.html': styles,
  'Campaign.html': readSource('campaign.js'),
  'PortfolioClient.html': readSource('script.js'),
  'RouletteClient.html': readSource('roulette.js')
};
for (const [name, content] of Object.entries(htmlFiles)) {
  fs.writeFileSync(path.join(__dirname, name), content, 'utf8');
}

const apiBridge = `(() => {
  const apiMethods = {
    '/api/roulette/status': { method: 'getRouletteStatus', hasPayload: false },
    '/api/roulette/participate': { method: 'participateInRoulette', hasPayload: true },
    '/api/contact': { method: 'sendContactRequest', hasPayload: true }
  };

  window.fetch = (input, options = {}) => {
    const url = typeof input === 'string' ? input : input.url;
    const route = apiMethods[url];
    if (!route) {
      return Promise.reject(new Error('Cette ressource n’est pas disponible dans le site hébergé.'));
    }

    let payload;
    if (route.hasPayload) {
      try {
        payload = JSON.parse(options.body || '{}');
      } catch (_error) {
        return Promise.reject(new Error('Le contenu envoyé au service est invalide.'));
      }
    }

    return new Promise((resolve, reject) => {
      const runner = google.script.run
        .withSuccessHandler((result) => resolve({
          ok: result.status >= 200 && Math.floor(result.status / 100) === 2,
          status: result.status,
          json: () => Promise.resolve(result.body)
        }))
        .withFailureHandler((error) => reject(new Error(error.message || 'Le service est temporairement indisponible.')));

      if (route.hasPayload) {
        runner[route.method](payload);
      } else {
        runner[route.method]();
      }
    });
  };
})();`;
fs.writeFileSync(path.join(__dirname, 'ApiBridge.html'), apiBridge, 'utf8');

if (process.argv.includes('--prepare-bootstrap')) {
  if (!fs.existsSync(privateCampaignPath)) {
    throw new Error('Le fichier privé de campagne est absent; aucune migration n’a été créée.');
  }
  const campaign = JSON.parse(fs.readFileSync(privateCampaignPath, 'utf8'));
  if (!/^[a-f0-9]{64}$/i.test(campaign.emailKey || '') ||
      !Number.isFinite(Date.parse(campaign.deadline)) ||
      !campaign.entries ||
      typeof campaign.entries !== 'object') {
    throw new Error('Le fichier privé de campagne ne correspond pas au format attendu.');
  }

  const entries = Object.entries(campaign.entries);
  const usedCodes = new Set();
  const testAddressHash = crypto.createHmac('sha256', Buffer.from(campaign.emailKey, 'hex'))
    .update('lucas.soyer06@gmail.com')
    .digest('hex');

  const migratedEntries = entries.map(([storedKey, entry]) => {
    const emailHash = storedKey.slice(0, 64);
    if (!/^[a-f0-9]{64}$/i.test(emailHash) ||
        (storedKey.length !== 64 && !/^[a-f0-9]{64}:[A-Z]\d{3}$/i.test(storedKey))) {
      throw new Error('Une participation existante a une empreinte invalide; migration interrompue.');
    }
    const keyCode = storedKey.slice(65);
    if (keyCode && entry.code && keyCode !== entry.code) {
      throw new Error('Le code d’une participation test ne correspond pas à son identifiant; migration interrompue.');
    }
    let code = entry.code || keyCode;
    if (/^[A-Z]\d{3}$/.test(code || '')) {
      if (usedCodes.has(code)) {
        throw new Error('Deux participations existantes utilisent le même code; migration interrompue.');
      }
      usedCodes.add(code);
    } else {
      do {
        code = `${String.fromCharCode(65 + crypto.randomInt(26))}${String(crypto.randomInt(1000)).padStart(3, '0')}`;
      } while (usedCodes.has(code));
      usedCodes.add(code);
    }

    const isTestAddress = emailHash === testAddressHash;
    return {
      key: isTestAddress ? `${emailHash}:${code}` : emailHash,
      prizeId: entry.prizeId,
      code,
      claimDeadline: entry.claimDeadline,
      createdAt: entry.createdAt,
      ownerSent: Boolean(entry.ownerSent),
      participantSent: Boolean(entry.participantSent)
    };
  });

  const seed = {
    emailKey: campaign.emailKey,
    deadline: campaign.deadline,
    entries: migratedEntries
  };
  const bootstrap = `function getInitialCampaignSeed_() {
  return ${JSON.stringify(seed)};
}
`;
  fs.writeFileSync(path.join(__dirname, 'Bootstrap.js'), bootstrap, 'utf8', { mode: 0o600 });
}

if (!homeHtml.includes('St Roch XP Festival')) {
  throw new Error('La référence St Roch XP Festival est absente de la page générée.');
}
console.log('Pages Apps Script générées; 26 images et les liens internes ont été vérifiés.');
