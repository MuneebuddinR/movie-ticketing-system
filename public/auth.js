async function submitJson(url, payload) {
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json'
    },
    body: JSON.stringify(payload)
  });

  const body = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new Error(body.error || 'Request failed.');
  }

  return body;
}

function showError(message) {
  const target = document.querySelector('[data-form-error]');
  if (target) {
    target.textContent = message;
  }
}

document.addEventListener('DOMContentLoaded', () => {
  const loginForm = document.getElementById('login-form');
  if (loginForm) {
    loginForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      showError('');

      const payload = {
        email: loginForm.email.value,
        password: loginForm.password.value
      };

      try {
        const data = await submitJson('/auth/login', payload);
        const destination = data.user.role === 'admin' ? '/dashboard/admin' : '/dashboard/client';
        window.location.assign(destination);
      } catch (error) {
        showError(error.message);
      }
    });
  }

  const registerForm = document.getElementById('register-form');
  const roleSelect = document.getElementById('register-role');
  const clientFields = document.getElementById('client-fields');

  const syncRoleState = () => {
    if (!roleSelect || !clientFields) {
      return;
    }

    const isClient = roleSelect.value === 'client';
    clientFields.style.display = isClient ? 'block' : 'none';

    const fullName = registerForm?.fullName;
    const address = registerForm?.address;
    if (fullName) {
      fullName.required = isClient;
    }
    if (address) {
      address.required = isClient;
    }
  };

  if (roleSelect) {
    roleSelect.addEventListener('change', syncRoleState);
    syncRoleState();
  }

  if (registerForm) {
    registerForm.addEventListener('submit', async (event) => {
      event.preventDefault();
      showError('');

      const role = registerForm.role.value;
      const endpoint = role === 'admin' ? '/auth/register/admin' : '/auth/register/client';
      const payload = {
        email: registerForm.email.value,
        password: registerForm.password.value
      };

      if (role === 'client') {
        payload.fullName = registerForm.fullName.value;
        payload.address = registerForm.address.value;
        payload.interests = registerForm.interests.value;
        payload.rewardProgramEnrolled = registerForm.rewardProgramEnrolled.checked;
      }

      try {
        const data = await submitJson(endpoint, payload);
        const destination = data.user.role === 'admin' ? '/dashboard/admin' : '/dashboard/client';
        window.location.assign(destination);
      } catch (error) {
        showError(error.message);
      }
    });
  }

  const logoutForm = document.getElementById('logout-form');
  if (logoutForm) {
    logoutForm.addEventListener('submit', async (event) => {
      event.preventDefault();

      try {
        await submitJson('/auth/logout', {});
      } finally {
        window.location.assign('/login');
      }
    });
  }
});
