import type { AlertButton, AlertOptions } from 'react-native';

let dialogId = 0;

// Keep native button labels and callbacks, including destructive and cancel actions.
export const Alert = {
  alert(title: string, message?: string, buttons?: AlertButton[], options?: AlertOptions): void {
    const previousFocus = document.activeElement as HTMLElement | null;
    const dialog = document.createElement('dialog');
    const titleId = `studysnap-dialog-title-${++dialogId}`;
    dialog.setAttribute('aria-labelledby', titleId);
    Object.assign(dialog.style, { maxWidth: '440px', width: 'calc(100% - 48px)', boxSizing: 'border-box', border: '1px solid #888', borderRadius: '16px', padding: '24px', fontFamily: 'system-ui', colorScheme: 'light dark' });
    const heading = document.createElement('h2');
    heading.id = titleId;
    heading.textContent = title;
    const body = document.createElement('p');
    body.textContent = message ?? '';
    body.style.whiteSpace = 'pre-wrap';
    const actions = document.createElement('div');
    Object.assign(actions.style, { display: 'flex', gap: '12px', flexWrap: 'wrap', justifyContent: 'flex-end' });
    const choices = buttons?.length ? buttons : [{ text: 'OK' }];
    function close() { dialog.close(); dialog.remove(); previousFocus?.focus(); }
    for (const choice of choices) {
      const button = document.createElement('button');
      button.textContent = choice.text ?? 'OK';
      Object.assign(button.style, { minHeight: '48px', padding: '8px 16px', cursor: 'pointer' });
      if (choice.style === 'destructive') button.style.color = '#b42318';
      button.onclick = () => { close(); choice.onPress?.(); };
      actions.append(button);
    }
    dialog.addEventListener('cancel', (event) => {
      event.preventDefault();
      const cancel = choices.find((choice) => choice.style === 'cancel');
      if (cancel || options?.cancelable) { close(); cancel?.onPress?.(); options?.onDismiss?.(); }
    });
    dialog.append(heading, body, actions);
    document.body.append(dialog);
    dialog.showModal();
    const cancelIndex = choices.findIndex((choice) => choice.style === 'cancel');
    (actions.children[Math.max(0, cancelIndex)] as HTMLButtonElement).focus();
  }
};
