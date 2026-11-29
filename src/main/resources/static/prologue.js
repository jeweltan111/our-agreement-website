(() => {
  const dialog=document.querySelector('#author-note');
  const copy=document.querySelector('.author-copy');
  document.querySelectorAll('#screen-about .about-text p').forEach(p=>copy.append(p.cloneNode(true)));
  const open=()=>{if(!dialog.open){dialog.showModal();document.querySelector('.author-paper').focus({preventScroll:true});dialog.scrollTop=0;}};
  document.querySelector('#startBtn').addEventListener('click',open);
  document.querySelector('.author-reopen').addEventListener('click',open);
  document.querySelector('.author-continue').addEventListener('click',()=>dialog.close());
  dialog.addEventListener('close',()=>document.querySelector('#showLoginBtn').focus({preventScroll:true}));
})();
