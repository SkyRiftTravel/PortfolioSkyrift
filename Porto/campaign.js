const countdown = document.querySelector('[data-countdown]');
const campaignYearElement = document.getElementById('year');
const formatCampaignDate = (dateString) =>
  new Date(`${dateString}T12:00:00Z`).toLocaleDateString('fr-CA', {
    day: 'numeric',
    month: 'long',
    timeZone: 'America/Toronto'
  });

if (campaignYearElement) {
  campaignYearElement.textContent = new Date().getFullYear();
}

if (countdown) {
  const campaignStatus = document.querySelector('.campaign-ticker__label');
  const units = ['days', 'hours', 'minutes', 'seconds'];
  const renderCountdown = (milliseconds) => {
    const remainingSeconds = Math.max(0, Math.floor(milliseconds / 1000));
    const values = {
      days: Math.floor(remainingSeconds / 86400),
      hours: Math.floor((remainingSeconds % 86400) / 3600),
      minutes: Math.floor((remainingSeconds % 3600) / 60),
      seconds: remainingSeconds % 60
    };

    units.forEach((unit) => {
      countdown.querySelector(`[data-time="${unit}"]`).textContent = String(values[unit]).padStart(2, '0');
    });

    if (remainingSeconds === 0) {
      campaignStatus.textContent = 'Participations terminées';
      countdown.dataset.closed = 'true';
      window.dispatchEvent(new CustomEvent('campaign:closed'));
      return false;
    }
    return true;
  };

  fetch('/api/roulette/status')
    .then(async (response) => {
      if (!response.ok) {
        throw new Error(`Le compte à rebours a répondu avec le statut ${response.status}.`);
      }
      const status = await response.json();
      if (!status.promotions?.thisWeek || !status.promotions?.nextWeek || !status.bookingDeadline) {
        throw new Error('Les dates des offres promotionnelles sont manquantes.');
      }
      return status;
    })
    .then(({ deadline, serverTime, promotions, bookingDeadline }) => {
      const deadlineTime = Date.parse(deadline);
      const serverTimeValue = Date.parse(serverTime);
      if (!Number.isFinite(deadlineTime) || !Number.isFinite(serverTimeValue)) {
        throw new Error('La date de fin de la campagne est invalide.');
      }

      const serverOffset = serverTimeValue - Date.now();
      campaignStatus.textContent = 'Fin des participations';
      document.querySelectorAll('[data-promo-dates="thisWeek"]').forEach((element) => {
        element.textContent = `${formatCampaignDate(promotions.thisWeek.sessionStart)} au ${formatCampaignDate(promotions.thisWeek.sessionEnd)}`;
      });
      document.querySelectorAll('[data-promo-dates="nextWeek"]').forEach((element) => {
        element.textContent = `${formatCampaignDate(promotions.nextWeek.sessionStart)} au ${formatCampaignDate(promotions.nextWeek.sessionEnd)}`;
      });
      document.querySelectorAll('[data-promo-booking-deadline]').forEach((element) => {
        element.textContent = `Réserver avant le ${new Date(bookingDeadline).toLocaleDateString('fr-CA', {
          day: 'numeric',
          month: 'long',
          timeZone: 'America/Toronto'
        })}`;
      });
      const update = () => renderCountdown(deadlineTime - (Date.now() + serverOffset));
      update();
      const timer = window.setInterval(() => {
        if (!update()) {
          window.clearInterval(timer);
        }
      }, 1000);
    })
    .catch((error) => {
      console.error('Impossible de charger le compte à rebours de la Roulette Guest :', error);
      campaignStatus.textContent = 'Minuteur indisponible';
      units.forEach((unit) => {
        countdown.querySelector(`[data-time="${unit}"]`).textContent = '--';
      });
    });
}
