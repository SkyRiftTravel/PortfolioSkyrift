const rouletteForm = document.getElementById('roulette-form');
const rouletteWheel = document.getElementById('roulette-wheel');
const rouletteStatus = document.getElementById('roulette-status');
const rouletteSubmit = rouletteForm.querySelector('[type="submit"]');
const rouletteResult = document.getElementById('roulette-result');
const resultPrize = document.getElementById('roulette-result-prize');
const resultCode = document.getElementById('roulette-result-code');
const resultDeadline = document.getElementById('roulette-result-deadline');
const soundToggle = document.getElementById('roulette-sound-toggle');
const confettiCanvas = document.getElementById('roulette-confetti');
const prizeOrder = ['free-2h', 'free-1h', 'discount-60', 'discount-50', 'discount-40', 'discount-30', 'discount-20', 'discount-10', 'discount-5'];
const prizeColors = ['rose', 'teal', 'terracotta', 'mauve', 'ochre', 'blue', 'berry', 'sage', 'copper'];
const wheelReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)');
const confettiContext = confettiCanvas?.getContext('2d');
let soundEnabled = true;
let audioContext;
let spinSoundTimer;
let confettiFrame;

const setRouletteClosed = () => {
  rouletteSubmit.disabled = true;
  rouletteForm.querySelectorAll('input, select').forEach((field) => {
    field.disabled = true;
  });
  rouletteStatus.textContent = 'La période de participation est terminée.';
};

window.addEventListener('campaign:closed', setRouletteClosed);

const updateSoundToggleLabel = (label) => {
  const icon = document.createElement('span');
  icon.setAttribute('aria-hidden', 'true');
  icon.textContent = '♫';
  soundToggle.replaceChildren(icon, document.createTextNode(` ${label}`));
};

soundToggle.addEventListener('click', () => {
  soundEnabled = soundToggle.getAttribute('aria-pressed') !== 'true';
  soundToggle.setAttribute('aria-pressed', String(soundEnabled));
  updateSoundToggleLabel(soundEnabled ? 'Son activé' : 'Son désactivé');
});

const prepareAudio = () => {
  if (!soundEnabled) {
    return;
  }

  try {
    const AudioContextConstructor = window.AudioContext || window.webkitAudioContext;
    if (!AudioContextConstructor) {
      soundEnabled = false;
      soundToggle.setAttribute('aria-pressed', 'false');
      updateSoundToggleLabel('Son indisponible');
      return;
    }
    audioContext ||= new AudioContextConstructor();
    if (audioContext.state === 'suspended') {
      audioContext.resume().catch((error) => {
        console.warn('Le son de la roulette n’a pas pu être activé :', error);
      });
    }
  } catch (error) {
    console.warn('Le son de la roulette n’est pas disponible :', error);
    soundEnabled = false;
    soundToggle.setAttribute('aria-pressed', 'false');
    updateSoundToggleLabel('Son indisponible');
  }
};

const playTone = (frequency, startTime, duration, volume) => {
  if (!soundEnabled || !audioContext || audioContext.state !== 'running') {
    return;
  }

  const oscillator = audioContext.createOscillator();
  const gain = audioContext.createGain();
  oscillator.type = 'sine';
  oscillator.frequency.setValueAtTime(frequency, startTime);
  gain.gain.setValueAtTime(0.0001, startTime);
  gain.gain.exponentialRampToValueAtTime(volume, startTime + 0.008);
  gain.gain.exponentialRampToValueAtTime(0.0001, startTime + duration);
  oscillator.connect(gain);
  gain.connect(audioContext.destination);
  oscillator.start(startTime);
  oscillator.stop(startTime + duration + 0.01);
};

const startSpinSound = () => {
  prepareAudio();
  if (!soundEnabled || !audioContext || audioContext.state !== 'running') {
    return;
  }

  window.clearTimeout(spinSoundTimer);
  let tick = 0;
  let delay = 65;
  const playTick = () => {
    const startTime = audioContext.currentTime;
    playTone(660 + (tick % 3) * 100, startTime, 0.045, 0.022);
    tick += 1;
    delay = Math.min(360, delay * 1.22);
    spinSoundTimer = window.setTimeout(playTick, delay);
  };
  playTick();
};

