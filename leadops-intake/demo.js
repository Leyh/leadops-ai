const { text: setUiText } = window.leadopsLocale;
const form = document.querySelector('#enquiry');
const fields = document.querySelector('#fields');
const email = document.querySelector('#email');
const submit = document.querySelector('#submit');
const reset = document.querySelector('#reset');
const result = document.querySelector('#result');
const reviewLink = document.querySelector('#review-link');
const deliveryState = document.querySelector('#delivery-state');
const deliveryHubSpotLink = document.querySelector('#delivery-hubspot-link');
const recordIds = document.querySelector('#record-ids');
const setup = document.querySelector('#setup');
const citySearch = document.querySelector('#city-search');
const citySelect = document.querySelector('#enquiry-city');
const citySearchStatus = document.querySelector('#city-search-status');
const cityOptions = document.querySelector('#city-options');
const cityPopup = cityOptions.parentElement;
const cities = Array.from(citySelect.options);
let matchingCities = [];
let activeCity = -1;
let cityQuery = '';
let previousCity = citySelect.value;
let previewMode = false;
let integratedMode = false;
let submissionId;
let payload;

function setActiveCity(index) {
  activeCity = index;
  for (const [position, item] of Array.from(cityOptions.children).entries()) {
    item.classList.toggle('active', position === index);
  }
  const item = cityOptions.children[index];
  if (item) {
    citySearch.setAttribute('aria-activedescendant', item.id);
    item.scrollIntoView({ block: 'nearest' });
  } else {
    citySearch.removeAttribute('aria-activedescendant');
  }
}

function showCities() {
  const query = cityQuery.trim().toLowerCase();
  matchingCities = cities.filter(city =>
    city.value.toLowerCase().includes(query) || city.dataset.uk.toLowerCase().includes(query));
  cityOptions.replaceChildren(...matchingCities.map((city, index) => {
    const item = document.createElement('li');
    item.id = 'city-option-' + index;
    item.setAttribute('role', 'option');
    item.setAttribute('aria-selected', String(city.value === citySelect.value));
    item.dataset.index = index;
    item.textContent = city.label;
    return item;
  }));
  citySearchStatus.hidden = matchingCities.length > 0;
  setUiText(citySearchStatus, matchingCities.length ? '' : 'No matching cities. Try another spelling.');
  cityPopup.hidden = false;
  citySearch.setAttribute('aria-expanded', 'true');
  setActiveCity(-1);
}

function closeCities() {
  cityPopup.hidden = true;
  citySearch.setAttribute('aria-expanded', 'false');
  setActiveCity(-1);
}

function chooseCity(city) {
  citySelect.value = city.value;
  previousCity = city.value;
  citySearch.value = city.label;
  cityQuery = '';
  citySearch.removeAttribute('aria-invalid');
  closeCities();
}

citySearch.addEventListener('focus', () => {
  citySearch.select();
  showCities();
});
citySearch.addEventListener('click', () => { if (cityPopup.hidden) showCities(); });
citySearch.addEventListener('input', () => {
  citySelect.value = '';
  citySearch.removeAttribute('aria-invalid');
  cityQuery = citySearch.value;
  showCities();
});
citySearch.addEventListener('blur', closeCities);
cityOptions.addEventListener('pointerdown', event => event.preventDefault());
cityOptions.addEventListener('click', event => {
  const option = event.target.closest('[role="option"]');
  if (option) chooseCity(matchingCities[Number(option.dataset.index)]);
});
citySearch.addEventListener('keydown', event => {
  switch (event.key) {
    case 'ArrowDown':
    case 'ArrowUp': {
      event.preventDefault();
      if (cityPopup.hidden) showCities();
      if (!matchingCities.length) break;
      const next = event.key === 'ArrowDown' ? activeCity + 1 : activeCity < 0 ? matchingCities.length - 1 : activeCity - 1;
      setActiveCity((next + matchingCities.length) % matchingCities.length);
      break;
    }
    case 'Enter':
      if (cityPopup.hidden) break;
      event.preventDefault();
      if (matchingCities[activeCity] || matchingCities.length === 1) chooseCity(matchingCities[Math.max(0, activeCity)]);
      break;
    case 'Escape':
      if (cityPopup.hidden) break;
      event.preventDefault();
      chooseCity(cities.find(city => city.value === previousCity));
      break;
  }
});
document.addEventListener('leadops:languagechange', () => {
  if (citySelect.value) citySearch.value = citySelect.selectedOptions[0].label;
  if (!cityPopup.hidden) showCities();
});

