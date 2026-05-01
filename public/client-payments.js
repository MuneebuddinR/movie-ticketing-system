async function apiJson(url, options = {}) {
  const response = await fetch(url, options);
  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || 'Request failed.');
  }
  return body;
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
  const form = document.getElementById('payment-form');
  const cancelBtn = document.getElementById('payment-cancel');
  const paymentsBody = document.getElementById('payments-body');
  const errorTarget = document.querySelector('[data-payment-error]');
  const successTarget = document.querySelector('[data-payment-success]');
  const rewardTarget = document.getElementById('reward-summary');

  function setMessage(errorText, successText) {
    if (errorTarget) {
      errorTarget.textContent = errorText || '';
    }
    if (successTarget) {
      successTarget.textContent = successText || '';
    }
  }

  function clearForm() {
    form.paymentId.value = '';
    form.paymentType.value = 'credit_card';
    form.cardNumber.value = '';
    form.billingAddress.value = '';
  }

  const refresh = async () => {
    const [{ paymentMethods }, { rewardStatus }] = await Promise.all([
      apiJson('/client/payments'),
      apiJson('/client/rewards/status')
    ]);

    if (rewardTarget) {
      rewardTarget.textContent = rewardStatus.rewardProgramEnrolled
        ? `Free tickets available: ${rewardStatus.freeTicketsAvailable}`
        : 'Reward program is not enabled.';
    }

    if (!paymentsBody) {
      return;
    }

    paymentsBody.innerHTML = '';
    if (!paymentMethods.length) {
      paymentsBody.innerHTML = '<tr><td colspan="6">No payment methods yet.</td></tr>';
      return;
    }

    for (const method of paymentMethods) {
      const row = document.createElement('tr');
      row.innerHTML = `
        <td>${method.payment_method_id}</td>
        <td>${escapeHtml(method.payment_type)}</td>
        <td>${escapeHtml(method.card_number)}</td>
        <td>${escapeHtml(method.billing_address || '-')}</td>
        <td>${new Date(method.created_at).toLocaleString()}</td>
        <td>
          <button class="link-btn" data-action="edit" data-id="${method.payment_method_id}">Edit</button>
          <button class="link-btn danger" data-action="delete" data-id="${method.payment_method_id}">Delete</button>
        </td>
      `;
      paymentsBody.append(row);
    }
  };

  refresh().catch((error) => setMessage(error.message, ''));

  if (cancelBtn && form) {
    cancelBtn.addEventListener('click', () => {
      clearForm();
      setMessage('', '');
    });
  }

  if (paymentsBody && form) {
    paymentsBody.addEventListener('click', async (event) => {
      const target = event.target;
      if (!(target instanceof HTMLElement)) {
        return;
      }

      const id = Number(target.dataset.id);
      const action = target.dataset.action;
      if (!id || !action) {
        return;
      }

      try {
        if (action === 'delete') {
          await apiJson(`/client/payments/${id}`, { method: 'DELETE' });
          setMessage('', 'Payment method deleted.');
          await refresh();
          return;
        }

        if (action === 'edit') {
          const row = target.closest('tr');
          if (!row) {
            return;
          }

          form.paymentId.value = String(id);
          form.paymentType.value = row.children[1].textContent;
          form.cardNumber.value = row.children[2].textContent;
          form.billingAddress.value = row.children[3].textContent === '-' ? '' : row.children[3].textContent;
          setMessage('', `Editing payment method #${id}`);
        }
      } catch (error) {
        setMessage(error.message, '');
      }
    });
  }

  if (form) {
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      setMessage('', '');

      const payload = {
        paymentType: form.paymentType.value,
        cardNumber: form.cardNumber.value.trim(),
        billingAddress: form.billingAddress.value.trim()
      };

      const editId = Number(form.paymentId.value);
      const isEdit = Number.isInteger(editId) && editId > 0;

      try {
        if (isEdit) {
          await apiJson(`/client/payments/${editId}`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          setMessage('', 'Payment method updated.');
        } else {
          await apiJson('/client/payments', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
          });
          setMessage('', 'Payment method added.');
        }

        clearForm();
        await refresh();
      } catch (error) {
        setMessage(error.message, '');
      }
    });
  }
});
