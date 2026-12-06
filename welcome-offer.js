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
      description: 'Enter your email and we’ll apply your discount in the cart. Delivery fees are excluded.',
      activate: 'Get my 15%', email: 'Email', close: 'Close', discount: 'First-order discount',
      active: 'Your 15% first-order discount is active.',
      details: 'You’ll see your savings in the cart. Delivery fees are excluded.', continueShopping: 'Continue shopping',
      used: 'The first-order discount has already been used for this email.',
      invalidEmail: 'Enter a valid email address.',
      failure: 'Please try again in a moment.',
      changed: 'Your cart changed. Review the total and send your order again.',
      signedOut: 'Enter your email again to activate your discount.',
      phone: 'WhatsApp number for your first-order discount',
      invalidPhone: 'Enter your WhatsApp number, including the country code if it is outside the UAE.',
      ineligiblePhone: 'The welcome discount is unavailable for this order. Check your number or continue at the updated total.',
    },
    ru: {
      offer: 'Скидка 15% на первый онлайн-заказ',
      description: 'Оставьте email, и скидка сразу появится в корзине. Платная доставка в скидку не входит.',
      activate: 'Получить скидку 15%', email: 'Электронная почта', close: 'Закрыть', discount: 'Скидка на первый заказ',
      active: 'Скидка 15% на ваш первый заказ активна.',
      details: 'Сумму скидки вы увидите в корзине. Скидка действует на товары и не распространяется на доставку.', continueShopping: 'Продолжить покупки',
      used: 'Скидка на первый заказ для этого email уже использована.',
      invalidEmail: 'Введите действующий адрес электронной почты.',
      failure: 'Попробуйте ещё раз через минуту.',
      changed: 'Корзина изменилась. Проверьте сумму и отправьте заказ ещё раз.',
      signedOut: 'Введите email ещё раз, чтобы активировать скидку.',
      phone: 'Номер WhatsApp для скидки на первый заказ',
      invalidPhone: 'Введите номер WhatsApp. Для номера за пределами ОАЭ укажите код страны.',
      ineligiblePhone: 'Скидка для этого заказа недоступна. Проверьте номер или продолжите с новой суммой.',
    },
    uk: {
      offer: 'Знижка 15% на перше онлайн-замовлення',
      description: 'Залиште email, і знижка одразу з’явиться в кошику. Платна доставка не входить у знижку.',
      activate: 'Отримати знижку 15%', email: 'Електронна пошта', close: 'Закрити', discount: 'Знижка на перше замовлення',
      active: 'Знижка 15% на ваше перше замовлення активна.',
      details: 'Суму знижки ви побачите в кошику. Знижка діє на товари й не поширюється на доставку.', continueShopping: 'Продовжити покупки',
      used: 'Знижку на перше замовлення для цього email вже використано.',
      invalidEmail: 'Введіть дійсну адресу електронної пошти.',
      failure: 'Спробуйте ще раз за хвилину.',
      changed: 'Кошик змінився. Перевірте суму та надішліть замовлення ще раз.',
      signedOut: 'Введіть email ще раз, щоб активувати знижку.',
      phone: 'Номер WhatsApp для знижки на перше замовлення',
      invalidPhone: 'Введіть номер WhatsApp. Для номера за межами ОАЕ вкажіть код країни.',
      ineligiblePhone: 'Знижка для цього замовлення недоступна. Перевірте номер або продовжте з новою сумою.',
    },
  };
  const labels = () => copy[currentLanguage];
  const format = cents => (cents / 100).toFixed(2) + ' AED';
  const seenKey = 'domashne-email-offer-seen';
  let pending = false;
  let declinedPhone = null;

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
        <input type="email" name="email" required autocomplete="email" maxlength="254">
        <button type="submit"></button>
      </form>
      <button type="button" class="welcome-continue" hidden></button>
      <p class="welcome-status" role="status"></p>
    </div>`;
  document.body.append(dialog);

  const tools = document.createElement('div');
  tools.className = 'welcome-cart';
  tools.innerHTML = '<button type="button" class="welcome-open"></button><label class="welcome-phone" hidden><span></span><input type="tel" autocomplete="tel" maxlength="35" placeholder="+971"></label><p class="welcome-status" role="status"></p>';
  document.querySelector('.cart-form').append(tools);

  const row = document.createElement('div');
  row.className = 'welcome-discount';
  row.hidden = true;
  document.querySelector('#delivery-row').before(row);
  const title = dialog.querySelector('h2');
  const description = dialog.querySelector('#welcome-description');
  const form = dialog.querySelector('form');
  const continueButton = dialog.querySelector('.welcome-continue');
  const email = form.elements.email;
  const submit = form.querySelector('[type=submit]');
  const openButton = tools.querySelector('.welcome-open');
  const phoneLabel = tools.querySelector('.welcome-phone');
  const phone = phoneLabel.querySelector('input');
  const cartMessage = tools.querySelector('.welcome-status');
  const popupMessage = dialog.querySelector('.welcome-status');
  const send = document.querySelector('.sheet .send');

  function updateCopy() {
    const text = labels();
    title.textContent = state.eligible ? text.active : text.offer;
    description.textContent = state.eligible ? text.details : text.description;
    form.hidden = Boolean(state.eligible);
    continueButton.hidden = !state.eligible;
    continueButton.textContent = text.continueShopping;
    dialog.querySelector('.welcome-close').setAttribute('aria-label', text.close);
    email.placeholder = text.email;
    email.setAttribute('aria-label', text.email);
    submit.textContent = text.activate;
    openButton.textContent = text.activate;
    openButton.hidden = state.eligible || state.signedIn;
    phoneLabel.hidden = !state.eligible;
    phoneLabel.querySelector('span').textContent = text.phone;
  }

  function renderDiscount() {
    const totals = getTotals();
    row.hidden = !state.eligible || declinedPhone !== null || !totals.count;
    if (row.hidden) {
      document.querySelector('#total').textContent = totals.total + ' AED';
      return;
    }
    const quote = DomashneCatalog.getWelcomeQuote(cart);
    row.textContent = labels().discount + ' −' + format(quote.discount);
    document.querySelector('#total').textContent = format(quote.total);
  }

  function show() {
    if (dialog.open || state.eligible) return;
    popupMessage.textContent = '';
    updateCopy();
    dialog.showModal();
    try { localStorage.setItem(seenKey, '1'); } catch { /* Optional visit preference. */ }
  }

  dialog.querySelector('.welcome-close').addEventListener('click', () => dialog.close());
  continueButton.addEventListener('click', () => dialog.close());
  openButton.addEventListener('click', show);
  phone.addEventListener('input', () => {
    if (declinedPhone !== null && phone.value.trim() !== declinedPhone) {
      declinedPhone = null;
      cartMessage.textContent = '';
      renderDiscount();
    }
  });
  form.addEventListener('submit', async event => {
    event.preventDefault();
    submit.disabled = true;
    popupMessage.textContent = '';
    try {
      state = await request({ action: 'activate', email: email.value });
      form.reset();
      declinedPhone = null;
      updateCopy();
      renderDiscount();
      cartMessage.textContent = labels().active;
      if (dialog.open) continueButton.focus();
    } catch (error) {
      const text = labels();
      popupMessage.textContent = ({ email: text.invalidEmail, used: text.used })[error.message] || text.failure;
    } finally {
      submit.disabled = false;
    }
  });

  const baseSend = sendOrder;
  sendOrder = async function () {
    if (pending) return;
    if (!state.eligible || declinedPhone !== null || !getTotals().count || !document.querySelector('#delivery').value) return baseSend();
    const number = phone.value.trim();
    if (!number) {
      cartMessage.textContent = labels().invalidPhone;
      phone.focus();
      return;
    }
    pending = true;
    send.disabled = true;
    const order = { ...cart };
    const original = buildOrderMessage();
    const totals = getTotals();
    try {
      const quote = await request({ action: 'checkout', cart: order, phone: number });
      if (JSON.stringify(order) !== JSON.stringify(cart) || original !== buildOrderMessage() || number !== phone.value.trim()) {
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
      if (error.message === 'offer' && number === phone.value.trim()) {
        declinedPhone = number;
        renderDiscount();
      }
      if (error.message === 'phone') phone.focus();
      cartMessage.textContent = ({
        login: text.signedOut, used: text.used, phone: text.invalidPhone, offer: text.ineligiblePhone,
      })[error.message] || text.failure;
    } finally {
      pending = false;
      send.disabled = false;
    }
  };

  document.addEventListener('domashne:cart-rendered', renderDiscount);
  document.querySelector('#shop-language').addEventListener('change', updateCopy);
  updateCopy();

  renderDiscount();
  if (state.eligible) cartMessage.textContent = labels().active;

  let seen = false;
  try { seen = Boolean(localStorage.getItem(seenKey)); } catch { /* Optional visit preference. */ }
  if (!state.signedIn && !seen) {
    setTimeout(() => {
      if (!state.signedIn && !document.querySelector('dialog[open], #overlay.visible, .category-panel.open')) show();
    }, 3500);
  }
});
