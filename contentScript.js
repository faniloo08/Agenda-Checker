// contentScript.js

// tries multiple strategies to find the message input in Wink
function findMessageBox() {
  // 1. focused element if it's editable
  const active = document.activeElement;
  if (active && (active.tagName === 'TEXTAREA' || active.isContentEditable || active.tagName === 'INPUT')) return active;

  // 2. common editors: textarea
  const ta = document.querySelector('textarea');
  if (ta) return ta;

  // 3. contenteditable rich text areas
  const ce = document.querySelector('[contenteditable="true"], div[role="textbox"]');
  if (ce) return ce;

  // 4. fallback: first input with sizeable height
  const bigInputs = Array.from(document.querySelectorAll('input,textarea,div[contenteditable]')).find(el=>{
    const r = el.getBoundingClientRect();
    return r.width > 200 && r.height > 20;
  });
  return bigInputs || null;
}

function insertTextIntoBox(box, text) {
  if (!box) throw new Error('Aucun champ trouvé');
  if (box.tagName === 'TEXTAREA' || box.tagName === 'INPUT') {
    // append at end
    box.focus();
    box.value = (box.value ? box.value + '\n\n' : '') + text;
    // dispatch input event so app notices change
    box.dispatchEvent(new Event('input', { bubbles: true }));
    box.dispatchEvent(new Event('change', { bubbles: true }));
    return;
  }
  if (box.isContentEditable || box.getAttribute('contenteditable') === 'true' || box.getAttribute('role') === 'textbox') {
    box.focus();
    // insert at caret if possible, else append
    const sel = window.getSelection();
    if (sel && sel.rangeCount > 0) {
      const range = sel.getRangeAt(0);
      const node = document.createTextNode('\n\n' + text);
      range.collapse(false);
      range.insertNode(node);
      // move caret after inserted node
      range.setStartAfter(node);
      sel.removeAllRanges();
      sel.addRange(range);
    } else {
      box.innerText = (box.innerText ? box.innerText + '\n\n' : '') + text;
    }
    // notify app by input events
    box.dispatchEvent(new Event('input', { bubbles: true }));
    box.dispatchEvent(new Event('blur', { bubbles: true }));
    return;
  }
  // fallback: alert
  alert('Impossible d\'insérer automatiquement : aucun champ de message détecté.');
}

// listen messages from popup
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
  if (msg?.action === 'insertSlots') {
    try {
      const box = findMessageBox();
      insertTextIntoBox(box, msg.text);
      sendResponse({ ok: true });
    } catch (err) {
      console.error(err);
      sendResponse({ ok:false, error: err.message });
    }
  }
});
