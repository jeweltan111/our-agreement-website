(() => {
  const dialog=document.querySelector('#author-note');
  const paper = dialog.querySelector('.author-paper');
  const ledgerLink = document.querySelector('.album-author');
  let fromLedger = false;
  const open = (event) => {
    fromLedger = event.currentTarget === ledgerLink;
    if (fromLedger) event.preventDefault();
    document.querySelector('.author-continue').textContent = fromLedger ? '收好这封信' : '收好这封信，开始旅程';
    if (dialog.open) return;
    dialog.showModal();
    paper.scrollTop = 0;
    paper.focus({preventScroll:true});
  };
  ledgerLink.addEventListener('click',open);
  document.querySelector('#startBtn').addEventListener('click',open);
  document.querySelector('.author-reopen').addEventListener('click',open);
  document.querySelector('.author-continue').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>(fromLedger ? ledgerLink : document.querySelector('#showLoginBtn')).focus({preventScroll:true}));
})();
