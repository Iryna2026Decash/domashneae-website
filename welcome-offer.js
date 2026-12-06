window.addEventListener('DOMContentLoaded', async () => {
  async function request(data) {
    const response = await fetch('/api/welcome-offer', data ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    } : undefined);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  }

  let state;
  try {
    state = await request();
    if (!state.enabled) return;
  } catch {
    return;
  }

  const copy = {
    en: {
      offer: 'Get 15% off your first online order',
      description: 'Create a DOMASHNE account and get 15% off your first order automatically. Delivery fees are excluded.',
      register: 'Create account', login: 'Sign in', account: 'Account', logout: 'Sign out',
      email: 'Email', password: 'Password', passwordHint: 'Use at least 12 characters.',
      close: 'Close', discount: 'First-order discount',
      active: 'Your 15% first-order discount is active.',
      used: 'Your first-order discount has already been used.',
      loginError: 'The email or password is incorrect.',
      existing: 'An account already exists. Sign in to continue.',
      credentials: 'Check the email and password.',
      failure: 'Please try again in a moment.',
      changed: 'Your cart changed. Review the total and send your order again.',
      signedOut: 'Your session expired. Sign in and try again.',
    },
    ru: {
      offer: 'Скидка 15% на первый онлайн-заказ',
      description: 'Создайте аккаунт DOMASHNE, и скидка 15% на первый заказ применится автоматически. Платная доставка в скидку не входит.',
      register: 'Создать аккаунт', login: 'Войти', account: 'Аккаунт', logout: 'Выйти',
      email: 'Электронная почта', password: 'Пароль', passwordHint: 'Не менее 12 символов.',
      close: 'Закрыть', discount: 'Скидка на первый заказ',
      active: 'Скидка 15% на ваш первый заказ активна.',
      used: 'Скидка на первый заказ уже использована.',
      loginError: 'Неверный email или пароль.',
      existing: 'Аккаунт уже существует. Войдите, чтобы продолжить.',
      credentials: 'Проверьте email и пароль.',
      failure: 'Попробуйте ещё раз через минуту.',
      changed: 'Корзина изменилась. Проверьте сумму и отправьте заказ ещё раз.',
      signedOut: 'Срок входа истёк. Войдите и попробуйте ещё раз.',
    },
    uk: {
      offer: 'Знижка 15% на перше онлайн-замовлення',
      description: 'Створіть акаунт DOMASHNE, і знижка 15% на перше замовлення застосовується автоматично. Платна доставка не входить у знижку.',
      register: 'Створити акаунт', login: 'Увійти', account: 'Акаунт', logout: 'Вийти',
      email: 'Електронна пошта', password: 'Пароль', passwordHint: 'Щонайменше 12 символів.',
      close: 'Закрити', discount: 'Знижка на перше замовлення',
      active: 'Знижка 15% на ваше перше замовлення активна.',
      used: 'Знижку на перше замовлення вже використано.',
      loginError: 'Неправильний email або пароль.',
      existing: 'Такий акаунт вже існує. Увійдіть, щоб продовжити.',
      credentials: 'Перевірте email і пароль.',
      failure: 'Спробуйте ще раз за хвилину.',
      changed: 'Кошик змінився. Перевірте суму та надішліть замовлення ще раз.',
      signedOut: 'Сеанс завершився. Увійдіть і спробуйте ще раз.',
    },
  };
  const labels = () => copy[currentLanguage];
  const format = cents => (cents / 100).toFixed(2) + ' AED';
  const seenKey = 'domashne-account-offer-seen';
  let mode = 'register';
  let pending = false;

  const dialog = document.createElement('dialog');
  dialog.className = 'welcome-dialog';
  dialog.id = 'welcome-popup';
  dialog.setAttribute('aria-labelledby', 'welcome-title');
  dialog.setAttribute('aria-describedby', 'welcome-description');
  dialog.innerHTML = `
    <img class="welcome-photo" src="assets/products/001.webp" alt="">
    <div class="welcome-content">
      <span class="welcome-brand">DOMASHNE</span>
      <button type="button" class="welcome-close">×</button>
      <h2 id="welcome-title"></h2>
      <p id="welcome-description"></p>
      <form>
        <input type="email" name="email" required autocomplete="username" maxlength="254">
        <input type="password" name="password" required maxlength="128">
        <span class="welcome-password-hint" id="welcome-password-hint"></span>
        <button type="submit"></button>
        <button type="button" class="welcome-switch"></button>
      </form>
      <button type="button" class="welcome-logout" hidden></button>
      <p class="welcome-status" role="status"></p>
    </div>`;
  document.body.append(dialog);

  const header = document.createElement('button');
  header.type = 'button';
  header.className = 'plain-btn welcome-account';
  document.querySelector('.utility-links').prepend(header);

  const tools = document.createElement('div');
  tools.className = 'welcome-cart';
  tools.innerHTML = '<button type="button" class="welcome-open"></button><p class="welcome-status" role="status"></p>';
  document.querySelector('.cart-form').append(tools);

  const row = document.createElement('div');
  row.className = 'welcome-discount';
  row.hidden = true;
  document.querySelector('#delivery-row').before(row);
  const title = dialog.querySelector('h2');
  const description = dialog.querySelector('#welcome-description');
  const form = dialog.querySelector('form');
  const email = form.elements.email;
  const password = form.elements.password;
  const submit = form.querySelector('[type=submit]');
  const switchMode = form.querySelector('.welcome-switch');
  const signOut = dialog.querySelector('.welcome-logout');
  const hint = form.querySelector('.welcome-password-hint');
  const cartMessage = tools.querySelector('.welcome-status');
  const popupMessage = dialog.querySelector('.welcome-status');
  const send = document.querySelector('.sheet .send');

  function updateCopy() {
    const text = labels();
    const registering = mode === 'register';
    title.textContent = state.signedIn ? text.account : registering ? text.offer : text.login;
    description.textContent = state.signedIn ? (state.eligible ? text.active : text.used) : text.description;
    dialog.querySelector('.welcome-close').setAttribute('aria-label', text.close);
    email.placeholder = text.email;
    email.setAttribute('aria-label', text.email);
    password.placeholder = text.password;
    password.setAttribute('aria-label', text.password);
    password.autocomplete = registering ? 'new-password' : 'current-password';
    password.minLength = registering ? 12 : 1;
    password.setAttribute('aria-describedby', hint.id);
    hint.hidden = !registering;
    hint.textContent = text.passwordHint;
    submit.textContent = registering ? text.register : text.login;
    switchMode.textContent = registering ? text.login : text.register;
    signOut.textContent = text.logout;
    signOut.hidden = !state.signedIn;
    form.hidden = state.signedIn;
    header.textContent = state.signedIn ? text.account : text.login;
    tools.querySelector('.welcome-open').textContent = state.signedIn ? text.account : text.offer;
  }

  function renderDiscount() {
    const totals = getTotals();
    row.hidden = !state.eligible || !totals.count;
    if (row.hidden) {
      document.querySelector('#total').textContent = totals.total + ' AED';
      return;
    }
    const quote = DomashneCatalog.getWelcomeQuote(cart);
    row.textContent = labels().discount + ' −' + format(quote.discount);
    document.querySelector('#total').textContent = format(quote.total);
  }

  function show(nextMode = 'register') {
    if (dialog.open) return;
    mode = nextMode;
    popupMessage.textContent = '';
    updateCopy();
    dialog.showModal();
    try { localStorage.setItem(seenKey, '1'); } catch { /* Optional visit preference. */ }
  }

  dialog.querySelector('.welcome-close').addEventListener('click', () => dialog.close());
  header.addEventListener('click', () => show('login'));
  tools.querySelector('.welcome-open').addEventListener('click', () => show());
  switchMode.addEventListener('click', () => {
    mode = mode === 'register' ? 'login' : 'register';
    popupMessage.textContent = '';
    password.value = '';
    updateCopy();
    email.focus();
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    popupMessage.textContent = '';
    try {
      state = await request({ action: mode, email: email.value, password: password.value });
      form.reset();
      updateCopy();
      renderDiscount();
      cartMessage.textContent = state.eligible ? labels().active : '';
      dialog.close();
    } catch (error) {
      const text = labels();
      const message = { credentials: text.credentials, account: text.existing, login: text.loginError };
      if (error.message === 'account') {
        mode = 'login';
        password.value = '';
        updateCopy();
        password.focus();
      }
      popupMessage.textContent = message[error.message] || text.failure;
    } finally {
      submit.disabled = false;
    }
  });
  signOut.addEventListener('click', async () => {
    signOut.disabled = true;
    try {
      state = await request({ action: 'logout' });
      cartMessage.textContent = '';
      renderDiscount();
      updateCopy();
      dialog.close();
    } catch {
      popupMessage.textContent = labels().failure;
    } finally {
      signOut.disabled = false;
    }
  });

  const baseSend = sendOrder;
  sendOrder = async function () {
    if (pending) return;
    if (!state.eligible || !getTotals().count || !document.querySelector('#delivery').value) return baseSend();
    pending = true;
    send.disabled = true;
    const order = { ...cart };
    const original = buildOrderMessage();
    const totals = getTotals();
    try {
      const quote = await request({ action: 'checkout', cart: order });
      if (JSON.stringify(order) !== JSON.stringify(cart) || original !== buildOrderMessage()) {
        cartMessage.textContent = labels().changed;
        return;
      }
      const message = original.replace(
        tr('total') + ': ' + totals.total + ' AED\n',
        labels().discount + ': −' + format(quote.discount) + '\n' +
        tr('total') + ': ' + format(quote.total) + '\n' +
        'DOMASHNE ref: ' + quote.reference + '\n'
      );
      window.location.href = 'https://wa.me/971588756919?text=' + encodeURIComponent(message);
    } catch (error) {
      if (['login', 'used'].includes(error.message)) {
        state = { signedIn: error.message === 'used', eligible: false };
        renderDiscount();
        updateCopy();
      }
      const text = labels();
      cartMessage.textContent = ({ login: text.signedOut, used: text.used })[error.message] || text.failure;
    } finally {
      pending = false;
      send.disabled = false;
    }
  };

  document.addEventListener('domashne:cart-rendered', renderDiscount);
  document.querySelector('#shop-language').addEventListener('change', updateCopy);
  updateCopy();

  let seen = false;
  try { seen = Boolean(localStorage.getItem(seenKey)); } catch { /* Optional visit preference. */ }
  if (!state.signedIn && !seen) {
    setTimeout(() => {
      if (!state.signedIn && !document.querySelector('dialog[open], #overlay.visible, .category-panel.open')) show();
    }, 3500);
  }
});
