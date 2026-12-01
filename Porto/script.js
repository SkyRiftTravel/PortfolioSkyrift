const revealElements = document.querySelectorAll('.reveal');
const filterButtons = document.querySelectorAll('.filter');
const galleryItems = document.querySelectorAll('.gallery-item');
const lightbox = document.getElementById('lightbox');
const lightboxImage = document.getElementById('lightbox-image');
const lightboxTitle = document.getElementById('lightbox-title');
const lightboxSubtitle = document.getElementById('lightbox-subtitle');
const lightboxClose = document.querySelector('.lightbox-close');
const bookingForm = document.getElementById('booking-form');
const formStatus = document.querySelector('.form-status');
const yearElement = document.getElementById('year');

if (yearElement) {
  yearElement.textContent = new Date().getFullYear();
}

if ('IntersectionObserver' in window && revealElements.length > 0) {
  const revealObserver = new IntersectionObserver(
    (entries) => {
      entries.forEach((entry) => {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-visible');
          revealObserver.unobserve(entry.target);
        }
      });
    },
    { threshold: 0.16 }
  );

  document.documentElement.classList.add('scroll-reveals-enabled');
  revealElements.forEach((element) => revealObserver.observe(element));
  window.setTimeout(() => {
    revealElements.forEach((element) => element.classList.add('is-visible'));
  }, 1800);
} else {
  revealElements.forEach((element) => element.classList.add('is-visible'));
}

filterButtons.forEach((button) => {
  button.addEventListener('click', () => {
    const selectedFilter = button.dataset.filter;

    filterButtons.forEach((item) => {
      const isSelected = item === button;
      item.classList.toggle('is-active', isSelected);
      item.setAttribute('aria-pressed', String(isSelected));
    });

    galleryItems.forEach((item) => {
      const itemCategory = item.dataset.category;
      const shouldShow = selectedFilter === 'all' || itemCategory === selectedFilter;
      item.classList.toggle('is-hidden', !shouldShow);
    });
  });
});

const openLightbox = (card) => {
  const imageElement = card.querySelector('img');
  const category = card.querySelector('figcaption span')?.textContent.trim() || 'Portfolio';

  if (!imageElement) return;

  // Affiche d’abord la miniature déjà chargée, puis la photo originale dès qu’elle est prête.
  const fullSource = imageElement.dataset.full;
  lightboxImage.src = imageElement.currentSrc || imageElement.src;
  lightboxImage.alt = imageElement.alt;
  lightboxImage.dataset.pending = fullSource || '';
  if (fullSource) {
    const fullImage = new Image();
    fullImage.onload = () => {
      if (lightbox.classList.contains('is-open') && lightboxImage.dataset.pending === fullSource) {
        lightboxImage.src = fullImage.src;
      }
    };
    fullImage.src = fullSource;
  }
  lightboxTitle.textContent = category;
  lightboxSubtitle.textContent = '';
  lightbox.classList.add('is-open');
  lightbox.setAttribute('aria-hidden', 'false');
};

galleryItems.forEach((item) => {
  item.addEventListener('click', () => openLightbox(item));
});

lightboxClose.addEventListener('click', () => {
  lightbox.classList.remove('is-open');
  lightbox.setAttribute('aria-hidden', 'true');
});

lightbox.addEventListener('click', (event) => {
  if (event.target === lightbox) {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
  }
});

window.addEventListener('keydown', (event) => {
  if (event.key === 'Escape' && lightbox.classList.contains('is-open')) {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
  }
});

if (bookingForm) {
  bookingForm.addEventListener('submit', async (event) => {
    event.preventDefault();

    const formData = new FormData(bookingForm);
    const payload = {
      name: (formData.get('name') || '').toString().trim(),
      email: (formData.get('email') || '').toString().trim(),
      sessionType: (formData.get('session-type') || '').toString().trim(),
      preferredDate: (formData.get('preferred-date') || '').toString().trim(),
      availabilityWindow: (formData.get('availability-window') || '').toString().trim(),
      message: (formData.get('message') || '').toString().trim()
    };

    if (!payload.name || !payload.email || !payload.message) {
      formStatus.textContent = 'Merci de remplir tous les champs obligatoires.';
      return;
    }

    formStatus.textContent = 'Envoi en cours...';

    try {
      const response = await fetch('/api/contact', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(payload)
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.message || 'Erreur inconnue.');
      }

      formStatus.textContent = result.message;
      bookingForm.reset();
    } catch (error) {
      formStatus.textContent = error.message || 'Une erreur est survenue lors de l’envoi.';
    }
  });
}

// Protection des photos : bloque clic droit, glisser, appui long et raccourcis de capture/sauvegarde,
// et masque les images quand la page perd le focus (outil de capture, changement d'appli) ou à l'impression.
(() => {
  const isPhoto = (target) => target instanceof Element && target.closest('img, .gallery-item, .lightbox, .image-frame, .hero-art');
  document.addEventListener('contextmenu', (event) => { if (isPhoto(event.target)) event.preventDefault(); });
  document.addEventListener('dragstart', (event) => { if (isPhoto(event.target)) event.preventDefault(); });

  const shield = () => document.documentElement.classList.add('photo-shield');
  const unshield = () => document.documentElement.classList.remove('photo-shield');
  document.addEventListener('keydown', (event) => {
    const key = event.key.toLowerCase();
    if (key === 'printscreen' || ((event.ctrlKey || event.metaKey) && ['s', 'p'].includes(key)) ||
        (event.metaKey && event.shiftKey && ['3', '4', '5', 's'].includes(key))) {
      event.preventDefault();
      shield();
      if (navigator.clipboard && key === 'printscreen') navigator.clipboard.writeText('© SkyRift Travel').catch(() => {});
      window.setTimeout(unshield, 1500);
    }
  });
  document.addEventListener('keyup', (event) => { if (event.key === 'PrintScreen') navigator.clipboard?.writeText('© SkyRift Travel').catch(() => {}); });
  window.addEventListener('blur', shield);
  window.addEventListener('focus', unshield);
  document.addEventListener('visibilitychange', () => (document.hidden ? shield() : unshield()));
})();
