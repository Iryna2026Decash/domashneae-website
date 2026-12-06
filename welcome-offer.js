window.addEventListener('DOMContentLoaded', async () => {
  const request = async data => {
    const response = await fetch('/api/welcome-offer', data ? {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(data),
    } : undefined);
    const result = await response.json();
    if (!response.ok) throw new Error(result.error);
    return result;
  };
  try {
    if (!(await request()).enabled) return;
  } catch {
    return;
  }
  const offer = {
    en: ['Get 15% off your first online order', 'Enter your email and we’ll send you a personal code. Valid once per email. Delivery fees are excluded.', 'Get my 15%', 'If you’re eligible, your code is on its way. Check your inbox.', 'Promo code', 'Apply', 'Welcome discount', 'That code is invalid, expired or already used.', 'Please try again in a moment.', 'Email', 'Close', 'Remove code'],
    ru: ['Скидка 15% на первый онлайн-заказ', 'Оставьте email, и мы пришлём личный код. Один раз на email. Скидка не действует на платную доставку.', 'Получить скидку 15%', 'Если вам доступна скидка, мы отправили код. Проверьте почту.', 'Промокод', 'Применить', 'Скидка на первый заказ', 'Код неверный, просрочен или уже использован.', 'Попробуйте ещё раз через минуту.', 'Электронная почта', 'Закрыть', 'Убрать код'],
    uk: ['Знижка 15% на перше онлайн-замовлення', 'Залиште email, і ми надішлемо особистий код. Один раз на email. Знижка не діє на платну доставку.', 'Отримати знижку 15%', 'Якщо вам доступна знижка, ми надіслали код. Перевірте пошту.', 'Промокод', 'Застосувати', 'Знижка на перше замовлення', 'Код недійсний, прострочений або вже використаний.', 'Спробуйте ще раз за хвилину.', 'Електронна пошта', 'Закрити', 'Прибрати код'],
  };
  const labels = () => offer[currentLanguage];
  const format = cents => (cents / 100).toFixed(2) + ' AED';
  const read = key => { try { return localStorage.getItem(key); } catch { return null; } };
  const write = (key, value) => {
    try {
      if (value) localStorage.setItem(key, value);
      else localStorage.removeItem(key);
    } catch { /* The current page still works when storage is disabled. */ }
  };
  const codeKey = 'domashne-welcome-code';
  const seenKey = 'domashne-welcome-seen';
  let code = '';
  let pending = false;
  const dialog = document.createElement('dialog');
  dialog.className = 'welcome-dialog';
  dialog.setAttribute('aria-labelledby', 'welcome-title');
  dialog.innerHTML = '<button type="button" class="welcome-close">×</button><h2 id="welcome-title"></h2><p></p><form><input type="email" required autocomplete="email" maxlength="254"><button type="submit"></button></form><p class="welcome-status" role="status"></p>';
  document.body.append(dialog);

  const tools = document.createElement('div');
  tools.className = 'welcome-cart';
  tools.innerHTML = '<button type="button" class="welcome-open"></button><form><input autocomplete="off" maxlength="16"><button type="submit"></button><button type="button" class="welcome-remove" hidden></button></form><p class="welcome-status" role="status"></p>';
  document.querySelector('.cart-form').append(tools);
  const row = document.createElement('div');
  row.className = 'welcome-discount';
  row.hidden = true;
  document.querySelector('#delivery-row').before(row);
  const field = tools.querySelector('input');
  const cartMessage = tools.querySelector('.welcome-status');
  const popupMessage = dialog.querySelector('.welcome-status');
  const send = document.querySelector('.sheet .send');

  function updateCopy() {
    const [title, detail, signup, , promo, apply, , , , email, close, remove] = labels();
    dialog.querySelector('h2').textContent = title;
    dialog.querySelector('p').textContent = detail;
    dialog.querySelector('.welcome-close').setAttribute('aria-label', close);
    const emailField = dialog.querySelector('input');
    emailField.placeholder = email;
    emailField.setAttribute('aria-label', email);
    dialog.querySelector('[type=submit]').textContent = signup;
    tools.querySelector('.welcome-open').textContent = title;
    tools.querySelector('.welcome-remove').textContent = remove;
    field.placeholder = promo;
    field.setAttribute('aria-label', promo);
    tools.querySelector('[type=submit]').textContent = apply;
  }

  function renderDiscount() {
    const totals = getTotals();
    row.hidden = !code || !totals.count;
    tools.querySelector('.welcome-remove').hidden = !code;
    if (row.hidden) {
      document.querySelector('#total').textContent = totals.total + ' AED';
      return;
    }
    const discount = Math.round(totals.subtotal * 15);
    row.textContent = labels()[6] + ' −' + format(discount);
    document.querySelector('#total').textContent = format(totals.total * 100 - discount);
  }

  function show() {
    if (dialog.open) return;
    updateCopy();
    dialog.showModal();
    write(seenKey, '1');
  }
  dialog.querySelector('.welcome-close').addEventListener('click', () => dialog.close());
  tools.querySelector('.welcome-open').addEventListener('click', show);
  dialog.querySelector('form').addEventListener('submit', async event => {
    event.preventDefault();
    const button = dialog.querySelector('[type=submit]');
    button.disabled = true;
    try {
      await request({ action: 'issue', email: dialog.querySelector('input').value, language: currentLanguage });
      popupMessage.textContent = labels()[3];
    } catch {
      popupMessage.textContent = labels()[8];
    } finally {
      button.disabled = false;
    }
  });

  async function apply(candidate) {
    if (pending) return;
    pending = true;
    send.disabled = true;
    const button = tools.querySelector('[type=submit]');
    button.disabled = true;
    try {
      candidate = candidate.trim().toUpperCase();
      await request({ action: 'validate', code: candidate });
      code = candidate;
      write(codeKey, code);
      field.value = code;
      cartMessage.textContent = '';
    } catch (error) {
      if (error.message === 'code' && candidate === read(codeKey)) write(codeKey, '');
      cartMessage.textContent = labels()[error.message === 'code' ? 7 : 8];
    } finally {
      pending = false;
      send.disabled = false;
      button.disabled = false;
      renderDiscount();
    }
  }

  tools.querySelector('form').addEventListener('submit', event => {
    event.preventDefault();
    apply(field.value);
  });
  tools.querySelector('.welcome-remove').addEventListener('click', () => {
    if (pending) return;
    code = '';
    field.value = '';
    cartMessage.textContent = '';
    write(codeKey, '');
    renderDiscount();
  });

  const baseSend = sendOrder;
  sendOrder = async function () {
    if (pending) return;
    if (!code || !getTotals().count || !document.querySelector('#delivery').value) return baseSend();
    pending = true;
    send.disabled = true;
    const order = { ...cart };
    const original = buildOrderMessage();
    const totals = getTotals();
    try {
      const quote = await request({ action: 'checkout', code, cart: order });
      if (JSON.stringify(order) !== JSON.stringify(cart) || original !== buildOrderMessage()) {
        cartMessage.textContent = labels()[8];
        return;
      }
      const message = original.replace(
        tr('total') + ': ' + totals.total + ' AED\n',
        labels()[6] + ': −' + format(quote.discount) + '\n' +
        tr('total') + ': ' + format(quote.total) + '\n' +
        'DOMASHNE ref: ' + quote.reference + '\n'
      );
      window.location.href = 'https://wa.me/971588756919?text=' + encodeURIComponent(message);
    } catch (error) {
      cartMessage.textContent = labels()[error.message === 'code' ? 7 : 8];
    } finally {
      pending = false;
      send.disabled = false;
    }
  };

  document.addEventListener('domashne:cart-rendered', renderDiscount);
  document.querySelector('#shop-language').addEventListener('change', updateCopy);
  updateCopy();

  const linkCode = new URLSearchParams(location.hash.slice(1)).get('welcome');
  if (linkCode !== null) {
    const url = new URL(location.href);
    url.hash = '';
    history.replaceState(history.state, '', url);
  }
  const saved = linkCode || read(codeKey);
  if (saved) await apply(saved);
  else if (!read(seenKey)) {
    setTimeout(() => {
      if (!document.querySelector('dialog[open], #overlay.visible, .category-panel.open')) show();
    }, 3500);
  }
});
