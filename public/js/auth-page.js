import { fetchCurrentUser, loginUser, signupUser } from './api.js';

const isSignup = window.location.pathname === '/signup';
const form = document.getElementById('auth-form');
const emailInput = document.getElementById('auth-email');
const passwordInput = document.getElementById('auth-password');
const title = document.getElementById('auth-title');
const description = document.getElementById('auth-description');
const submitButton = document.getElementById('auth-submit');
const switchCopy = document.getElementById('auth-switch-copy');
const switchLink = document.getElementById('auth-switch-link');
const errorMessage = document.getElementById('auth-error');

if (isSignup) {
  title.textContent = 'Create an account.';
  description.textContent = 'Sign up to start scanning repositories and reviewing API security findings.';
  passwordInput.autocomplete = 'new-password';
  submitButton.textContent = 'Sign up';
  switchCopy.textContent = 'Already have an account?';
  switchLink.href = '/login';
  switchLink.textContent = 'Log in';
}

fetchCurrentUser().then((auth) => {
  if (auth.user) window.location.replace('/scan.html');
});

form.addEventListener('submit', async (event) => {
  event.preventDefault();
  errorMessage.hidden = true;
  submitButton.disabled = true;
  submitButton.textContent = isSignup ? 'Creating account…' : 'Logging in…';

  try {
    const credentials = {
      email: emailInput.value.trim(),
      password: passwordInput.value
    };
    const result = isSignup
      ? await signupUser(credentials)
      : await loginUser(credentials);

    if (!result.user) throw new Error('Authentication succeeded but no user was returned.');
    window.location.assign('/scan.html');
  } catch (error) {
    errorMessage.textContent = error.message || 'Could not authenticate. Please try again.';
    errorMessage.hidden = false;
  } finally {
    submitButton.disabled = false;
    submitButton.textContent = isSignup ? 'Sign up' : 'Log in';
  }
});