function showDelivery(state, label, message) {
  deliveryState.dataset.state = state;
  setUiText(deliveryState, label);
  setUiText(result, message);
  updateDeliveryHubSpotLink();
}

function updateDeliveryHubSpotLink() {
  deliveryHubSpotLink.hidden = !integratedMode || deliveryState.dataset.state !== 'sent';
}

function newEnquiry() {
  submissionId = 'form-' + Array.from(crypto.getRandomValues(new Uint8Array(12)), byte =>
    byte.toString(16).padStart(2, '0')).join('');
  payload = undefined;
  // The reset button's ID masks the form's reset method.
  HTMLFormElement.prototype.reset.call(form);
  chooseCity(citySelect.selectedOptions[0]);
  fields.disabled = false;
  email.value = `leadops-${submissionId}@example.com`;
  setUiText(submit, 'Send demo enquiry');
  submit.disabled = false;
  reset.hidden = true;
  showDelivery('ready', 'Awaiting enquiry', 'Send the enquiry to see its HubSpot contact and follow-up task here.');
  recordIds.hidden = true;
  reviewLink.hidden = true;
  reviewLink.removeAttribute('href');
}

form.addEventListener('submit', async event => {
  event.preventDefault();
  if (submit.disabled) return;
  if (!payload && !citySelect.value) {
    citySearch.focus();
    citySearch.setAttribute('aria-invalid', 'true');
    citySearchStatus.hidden = false;
    if (matchingCities.length) setUiText(citySearchStatus, 'Choose a city from the list.');
    return;
  }
  payload ??= { submission_id: submissionId, ...Object.fromEntries(new FormData(form)) };
  fields.disabled = true;
  submit.disabled = true;
  reset.disabled = true;
  showDelivery('sending', 'Sending', 'Waiting for n8n to confirm delivery.');
  try {
    const response = await fetch('/demo/lead', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    if (!response.ok) throw new Error('Enquiry delivery unconfirmed');
    const { hubspot_contact_id, hubspot_task_id, task_action } = await response.json();
    const action = task_action === 'created' ? 'Task created' : 'Existing task reused';
    showDelivery('sent', 'Delivered', action + '. You can now review the call evidence for this enquiry.');
    document.querySelector('#contact-id').textContent = '#' + hubspot_contact_id;
    document.querySelector('#task-id').textContent = '#' + hubspot_task_id;
    recordIds.hidden = false;
    reviewLink.href = '/demo/review?' + new URLSearchParams({ submission_id: payload.submission_id });
    reviewLink.hidden = false;
    setUiText(submit, 'Resend same enquiry');
  } catch {
    showDelivery('failed', 'Unconfirmed', previewMode
      ? 'The local preview could not deliver the enquiry. Restart the preview and try again.'
      : 'Check that n8n is running, the intake workflow is published, and its HubSpot credential is selected. Then retry this enquiry.');
    if (!previewMode) setup.open = true;
    setUiText(submit, 'Retry same enquiry');
  } finally {
    submit.disabled = false;
    reset.disabled = false;
    reset.hidden = false;
  }
});

reset.addEventListener('click', newEnquiry);
newEnquiry();

if (location.hash === '#setup') setup.open = true;
fetch('/demo/mode')
  .then(response => response.ok ? response.json() : null)
  .then(config => {
    if (!config) return;
    previewMode = config.mode === 'preview';
    integratedMode = config.mode === 'integrated';
    updateDeliveryHubSpotLink();
    const mode = document.querySelector('#workspace-mode');
    setUiText(mode, previewMode ? 'Preview · simulated integrations' : 'Integrated mode · synthetic enquiry');
    mode.hidden = false;
    document.querySelector('#preview-setup').hidden = !previewMode;
  })
  .catch(() => {});
