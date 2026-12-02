const API_URL = "/api/promises";
const AUTH_API = "/api/auth";
let signedInId = null;

async function readAuthResponse(response) {
    const text = await response.text();
    try { return JSON.parse(text); }
    catch { return { message: text }; }
}

function setAuthPending(form, pending) {
    const button = form.querySelector('button[type="submit"]');
    button.dataset.label ||= button.textContent;
    button.disabled = pending;
    button.textContent = pending ? '正在连接，请稍候…' : button.dataset.label;
    form.setAttribute('aria-busy', String(pending));
}


// =====================================================
// 页面切换
// =====================================================

function showScreen(screenId) {

    document
        .querySelectorAll(".screen")
        .forEach(screen => {
            screen.classList.remove("active");
        });

    const target =
        document.getElementById(screenId);

    if (target) {
        target.classList.add("active");
    }

    window.scrollTo(0, 0);

    if (screenId === "screen-list") loadPromises();

    // 打开约定对象管理页面时，刷新对象列表
    if (screenId === "screen-partners") {
        loadPartners();
    }
}


// =====================================================
// Toast
// =====================================================

function showToast(text) {

    const toast =
        document.getElementById("toast");

    toast.textContent = text;

    toast.classList.add("show");

    setTimeout(() => {
        toast.classList.remove("show");
    }, 2000);
}


// =====================================================
// 防止约定内容中的 HTML 破坏页面
// =====================================================

