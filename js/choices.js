/* Поля остаются источником значений. Список строится из актуальных options при открытии. */
function bindAppChoices() {
  const layer = document.createElement('div');
  layer.className = 'choice-layer modal';
  layer.hidden = true;
  layer.innerHTML = '<div class="choice-panel" role="dialog"><div class="choice-items"></div></div>';
  const panel = layer.firstElementChild;
  const items = panel.firstElementChild;
  panel.id = 'appChoicePanel';
  document.body.appendChild(layer);
  let field = null, touch = null, prefix = '', lastKey = 0;
  const observer = new MutationObserver(() => {
    if (!field || field.disabled || !field.getClientRects().length) close(false);
    else populate();
  });

  function target(event) {
    const select = event.target.closest?.('select:not(.visually-hidden):not([multiple])');
    return select && !select.disabled && select.size <= 1 ? select : null;
  }

  // В Safari на iOS focus() из обработчика тапа открывает системный picker.
  // Возвращаем фокус только при закрытии с клавиатуры.
  function close(restore = false) {
    if (!field) return;
    const old = field;
    field = null;
    observer.disconnect();
    layer.hidden = true;
    old.setAttribute('aria-expanded', 'false');
    items.replaceChildren();
    if (restore && old.isConnected) old.focus({preventScroll:true});
  }

  function position() {
    if (!field) return;
    const rect = field.getBoundingClientRect();
    if (!rect.width || !rect.height || field.disabled) return close(false);
    const viewport = window.visualViewport;
    const x = viewport?.offsetLeft || 0, y = viewport?.offsetTop || 0;
    const width = viewport?.width || innerWidth, height = viewport?.height || innerHeight;
    const below = y + height - rect.bottom - 16, above = rect.top - y - 16;
    const up = below < Math.min(318, items.scrollHeight + 12) && above > below;
    const room = Math.max(above, below);
    const centered = room < 136;
    const w = Math.min(width - 24, Math.max(232, rect.width, field.id === 'setAiModel' ? 340 : 0));
    panel.style.width = `${w}px`;
    panel.style.left = `${Math.max(x + 12, Math.min(rect.left, x + width - w - 12))}px`;
    items.style.maxHeight = `${Math.max(44, Math.min(350, (centered ? height - 32 : up ? above : below) - 12))}px`;
    const top = centered ? y + (height - panel.offsetHeight) / 2 : up ? rect.top - panel.offsetHeight - 6 : rect.bottom + 6;
    panel.style.top = `${Math.max(y + 8, Math.min(top, y + height - panel.offsetHeight - 8))}px`;
  }

  function focusItem(button) {
    if (!button) return;
    button.focus({preventScroll:true});
    const row = button.parentElement;
    const top = row.offsetTop, bottom = top + row.offsetHeight;
    if (top < items.scrollTop) items.scrollTop = top;
    else if (bottom > items.scrollTop + items.clientHeight) items.scrollTop = bottom - items.clientHeight;
  }

  const optionByButton = new WeakMap();
  function choose(option, keyboard = false) {
    const control = field;
    if (!control || control.disabled || !control.contains(option) || option.matches(':disabled')) return;
    const changed = control.selectedIndex !== option.index;
    control.selectedIndex = option.index;
    close(keyboard);
    if (!changed) return;
    for (const name of ['input', 'change']) control.dispatchEvent(new Event(name, {bubbles:true}));
  }

  function favoriteButton(actions, name) {
    const star = document.createElement('button');
    star.className = 'choice-star';
    star.type = 'button';
    star.innerHTML = '<svg width="19" height="19" viewBox="0 0 24 24" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round" aria-hidden="true"><path d="M12 2.6 15 8.7 21.8 9.7 16.9 14.5 18.1 21.2 12 18 5.9 21.2 7.1 14.5 2.2 9.7 9 8.7Z"/></svg>';
    function update() {
      const pinned = actions.has(name);
      star.title = t(pinned ? 'chirp.unstar' : 'chirp.star');
      star.setAttribute('aria-label', `${star.title}: ${name}`);
      star.setAttribute('aria-pressed', String(pinned));
    }
    star.onclick = () => { actions.toggle(name); update(); };
    update();
    return star;
  }

  function populate() {
    const fragment = document.createDocumentFragment();
    const actions = window.LCChirp?.voiceActions(field);
    const options = [...field.querySelectorAll('option')];
    if (actions) options.sort((a, b) => Number(actions.has(b.value)) - Number(actions.has(a.value)));
    for (const option of options) {
      if (option.hidden || option.parentElement.hidden) continue;
      const row = document.createElement('div');
      row.className = 'choice-row';
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'choice-option';
      button.disabled = option.matches(':disabled');
      button.setAttribute('aria-pressed', String(option.selected));
      button.textContent = option.label || option.textContent;
      optionByButton.set(button, option);
      button.onclick = () => choose(option);
      row.appendChild(button);
      if (actions && !button.disabled) row.appendChild(favoriteButton(actions, option.value));
      fragment.appendChild(row);
    }
    items.replaceChildren(fragment);
    if (!items.children.length) return close();
    position();
    const selected = items.querySelector('.choice-option[aria-pressed="true"]:not([disabled])');
    const first = items.querySelector('.choice-option:not([disabled])');
    const pinned = actions && options.some(option => actions.has(option.value));
    items.scrollTop = 0;
    focusItem(pinned ? first : selected || first);
  }

  function open(control) {
    if (field === control) return;
    close(false);
    field = control;
    prefix = '';
    control.setAttribute('aria-haspopup','dialog');
    control.setAttribute('aria-expanded','true');
    control.setAttribute('aria-controls',panel.id);
    const label = control.getAttribute('aria-label') || document.getElementById(control.getAttribute('aria-labelledby'))?.textContent || control.labels?.[0]?.firstChild?.textContent || control.selectedOptions[0]?.label;
    panel.setAttribute('aria-label', label?.trim() || control.id);
    layer.hidden = false;
    populate();
    if (field) observer.observe(control, {subtree:true,childList:true,characterData:true,attributes:true,attributeFilter:['disabled','hidden','label','selected']});
  }

  // Подавляем системный popup до его открытия. Скролл пальцем не является выбором.
  document.addEventListener('mousedown', event => {
    const control = target(event);
    if (control && event.button === 0) event.preventDefault();
  }, true);
  document.addEventListener('touchstart', event => {
    const point = event.touches[0];
    touch = event.touches.length === 1 && target(event) ? {x:point.clientX, y:point.clientY, field:target(event)} : null;
  }, {capture:true, passive:true});
  document.addEventListener('touchcancel', () => { touch = null; }, true);
  document.addEventListener('touchmove', event => {
    if (!touch) return;
    const point = event.touches[0];
    if (event.touches.length !== 1 || Math.hypot(point.clientX - touch.x, point.clientY - touch.y) > 9) touch = null;
  }, {capture:true, passive:true});
  document.addEventListener('touchend', event => {
    const start = touch;
    touch = null;
    if (!start || target(event) !== start.field) return;
    const point = event.changedTouches[0];
    if (Math.hypot(point.clientX - start.x, point.clientY - start.y) > 9) return;
    event.preventDefault();
    open(start.field);
  }, {capture:true, passive:false});
  document.addEventListener('click', event => {
    const control = target(event);
    if (!control) return;
    event.preventDefault();
    event.stopPropagation();
    open(control);
  }, true);
  layer.onclick = event => { if (event.target === layer) close(); };
  layer.addEventListener('wheel', event => {
    if (!items.contains(event.target) || (event.deltaY < 0 ? items.scrollTop <= 0 : items.scrollTop + items.clientHeight >= items.scrollHeight - 1)) event.preventDefault();
  }, {passive:false});
  document.addEventListener('keydown', event => {
    const control = target(event);
    const key = event.key;
    const typing = key.length === 1 && key !== ' ' && !event.metaKey && !event.altKey && !event.ctrlKey;
    if (!field && (!control || (!typing && !['Enter',' ','ArrowUp','ArrowDown','Home','End','F4'].includes(key)))) return;
    if (event.metaKey || event.ctrlKey) return;
    event.stopImmediatePropagation();
    event.preventDefault();
    if (!field) {
      open(control);
      if (!field || !typing) return;
    }
    if (key === 'Escape') return close(true);
    const buttons = [...items.querySelectorAll(key === 'Tab' ? 'button:not([disabled])' : '.choice-option:not([disabled])')];
    if (!buttons.length) return close();
    const current = document.activeElement;
    const index = buttons.indexOf(key !== 'Tab' && current.classList.contains('choice-star') ? current.previousElementSibling : current);
    if (key === 'ArrowRight' && current.nextElementSibling?.classList.contains('choice-star')) return focusItem(current.nextElementSibling);
    if (key === 'ArrowLeft' && current.classList.contains('choice-star')) return focusItem(current.previousElementSibling);
    if (key === 'Enter' || key === ' ') {
      if (!items.contains(current) || current.disabled) return;
      const option = optionByButton.get(current);
      if (option) choose(option, true);
      else current.click();
      return;
    }
    if (typing) {
      const now = Date.now();
      prefix = (now - lastKey < 650 ? prefix : '') + key.toLocaleLowerCase();
      lastKey = now;
      return focusItem(buttons.find(b => b.textContent.trim().toLocaleLowerCase().startsWith(prefix)));
    }
    const delta = key === 'ArrowUp' || (key === 'Tab' && event.shiftKey) ? -1 : 1;
    if (['Tab','ArrowDown','ArrowUp','Home','End'].includes(key)) {
      focusItem(buttons[key === 'Home' ? 0 : key === 'End' ? buttons.length - 1 : (index + delta + buttons.length) % buttons.length]);
    }
  }, true);
  window.addEventListener('resize', position);
  window.visualViewport?.addEventListener('resize', position);
  window.visualViewport?.addEventListener('scroll', position);
  window.addEventListener('popstate', () => close(false));
  window.addEventListener('pagehide', () => close(false));
}