const stopSpinSound = () => {
  window.clearTimeout(spinSoundTimer);
  spinSoundTimer = undefined;
};

const playWinSound = () => {
  stopSpinSound();
  if (!soundEnabled || !audioContext || audioContext.state !== 'running') {
    return;
  }

  const startTime = audioContext.currentTime + 0.025;
  [523.25, 659.25, 783.99, 1046.5].forEach((frequency, index) => {
    playTone(frequency, startTime + index * 0.115, 0.42, 0.09);
  });
};

const celebrateWin = () => {
  if (wheelReducedMotion.matches || !confettiContext) {
    return;
  }

  window.cancelAnimationFrame(confettiFrame);
  const bounds = confettiCanvas.getBoundingClientRect();
  const pixelRatio = Math.min(window.devicePixelRatio || 1, 2);
  confettiCanvas.width = Math.round(bounds.width * pixelRatio);
  confettiCanvas.height = Math.round(bounds.height * pixelRatio);
  confettiContext.setTransform(pixelRatio, 0, 0, pixelRatio, 0, 0);

  const palette = ['#69784a', '#cbd2ad', '#344b67', '#c49a54', '#f5f2e8', '#d87948'];
  const particles = Array.from({ length: 125 }, () => ({
    x: bounds.width * (0.2 + Math.random() * 0.6),
    y: bounds.height * 0.48 - Math.random() * bounds.height * 0.15,
    vx: (Math.random() - 0.5) * 9,
    vy: -4 - Math.random() * 8,
    gravity: 0.13 + Math.random() * 0.09,
    width: 4 + Math.random() * 7,
    height: 5 + Math.random() * 9,
    rotation: Math.random() * Math.PI,
    spin: (Math.random() - 0.5) * 0.2,
    color: palette[Math.floor(Math.random() * palette.length)]
  }));
  const startedAt = performance.now();
  const duration = 2400;

  const drawFrame = (now) => {
    const elapsed = now - startedAt;
    confettiContext.clearRect(0, 0, bounds.width, bounds.height);
    particles.forEach((particle) => {
      particle.x += particle.vx;
      particle.y += particle.vy;
      particle.vy += particle.gravity;
      particle.vx *= 0.992;
      particle.rotation += particle.spin;
      confettiContext.save();
      confettiContext.translate(particle.x, particle.y);
      confettiContext.rotate(particle.rotation);
      confettiContext.globalAlpha = Math.max(0, 1 - elapsed / duration);
      confettiContext.fillStyle = particle.color;
      confettiContext.fillRect(-particle.width / 2, -particle.height / 2, particle.width, particle.height);
      confettiContext.restore();
    });

    if (elapsed >= duration) {
      confettiContext.clearRect(0, 0, bounds.width, bounds.height);
    } else {
      confettiFrame = window.requestAnimationFrame(drawFrame);
    }
  };

  confettiFrame = window.requestAnimationFrame(drawFrame);
};

const getCurrentWheelAngle = () => {
  const transform = getComputedStyle(rouletteWheel).transform;
  if (transform === 'none') {
    return 0;
  }
  const matrix = new DOMMatrixReadOnly(transform);
  const angle = Math.atan2(matrix.b, matrix.a) * (180 / Math.PI);
  return (angle + 360) % 360;
};