function escapeHtml(value) {

    if (value === null || value === undefined) {
        return "";
    }

    return String(value)
        .replace(/&/g, "&amp;")
        .replace(/</g, "&lt;")
        .replace(/>/g, "&gt;")
        .replace(/"/g, "&quot;")
        .replace(/'/g, "&#039;");
}


// =====================================================
// 状态文字
// =====================================================

function getStatusText(status) {

    const statusMap = {
        DRAFT: "草稿",
        WAITING: "等待确认",
        ACTIVE: "进行中",
        IN_PROGRESS: "进行中",
        COMPLETED: "已完成",
        EXPIRED: "已过期",
        CANCELLED: "已取消"
    };

    return statusMap[status] || status || "进行中";
}


// =====================================================
// 开场 → 登录 / 注册
// =====================================================

document
    .getElementById("startBtn")
    .onclick = () => {

        showScreen("screen-auth");

    };


// =====================================================
// 登录 / 注册选择
// =====================================================

const authChoice =
    document.getElementById("auth-choice");

const loginForm =
    document.getElementById("loginForm");

const registerForm =
    document.getElementById("registerForm");


document
    .getElementById("showLoginBtn")
    .onclick = () => {

        authChoice.classList.add("hidden");

        loginForm.classList.remove("hidden");

    };


document
    .getElementById("showRegisterBtn")
    .onclick = () => {

        authChoice.classList.add("hidden");

        registerForm.classList.remove("hidden");

    };


// =====================================================
// 返回登录 / 注册选择
// =====================================================

function backToAuthChoice() {

    loginForm.classList.add("hidden");

    registerForm.classList.add("hidden");

    authChoice.classList.remove("hidden");

}


document
    .getElementById("backToAuthChoice1")
    .onclick = backToAuthChoice;


document
    .getElementById("backToAuthChoice2")
    .onclick = backToAuthChoice;


// =====================================================
// 注册
// =====================================================

registerForm.onsubmit = async function (e) {

    e.preventDefault();
    if (registerForm.getAttribute('aria-busy') === 'true') return;

    const username =
        document
            .getElementById("registerUsername")
            .value
            .trim();

    const nickname =
        document
            .getElementById("registerNickname")
            .value
            .trim();

    const password =
        document
            .getElementById("registerPassword")
            .value;

    if (!username || !nickname || !password) {

        showToast("请把信息填写完整");

        return;
    }

    setAuthPending(registerForm, true);
    try {

        const response =
            await fetch(
                `${AUTH_API}/register`,
                {
                    method: "POST",

                    headers: {
                        "Content-Type":
                            "application/json"
                    },

                    credentials: "same-origin",

                    body: JSON.stringify({
                        username,
                        nickname,
                        password
                    })
                }
            );

        const data = await readAuthResponse(response);

        if (!response.ok) {

            showToast(
                typeof data === "string"
                    ? data
                    : typeof data?.message === "string"
                        ? data.message
                        : "注册失败"
            );

            return;
        }

        showToast("✨ 注册成功，请登录");

        registerForm.reset();

        registerForm.classList.add("hidden");

        loginForm.classList.remove("hidden");

        document
            .getElementById("loginUsername")
            .value = username;

    } catch (error) {

        console.error(error);

        showToast("无法连接服务器");

    } finally {
        setAuthPending(registerForm, false);
    }

};


// =====================================================
// 登录
// =====================================================

loginForm.onsubmit = async function (e) {

    e.preventDefault();
    if (loginForm.getAttribute('aria-busy') === 'true') return;

    const username =
        document
            .getElementById("loginUsername")
            .value
            .trim();

    const password =
        document
            .getElementById("loginPassword")
            .value;

    setAuthPending(loginForm, true);
    try {

        const response =
            await fetch(
                `${AUTH_API}/login`,
                {
                    method: "POST",

                    headers: {
                        "Content-Type":
                            "application/json"
                    },

                    credentials: "same-origin",

                    body: JSON.stringify({
                        username,
                        password
                    })
                }
            );

        const data = await readAuthResponse(response);

        if (!response.ok) {

            showToast(
                typeof data === "string"
                    ? data
                    : typeof data?.message === "string"
                        ? data.message
                        : "用户名或密码错误"
            );

            return;
        }

        signedInId = data.id;
        try { localStorage.setItem('promisejar.session-event',JSON.stringify({userId:data.id,at:Date.now()})); } catch {}
        const destination = managementScreen();
        location.assign(destination ? location.pathname + location.search : '/beach/');

    } catch (error) {

        console.error(error);

        showToast("无法连接服务器");

    } finally {
        setAuthPending(loginForm, false);
    }

};


// =====================================================
// 页面按钮跳转
// =====================================================

document
    .querySelectorAll("[data-target]")
    .forEach(btn => {

        btn.onclick = () => {

            showScreen(
                btn.dataset.target
            );

        };

    });


// =====================================================
// 获取当前登录用户
// =====================================================

async function checkLogin() {

    try {

        const response =
            await fetch(
                `${AUTH_API}/me`,
                {
                    credentials: "same-origin"
                }
            );

        if (!response.ok) {

            return null;

        }

        const user =
            await response.json();

        signedInId = user.id;
        return user;

    } catch (error) {

        console.error(error);

        return null;

    }

}


// =====================================================
// 加载约定
// =====================================================

async function loadPromises() {

    try {

        const response =
            await fetch(
                API_URL,
                {
                    credentials: "same-origin"
                }
            );

        if (!response.ok) {

            if (response.status === 401) {
                showToast("请先登录");
            } else {
                showToast("获取约定失败");
            }

            return;

        }

        const promises =
            await response.json();

        renderPromises(promises);

    } catch (e) {

        console.error(e);

        showToast("无法连接后端");

    }

}


// =====================================================
// 渲染约定
// =====================================================

function renderPromises(promises) {

    const list =
        document.getElementById(
            "promiseList"
        );

    const count =
        document.getElementById(
            "promiseCount"
        );

    count.textContent =
        `${promises.length} 个约定`;

    list.innerHTML = "";

    if (promises.length === 0) {

        list.innerHTML = `
            <div class="promise-card empty-promise-card">
                <div class="empty-jar" aria-hidden="true">✦</div>
                <p>
                    还没有珍藏的约定。<a href="/beach/?view=chart">展开岁月航图，写下第一个愿望</a>
                </p>
            </div>
        `;

        return;
    }

    promises.slice().reverse().forEach(p => {

        const card =
            document.createElement("div");

        card.className =
            "promise-card";

        card.innerHTML = `

            <h3>
                ${escapeHtml(p.title)}
            </h3>

            <div class="promise-description">
                ${escapeHtml(p.description || "")}
            </div>

            <div class="promise-info">

                ${p.partnerId != null && p.partnerName
                ? `<span>与 ${escapeHtml(p.linkedUserId === signedInId ? p.senderNickname : p.partnerName)} 的约定</span>`
                : ""
            }

                ${p.createdAt ? `<span>许于 ${escapeHtml(formatDateTime(p.createdAt))}</span>` : ""}
                ${p.location
                ? `<span>地点 · ${escapeHtml(p.location)}</span>`
                : ""
            }

                ${p.promiseDate
                ? `<span>约定日期 · ${escapeHtml(p.promiseDate)}</span>`
                : ""
            }

            </div>

            <div class="promise-status">
                ${escapeHtml(getStatusText(p.status))}
            </div>

            <div class="promise-actions">

                <button
                    class="promise-action-btn view-btn"
                    onclick="viewPromise(${p.id})">
                    查看
                </button>

                <button
                    class="promise-action-btn edit-btn"
                    onclick="editPromise(${p.id})">
                    编辑
                </button>

                <button
                    class="promise-action-btn delete-btn"
                    onclick="deletePromise(${p.id})">
                    删除
                </button>

            </div>

        `;

        if (p.linkedUserId != null && p.linkedUserId === signedInId) {
            card.querySelectorAll('.edit-btn,.delete-btn').forEach(button => button.remove());
        }
        list.appendChild(card);

    });

}


// =====================================================
// 查看一个约定
// =====================================================

async function viewPromise(id) {

    try {

        const response =
            await fetch(
                `${API_URL}/${id}`,
                {
                    credentials: "same-origin"
                }
            );

        if (!response.ok) {

            if (response.status === 401) {
                showToast("请先登录");
                return;
            }

            if (response.status === 404) {
                showToast("找不到这个约定");
                return;
            }

            throw new Error("获取约定失败");
        }

        const promise =
            await response.json();

        document
            .getElementById("detailTitle")
            .textContent =
            promise.title || "未命名约定";

        document
            .getElementById("detailDescription")
            .textContent =
            promise.description || "没有填写约定内容";

        const detailPartner = document.getElementById("detailPartner");
        detailPartner.hidden = promise.partnerId == null || !promise.partnerName;
        detailPartner.textContent = detailPartner.hidden ? "" : `与 ${promise.linkedUserId === signedInId ? promise.senderNickname : promise.partnerName} 的约定`;

        document
            .getElementById("detailLocation")
            .textContent =
            promise.location
                ? `地点 · ${promise.location}`
                : "地点 · 未设置";

        document
            .getElementById("detailDate")
            .textContent =
            promise.promiseDate
                ? `约定日期 · ${promise.promiseDate}`
                : "约定日期 · 未设置";

        document
            .getElementById("detailStatus")
            .textContent =
            `状态：${getStatusText(promise.status)}`;

        document
            .getElementById("detailCreatedAt")
            .textContent =
            promise.createdAt
                ? `创建时间：${formatDateTime(promise.createdAt)}`
                : "";

        document
            .getElementById("detailEditBtn")
            .onclick = () => {
                editPromise(promise.id);
            };

        document.getElementById('detailEditBtn').hidden = promise.linkedUserId != null && promise.linkedUserId === signedInId;
        const thanks = document.getElementById('detailThanksBtn');
        thanks.textContent = promise.status === 'COMPLETED' ? '回顾感谢信' : '这个愿望实现了';
        thanks.onclick = async () => {
            if (await WishGratitude.open(id, {readOnly:promise.status === 'COMPLETED'})) {
                location.assign('/beach/?release=1&completed=' + encodeURIComponent(id));
            }
        };
        showScreen("screen-detail");

    } catch (error) {

        console.error(error);

        showToast("无法获取约定");

    }

}


// =====================================================
// 编辑约定
// =====================================================

async function editPromise(id) {

    try {

        const response =
            await fetch(
                `${API_URL}/${id}`,
                {
                    credentials: "same-origin"
                }
            );

        if (!response.ok) {

            showToast("无法获取约定");

            return;
        }

        const promise =
            await response.json();

        document
            .getElementById("editPromiseId")
            .value =
            promise.id;

        document
            .getElementById("editTitle")
            .value =
            promise.title || "";

        document
            .getElementById("editDescription")
            .value =
            promise.description || "";

        document
            .getElementById("editLocation")
            .value =
            promise.location || "";

        document
            .getElementById("editPromiseDate")
            .value =
            promise.promiseDate || "";

        document
            .getElementById("editStatus")
            .value =
            promise.status || "ACTIVE";

        const statusField = document.getElementById("editStatus");
        statusField.querySelector('option[value="COMPLETED"]').disabled = promise.status !== 'COMPLETED';
        statusField.disabled = promise.status === 'COMPLETED' && promise.linkedUserId != null;
        showScreen("screen-edit");

    } catch (error) {

        console.error(error);

        showToast("无法获取约定");

    }

}


// =====================================================
// 提交编辑
// =====================================================

document
    .getElementById("editPromiseForm")
    .onsubmit = async function (e) {

        e.preventDefault();

        const id =
            document
                .getElementById("editPromiseId")
                .value;

        const payload = {

            title:
                document
                    .getElementById("editTitle")
                    .value
                    .trim(),

            description:
                document
                    .getElementById("editDescription")
                    .value
                    .trim(),

            location:
                document
                    .getElementById("editLocation")
                    .value
                    .trim(),

            promiseDate:
                document
                    .getElementById("editPromiseDate")
                    .value,

            status:
                document
                    .getElementById("editStatus")
                    .value

        };

        try {

            const response =
                await fetch(
                    `${API_URL}/${id}`,
                    {
                        method: "PUT",

                        headers: {
                            "Content-Type":
                                "application/json"
                        },

                        credentials:
                            "same-origin",

                        body:
                            JSON.stringify(payload)
                    }
                );

            if (!response.ok) {

                if (response.status === 404) {
                    showToast("找不到这个约定");
                    return;
                }

                throw new Error(
                    "修改约定失败"
                );

            }

            showToast("✨ 约定已经修改");

            setTimeout(() => {

                showScreen("screen-list");

            }, 500);

        } catch (error) {

            console.error(error);

            showToast("修改约定失败");

        }

    };


// =====================================================
// 删除约定
// =====================================================

async function deletePromise(id) {

    const confirmed =
        confirm(
            "确定要删除这个约定吗？\n\n这个约定删除后将无法恢复。"
        );

    if (!confirmed) {

        return;

    }

    try {

        const response =
            await fetch(
                `${API_URL}/${id}`,
                {
                    method: "DELETE",
                    credentials: "same-origin"
                }
            );

        if (!response.ok) {

            if (response.status === 404) {

                showToast("找不到这个约定");

                return;
            }

            throw new Error(
                "删除失败"
            );

        }

        showToast("🗑️ 约定已经删除");

        await loadPromises();

    } catch (error) {

        console.error(error);

        showToast("删除约定失败");

    }

}


// =====================================================
// 格式化时间
// =====================================================

function formatDateTime(dateString) {

    if (!dateString) {
        return "";
    }

    const date =
        new Date(dateString);

    if (Number.isNaN(date.getTime())) {
        return dateString;
    }

    return date.toLocaleString(
        "zh-CN",
        {
            year: "numeric",
            month: "2-digit",
            day: "2-digit",
            hour: "2-digit",
            minute: "2-digit"
        }
    );

}


// =====================================================
// 我的约定对象
// =====================================================

const PARTNER_API = "/api/partners";

let editingPartnerId = null;
const partnerPickerHost = document.querySelector('#partnerForm .account-picker');
const partnerPicker = createAccountPicker(partnerPickerHost, user => {
    document.getElementById('partnerName').value = user.nickname;
});
function refreshPartnerPicker() {
    partnerPickerHost.hidden = editingPartnerId !== null || document.getElementById('partnerType').value !== 'USER';
}
document.getElementById('partnerType').addEventListener('change', refreshPartnerPicker);


// =====================================================
// 对象类型文字
// =====================================================

function getPartnerTypeText(type) {

    const typeMap = {
        USER: "真实用户",
        CHARACTER: "虚拟角色",
        CUSTOM: "自定义对象"
    };

    return typeMap[type] || "其他对象";

}


// =====================================================
// 加载约定对象
// =====================================================

async function loadPartners() {

    const list = document.getElementById("partnerList");
    const count = document.getElementById("partnerCount");

    if (!list || !count) {
        return;
    }

    list.innerHTML = `
        <div class="partner-empty">
            <div class="partner-empty-icon" aria-hidden="true">✧</div>
            <p>正在加载约定对象...</p>
        </div>
    `;

    try {

        const response = await fetch(`${PARTNER_API}/directory`, {
            method: "GET",
            credentials: "same-origin"
        });

        if (!response.ok) {

            if (response.status === 401) {
                showToast("请先登录");
            } else {
                showToast("获取约定对象失败");
            }

            list.innerHTML = `
                <div class="partner-empty">
                    <p>暂时无法获取约定对象，请稍后重试。</p>
                </div>
            `;

            return;
        }

        const partners = await response.json();

        renderPartners(partners);

    } catch (error) {

        console.error("加载约定对象失败：", error);

        showToast("无法连接服务器");

        list.innerHTML = `
            <div class="partner-empty">
                <p>无法连接服务器，请检查后端是否正常运行。</p>
            </div>
        `;

    }

}


// =====================================================
// 渲染约定对象列表
// =====================================================

function renderPartners(partners) {

    const list = document.getElementById("partnerList");
    const count = document.getElementById("partnerCount");

    count.textContent = partners.length + ' 位愿望对象';
    list.replaceChildren();
    if (!partners.length) {
        list.textContent = '愿望篇章待开启。可以先添加一位虚拟角色。';
        return;
    }
    for (const partner of partners) {
        const card = document.createElement('article');
        card.className = 'partner-card';
        const name = escapeHtml(partner.name);
        const identity = partner.accountId != null
            ? '@' + escapeHtml(partner.username)
            : escapeHtml(getPartnerTypeText(partner.type));
        card.innerHTML = `
          <div class="partner-card-main">
            <span class="partner-avatar" aria-hidden="true">${partner.accountId != null ? '✧' : '☾'}</span>
            <div class="partner-card-info"><h3>${name}</h3>
              <span class="directory-identity">${identity}</span>
              <p class="wish-tally">${partner.total ? `你和${name}许下过 ${partner.total} 个愿望，已完成 ${partner.completed} 个。` : '愿望篇章待开启'}</p>
            </div>
          </div>`;
        const actions = document.createElement('div');
        actions.className = 'directory-actions';
        for (const binding of partner.bindings) {
            const group = document.createElement('div');
            group.className = 'partner-card-actions';
            if (partner.accountId != null && (partner.bindings.length > 1 || binding.name !== partner.name)) {
                const alias = document.createElement('small');
                alias.textContent = '备注 · ' + binding.name;
                group.append(alias);
            }
            for (const [action, label] of [['edit', '编辑'], ['delete', '删除']]) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'partner-' + action + '-btn';
                button.dataset.action = action;
                button.dataset.id = binding.id;
                button.textContent = label;
                group.append(button);
            }
            actions.append(group);
        }
        if (partner.accountId != null && !partner.bindings.length) {
            const choose = document.createElement('button');
            choose.className = 'partner-edit-btn';
            choose.type = 'button';
            choose.textContent = '绑定账号';
            choose.addEventListener('click', () => {
                document.getElementById('createPartnerBtn').click();
                document.getElementById('partnerType').value = 'USER';
                refreshPartnerPicker();
                partnerPicker.reset({id:partner.accountId, username:partner.username, nickname:partner.name});
                document.getElementById('partnerName').value = partner.name;
            });
            actions.append(choose);
        }
        card.append(actions);
        list.append(card);
    }
}

// =====================================================
// 打开创建对象表单
// =====================================================

document
    .getElementById("createPartnerBtn")
    .addEventListener("click", function () {

        editingPartnerId = null;

        document.getElementById("partnerForm").reset();

        partnerPicker.reset();
        refreshPartnerPicker();
        document.getElementById("partnerId").value = "";

        document.getElementById("partnerFormTitle").textContent =
            "创建约定对象";

        document.getElementById("savePartnerBtn").textContent =
            "保存对象";

        document.getElementById("partnerType").disabled = false;

        document.getElementById("partnerForm").classList.remove("hidden");

        document.getElementById("partnerName").focus();

    });


// =====================================================
// 取消创建 / 编辑
// =====================================================

document
    .getElementById("cancelPartnerBtn")
    .addEventListener("click", function () {

        editingPartnerId = null;

        document.getElementById("partnerForm").reset();

        document.getElementById("partnerForm").classList.add("hidden");

        document.getElementById("partnerType").disabled = false;

    });


// =====================================================
// 保存约定对象：新增或编辑
// =====================================================

document
    .getElementById("partnerForm")
    .addEventListener("submit", async function (e) {

        e.preventDefault();

        const name = document
            .getElementById("partnerName")
            .value
            .trim();

        const type = document
            .getElementById("partnerType")
            .value;

        if (!name) {

            showToast("请输入对象名称");

            return;
        }

        if (name.length > 100) {

            showToast("名称不能超过100个字符");

            return;
        }

        const isEditing = editingPartnerId !== null;

        const url = isEditing
            ? `${PARTNER_API}/${editingPartnerId}`
            : PARTNER_API;

        const method = isEditing ? "PUT" : "POST";

        if (!isEditing && type === 'USER' && !partnerPicker.value) {
            showToast('请先查找并选中对方的账号');
            return;
        }
        const payload = isEditing
            ? { name }
            : { name, type, linkedUserId: type === 'USER' ? partnerPicker.value.id : null };

        const saveButton = document.getElementById("savePartnerBtn");

        saveButton.disabled = true;

        saveButton.textContent = "正在保存...";

        try {

            const response = await fetch(url, {

                method,

                headers: {
                    "Content-Type": "application/json"
                },

                credentials: "same-origin",

                body: JSON.stringify(payload)

            });

            const data = await response.json().catch(() => ({}));

            if (!response.ok) {

                const message =
                    typeof data === "string"
                        ? data
                        : data.message || "保存约定对象失败";

                showToast(message);

                return;
            }

            showToast(isEditing
                ? "✨ 对象信息已更新"
                : "🌷 已创建约定对象"
            );

            editingPartnerId = null;

            document.getElementById("partnerForm").reset();

            document.getElementById("partnerForm").classList.add("hidden");

            document.getElementById("partnerType").disabled = false;

            await loadPartners();

        } catch (error) {

            console.error("保存约定对象失败：", error);

            showToast("无法连接服务器");

        } finally {

            saveButton.disabled = false;

            saveButton.textContent = isEditing
                ? "保存对象"
                : "保存对象";

        }

    });


// =====================================================
// 对象列表按钮：编辑 / 删除
// =====================================================

document
    .getElementById("partnerList")
    .addEventListener("click", async function (e) {

        const button = e.target.closest("button[data-action]");

        if (!button) {
            return;
        }

        const id = button.dataset.id;

        const action = button.dataset.action;

        if (action === "edit") {

            await editPartner(id);

        } else if (action === "delete") {

            await deletePartner(id);

        }

    });


// =====================================================
// 编辑约定对象
// =====================================================

async function editPartner(id) {

    try {

        const response = await fetch(`${PARTNER_API}/${id}`, {
            method: "GET",
            credentials: "same-origin"
        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {

            showToast(data.message || "无法获取对象信息");

            return;
        }

        editingPartnerId = Number(id);
        refreshPartnerPicker();

        document.getElementById("partnerId").value = data.id;

        document.getElementById("partnerName").value = data.name || "";

        document.getElementById("partnerType").value = data.type || "CUSTOM";

        document.getElementById("partnerType").disabled = true;

        document.getElementById("partnerFormTitle").textContent =
            "编辑约定对象";

        document.getElementById("savePartnerBtn").textContent =
            "保存修改";

        document.getElementById("partnerForm").classList.remove("hidden");

        document.getElementById("partnerName").focus();

        document.getElementById("partnerForm").scrollIntoView({
            behavior: "smooth",
            block: "start"
        });

    } catch (error) {

        console.error("读取对象信息失败：", error);

        showToast("无法连接服务器");

    }

}


// =====================================================
// 删除约定对象
// =====================================================

async function deletePartner(id) {

    const confirmed = confirm(
        "确定要删除这个约定对象吗？\n\n删除后将无法恢复，请谨慎操作。"
    );

    if (!confirmed) {
        return;
    }

    try {

        const response = await fetch(`${PARTNER_API}/${id}`, {

            method: "DELETE",

            credentials: "same-origin"

        });

        const data = await response.json().catch(() => ({}));

        if (!response.ok) {

            showToast(data.message || "删除对象失败");

            return;
        }

        if (editingPartnerId === Number(id)) {

            editingPartnerId = null;

            document.getElementById("partnerForm").reset();

            document.getElementById("partnerForm").classList.add("hidden");

            document.getElementById("partnerType").disabled = false;

        }

        showToast("🗑️ 约定对象已删除");

        await loadPartners();

    } catch (error) {

        console.error("删除对象失败：", error);

        showToast("无法连接服务器");

    }

}


// =====================================================
function managementScreen() {
    const manage = new URLSearchParams(location.search).get('manage');
    if (manage === '1') return 'screen-list';
    if (manage === 'partners') return 'screen-partners';
    if (manage === 'creators') return 'screen-creators';
    return null;
}

document.addEventListener('DOMContentLoaded', async () => {
    const user = await checkLogin();
    const route = new URLSearchParams(location.search);
    const destination = managementScreen();
    document.documentElement.classList.remove('opening-archive');
    if (destination) {
        showScreen(user ? destination : 'screen-auth');
    } else if (user && route.get('intro') !== '1') location.replace('/beach/');
    else if (route.has('next')) showScreen('screen-auth');
});
