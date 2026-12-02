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
 const confirmation = document.getElementById('confirmationToast');
 const cancel = document.getElementById('cancelConfirmation');
 const accept = document.getElementById('acceptConfirmation');
 let confirmationDialog, confirmed, previousFocus;

 function closeConfirmation(){
  if (!confirmed) return;
  confirmed = null;
  if (confirmation.hidePopover && confirmation.matches(':popover-open')) confirmation.hidePopover();
  confirmation.hidden = true;
  if (previousFocus?.isConnected && (!confirmationDialog || confirmationDialog.open)) previousFocus.focus();
 }
 window.showConfirmation = (text, label, action) => {
  closeConfirmation();
  confirmationDialog = [...document.querySelectorAll('dialog[open]')].at(-1);
  previousFocus = document.activeElement;
  (confirmationDialog || document.body).append(confirmation);
  document.getElementById('confirmationMessage').textContent = text;
  accept.textContent = label;
  confirmed = action;
  confirmation.hidden = false;
  confirmation.showPopover?.();
  cancel.focus();
 };
 cancel.onclick = closeConfirmation;
 accept.onclick = () => {
  const action = confirmed;
  closeConfirmation();
  action?.();
 };
 document.addEventListener('keydown', event => {
  if (event.key !== 'Escape' || !confirmed) return;
  event.preventDefault();
  event.stopPropagation();
  closeConfirmation();
 }, true);
 document.addEventListener('close', event => {
  if (event.target === confirmationDialog) closeConfirmation();
 }, true);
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