const animateWheel = (prizeId) => {
  const startAngle = getCurrentWheelAngle();
  rouletteWheel.classList.remove('is-spinning');
  rouletteWheel.style.transition = 'none';
  rouletteWheel.style.transform = `rotate(${startAngle}deg)`;
  rouletteWheel.getBoundingClientRect();

  const prizeIndex = prizeOrder.indexOf(prizeId);
  if (prizeIndex === -1) {
    throw new Error('Le résultat reçu ne correspond à aucun secteur de la roulette.');
  }
  const targetAngle = (360 - prizeIndex * 40 + 360) % 360;
  const currentAngle = ((startAngle % 360) + 360) % 360;
  const alignmentAngle = (targetAngle - currentAngle + 360) % 360;

  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
    rouletteWheel.style.transform = `rotate(${startAngle + alignmentAngle}deg)`;
    return Promise.resolve();
  }

  const duration = 5800;
  const finalAngle = startAngle + 360 * 7 + alignmentAngle;
  return new Promise((resolve) => {
    let finished = false;
    let fallbackTimer;
    let frame;
    const startedAt = performance.now();
    const finish = () => {
      if (finished) {
        return;
      }
      finished = true;
      window.clearTimeout(fallbackTimer);
      window.cancelAnimationFrame(frame);
      rouletteWheel.classList.remove('is-spinning');
      rouletteWheel.style.transform = `rotate(${finalAngle}deg)`;
      resolve();
    };

    const drawFrame = (now) => {
      if (finished) {
        return;
      }
      const progress = Math.min((now - startedAt) / duration, 1);
      const easedProgress = 1 - (1 - progress) ** 5;
      rouletteWheel.style.transform = `rotate(${startAngle + (finalAngle - startAngle) * easedProgress}deg)`;
      if (progress === 1) {
        finish();
      } else {
        frame = window.requestAnimationFrame(drawFrame);
      }
    };

    fallbackTimer = window.setTimeout(finish, duration + 1200);
    frame = window.requestAnimationFrame(drawFrame);
  });
};

rouletteForm.addEventListener('submit', async (event) => {
  event.preventDefault();
  if (!rouletteForm.reportValidity()) {
    return;
  }

  const formData = new FormData(rouletteForm);
  const payload = {
    firstName: String(formData.get('firstName') || '').trim(),
    lastName: String(formData.get('lastName') || '').trim(),
    email: String(formData.get('email') || '').trim(),
    sessionType: String(formData.get('sessionType') || '').trim(),
    ageConfirmed: formData.get('ageConfirmed') === 'on',
    locationConfirmed: formData.get('locationConfirmed') === 'on'
  };

  prepareAudio();
  rouletteSubmit.disabled = true;
  rouletteStatus.textContent = 'Participation en cours… la roulette se prépare.';
  rouletteWheel.classList.add('is-spinning');
  rouletteWheel.scrollIntoView({
    behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
    block: 'center'
  });

  try {
    const response = await fetch('/api/roulette/participate', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    const result = await response.json();

    if (!response.ok) {
      stopSpinSound();
      rouletteWheel.classList.remove('is-spinning');
      rouletteWheel.style.transition = 'transform 300ms ease-out';
      rouletteWheel.style.transform = 'rotate(0deg)';
      throw new Error(result.message || 'Impossible de participer pour le moment.');
    }

    startSpinSound();
    await animateWheel(result.prize.id);
    stopSpinSound();
    rouletteForm.hidden = true;
    rouletteStatus.textContent = result.message;
    resultPrize.textContent = `${result.prize.emoji} ${result.prize.label}`;
    resultPrize.dataset.prizeColor = prizeColors[prizeOrder.indexOf(result.prize.id)];
    resultCode.textContent = result.code;
    resultDeadline.textContent = `Contacte SkyRift Travel avant le ${new Date(result.claimDeadline).toLocaleDateString('fr-CA', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'America/Toronto'
    })} pour profiter de ton gain.`;
    rouletteResult.hidden = false;
    playWinSound();
    celebrateWin();
    rouletteResult.scrollIntoView({ behavior: 'smooth', block: 'center' });
  } catch (error) {
    console.error('Erreur de participation à la Roulette Guest :', error);
    stopSpinSound();
    rouletteWheel.classList.remove('is-spinning');
    rouletteSubmit.disabled = false;
    rouletteStatus.textContent = error.message || 'Une erreur est survenue. Réessaie dans quelques instants.';
    rouletteStatus.scrollIntoView({
      behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth',
      block: 'center'
    });
  }
});
