/* Reused by the parchment letter and the partner address book. */
function createAccountPicker(host, onSelect) {
  host.innerHTML = `<label>查找对方的账号<input type="search" maxlength="50" autocomplete="off" placeholder="输入对方的用户名"></label>
    <div class="account-matches"></div><small role="status"></small>`;
  const search = host.querySelector('input');
  const matches = host.querySelector('.account-matches');
  const status = host.querySelector('[role="status"]');
  let selected = null, version = 0, timer;

  function reset(account = null) {
    clearTimeout(timer);
    version++;
    selected = account;
    matches.replaceChildren();
    search.value = account?.username || '';
    status.textContent = account ? '已选中 ' + account.nickname + '（' + account.username + '）' : '';
  }
  search.addEventListener('input', () => {
    clearTimeout(timer);
    const ticket = ++version, query = search.value.trim();
    selected = null;
    matches.replaceChildren();
    status.textContent = query ? '正在查找…' : '';
    if (!query) return;
    timer = setTimeout(async () => {
      try {
        const response = await fetch('/api/partners/accounts?username=' + encodeURIComponent(query), {cache:'no-store'});
        if (!response.ok) throw new Error(response.status === 401 ? '请先登录' : '查询失败，请重试');
        const accounts = await response.json();
        if (ticket !== version) return;
        status.textContent = accounts.length ? '请选择要一起许愿的人。' : '没有找到这个账号，请确认对方的用户名。';
        for (const account of accounts) {
          const button = document.createElement('button');
          button.type = 'button';
          button.textContent = account.nickname + '（' + account.username + '）';
          button.addEventListener('click', () => { reset(account); onSelect(account); });
          matches.append(button);
        }
      } catch (error) { if (ticket === version) status.textContent = error.message; }
    }, 220);
  });
  return {reset, get value() { return selected; }};
}
