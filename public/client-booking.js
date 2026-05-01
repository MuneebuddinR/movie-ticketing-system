async function bookingApiJson(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || 'Request failed.');
  }
  return body;
}

function formatMoney(cents) {
  return new Intl.NumberFormat(undefined, {
    style: 'currency',
    currency: 'USD'
  }).format(Number(cents || 0) / 100);
}

function formatDateTime(value) {
  return new Date(value).toLocaleString();
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;')
    .replaceAll("'", '&#39;');
}

document.addEventListener('DOMContentLoaded', () => {
  const isClientAuthenticated = document.body?.dataset.isClientAuthenticated === 'true';
  const searchForm = document.getElementById('screening-search-form');
  const bookingForm = document.getElementById('booking-form');
  const screeningsBody = document.getElementById('screenings-body');
  const paymentSelect = document.getElementById('booking-payment-method');
  const paymentGroup = document.getElementById('booking-payment-group');
  const rewardGroup = document.getElementById('booking-reward-group');
  const errorTarget = document.querySelector('[data-booking-error]');
  const successTarget = document.querySelector('[data-booking-success]');
  const selectedMovieInput = document.getElementById('booking-movie');
  const selectedScreeningInput = document.getElementById('booking-screening-id');
  const quantityInput = document.getElementById('booking-quantity');
  const rewardInput = document.getElementById('booking-rewards');
  const totalInput = document.getElementById('booking-total');

  let selectedScreening = null;

  function setMessage(errorText, successText) {
    if (errorTarget) {
      errorTarget.textContent = errorText || '';
    }
    if (successTarget) {
      successTarget.textContent = successText || '';
    }
  }

  function updateEstimatedTotal() {
    if (!selectedScreening || !totalInput) {
      return;
    }

    const quantity = Math.max(0, Number(quantityInput.value || 0));
    const rewards = Math.max(0, Number(rewardInput.value || 0));
    const paidTickets = Math.max(0, quantity - rewards);
    totalInput.value = formatMoney(paidTickets * selectedScreening.unitPriceCents);
  }

  function syncBookingModeUi() {
    if (isClientAuthenticated) {
      return;
    }

    if (paymentGroup) {
      paymentGroup.style.display = 'none';
    }

    if (rewardGroup) {
      rewardGroup.style.display = 'none';
    }
  }

  function selectScreening(screening) {
    selectedScreening = screening;
    selectedScreeningInput.value = String(screening.screeningId);
    selectedMovieInput.value = `${screening.title} - ${formatDateTime(screening.startTime)}`;
    quantityInput.max = String(Math.min(25, screening.remainingSeats));
    quantityInput.value = screening.remainingSeats > 0 ? '1' : '0';
    updateEstimatedTotal();
    setMessage('', `Selected ${screening.title}.`);
  }

  function renderScreenings(screenings) {
    screeningsBody.innerHTML = '';
    if (!screenings.length) {
      screeningsBody.innerHTML = '<tr><td colspan="7">No screenings found.</td></tr>';
      return;
    }

    for (const screening of screenings) {
      const format = [screening.is3d ? '3D' : '2D', screening.hasFancySound ? 'Fancy sound' : 'Standard sound'].join(', ');
      const metadata = `${screening.originalLanguage || ''}${screening.contributors ? ` - ${screening.contributors}` : ''}`;
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>
          <strong>${escapeHtml(screening.title)}</strong><br />
          <span class="notice">${escapeHtml(metadata)}</span>
        </td>
        <td>${screening.theaterId}</td>
        <td>${formatDateTime(screening.startTime)}</td>
        <td>${formatMoney(screening.unitPriceCents)}</td>
        <td>${screening.remainingSeats} / ${screening.maxOccupancy}</td>
        <td>${escapeHtml(format)}</td>
        <td>
          <button class="link-btn" data-screening-id="${screening.screeningId}" type="button">Select</button>
        </td>
      `;
      row.querySelector('button').addEventListener('click', () => selectScreening(screening));
      screeningsBody.append(row);
    }
  }

  async function refreshPaymentMethods() {
    if (!isClientAuthenticated) {
      if (paymentSelect) {
        paymentSelect.innerHTML = '';
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'Guest checkout (no saved payment method)';
        paymentSelect.append(option);
      }
      return;
    }

    const { paymentMethods } = await bookingApiJson('/client/payments');
    paymentSelect.innerHTML = '';

    if (!paymentMethods.length) {
      const option = document.createElement('option');
      option.value = '';
      option.textContent = 'Add a payment method first';
      paymentSelect.append(option);
      return;
    }

    for (const method of paymentMethods) {
      const option = document.createElement('option');
      option.value = String(method.payment_method_id);
      option.textContent = `${method.payment_type.replace('_', ' ')} ending ${String(method.card_number).slice(-4)}`;
      paymentSelect.append(option);
    }
  }

  async function runSearch() {
    const params = new URLSearchParams();
    for (const field of new FormData(searchForm).entries()) {
      const [key, value] = field;
      if (String(value).trim()) {
        params.set(key, String(value).trim());
      }
    }

    const searchPath = isClientAuthenticated ? '/client/screenings/search' : '/public/screenings/search';
    const { screenings } = await bookingApiJson(`${searchPath}?${params.toString()}`);
    renderScreenings(screenings);
  }

  searchForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setMessage('', '');
    try {
      await runSearch();
    } catch (error) {
      setMessage(error.message, '');
    }
  });

  bookingForm.addEventListener('submit', async (event) => {
    event.preventDefault();
    setMessage('', '');

    if (!selectedScreening) {
      setMessage('Select a screening before booking.', '');
      return;
    }

    try {
      const endpoint = isClientAuthenticated ? '/client/tickets/book' : '/public/tickets/book';
      const payload = isClientAuthenticated
        ? {
            screeningId: selectedScreening.screeningId,
            paymentMethodId: paymentSelect.value,
            quantity: quantityInput.value,
            rewardTicketsApplied: rewardInput.value || 0
          }
        : {
            screeningId: selectedScreening.screeningId,
            quantity: quantityInput.value
          };

      const { sale } = await bookingApiJson(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      setMessage('', `Booking confirmed. Sale #${sale.saleId}, total ${formatMoney(sale.totalAmountCents)}.`);
      await runSearch();
    } catch (error) {
      setMessage(error.message, '');
    }
  });

  quantityInput.addEventListener('input', updateEstimatedTotal);
  rewardInput.addEventListener('input', updateEstimatedTotal);

  syncBookingModeUi();
  Promise.all([refreshPaymentMethods(), runSearch()]).catch((error) => setMessage(error.message, ''));
});
