'use strict';
(() => {
 const toast = document.getElementById('validationToast');
 const message = document.getElementById('validationMessage');
 let timer, activeDialog;
 const hide = () => {
  clearTimeout(timer);
  if (toast.hidePopover && toast.matches(':popover-open')) toast.hidePopover();
  toast.hidden = true;
 };
 function showToast(text,kind){
  hide();
  activeDialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  (activeDialog || document.body).append(toast);
  toast.dataset.kind=kind;
  message.textContent = text;
  toast.hidden = false;
  toast.showPopover?.();
  timer = setTimeout(hide, kind==='success'?4000:7500);
 }
 window.showValidation=text=>showToast(text,'error');
 window.showSuccess=text=>showToast(text,'success');
 let invalidQueued = false;
 document.addEventListener('invalid', event => {
  if (invalidQueued) return;
  invalidQueued = true;
  queueMicrotask(() => { invalidQueued = false; });
  const field = event.target;
  const label = field.labels?.[0];
  const name = label?.querySelector('span')?.textContent || label?.childNodes[0]?.textContent.trim() || field.name;
  const instruction = field.validity.valueMissing ? 'Preencha' : 'Confira';
  window.showValidation(name ? instruction + ' o campo “' + name + '”.' : 'Confira o preenchimento do formulário.');
 }, true);
 document.addEventListener('close', event => {
  if (event.target === activeDialog) hide();
 }, true);
})();
