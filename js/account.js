import { createElement, readStoredValue, writeStoredValue, showToast } from "./utils.js";

const usersStorageKey = "wrestlingHubUsers";
const sessionStorageKey = "wrestlingHubSession";

function readUsers() {
  try {
    const users = JSON.parse(readStoredValue(usersStorageKey, "[]"));
    // Повреждённые записи пропускаются, чтобы вход не падал.
    return Array.isArray(users)
      ? users.filter((user) => user && [user.email, user.name, user.hash].every((value) => typeof value === "string") && /^([0-9a-f]{2})+$/.test(user.salt))
      : [];
  } catch {
    return [];
  }
}

function toHex(bytes) {
  return [...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

async function hashPassword(password, saltHex) {
  const salt = Uint8Array.from(saltHex.match(/../g).map((pair) => parseInt(pair, 16)));
  const key = await crypto.subtle.importKey("raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", salt, iterations: 210000, hash: "SHA-256" }, key, 256);
  return toHex(bits);
}

function currentUser() {
  const email = readStoredValue(sessionStorageKey, "");
  return readUsers().find((user) => user.email === email) ?? null;
}

export function initializeAccount() {
  let actions = document.querySelector(".header-actions");
  if (!actions) {
    const header = document.querySelector(".site-header");
    if (!header) return;
    actions = createElement("div", undefined, "header-actions");
    const theme = document.getElementById("theme-toggle");
    if (theme) actions.append(theme);
    header.append(actions);
  }

  const button = createElement("button", "Войти", "header-button");
  button.id = "account-open";
  button.type = "button";
  button.setAttribute("aria-haspopup", "dialog");
  actions.prepend(button);

  const dialog = createElement("dialog", undefined, "registration-dialog");
  dialog.setAttribute("aria-labelledby", "account-title");
  document.body.append(dialog);

  function refreshButton() {
    const user = currentUser();
    button.textContent = user ? `Аккаунт: ${user.name}` : "Войти";
  }

  function field(id, label, type, attributes = {}) {
    const wrapper = createElement("div", undefined, "form-field");
    const labelElement = createElement("label", label);
    labelElement.htmlFor = id;
    const input = createElement("input");
    input.id = id;
    input.name = id;
    input.type = type;
    Object.entries(attributes).forEach(([name, value]) => input.setAttribute(name, value));
    wrapper.append(labelElement, input);
    return wrapper;
  }

  function render(mode) {
    const user = currentUser();
    const form = createElement("form", undefined, "registration-form");
    const header = createElement("div", undefined, "registration-dialog__header");
    const title = createElement("h2", user ? "Мой аккаунт" : mode === "login" ? "Вход" : "Регистрация");
    title.id = "account-title";
    const close = createElement("button", "Закрыть", "registration-dialog__close");
    close.type = "button";
    close.addEventListener("click", () => dialog.close());
    header.append(title, close);
    const status = createElement("p", undefined, "registration-form__status");
    status.setAttribute("aria-live", "polite");
    const note = createElement(
      "p",
      "Демо-режим: данные хранятся только в этом браузере (LocalStorage). Пароль хранится в виде соли и PBKDF2-хэша, но без сервера это не заменяет настоящую авторизацию.",
      "account-note"
    );
    form.append(header);

    if (user) {
      form.append(field("account-name", "Имя", "text", { minlength: 2, maxlength: 50, required: "", value: user.name }));
      const email = createElement("p", `Email: ${user.email}`);
      const save = createElement("button", "Сохранить имя");
      save.type = "submit";
      const logout = createElement("button", "Выйти");
      logout.type = "button";
      logout.addEventListener("click", () => {
        writeStoredValue(sessionStorageKey, "");
        refreshButton();
        dialog.close();
        showToast("Вы вышли из аккаунта");
      });
      form.append(email, status, save, document.createTextNode(" "), logout, note);
      form.addEventListener("submit", (event) => {
        event.preventDefault();
        if (!form.reportValidity()) return;
        const name = form.elements["account-name"].value.trim();
        const users = readUsers().map((entry) => (entry.email === user.email ? { ...entry, name } : entry));
        if (!writeStoredValue(usersStorageKey, JSON.stringify(users))) return showToast("Браузер не дал сохранить имя", "error");
        refreshButton();
        showToast("Имя обновлено");
      });
    } else {
      if (mode === "register") form.append(field("account-name", "Имя", "text", { minlength: 2, maxlength: 50, required: "", autocomplete: "name" }));
      form.append(
        field("account-email", "Email", "email", { maxlength: 254, required: "", autocomplete: "email" }),
        field("account-password", "Пароль", "password", { minlength: 8, maxlength: 128, required: "", autocomplete: mode === "login" ? "current-password" : "new-password" })
      );
      const submit = createElement("button", mode === "login" ? "Войти" : "Создать аккаунт");
      submit.type = "submit";
      const switcher = createElement("button", mode === "login" ? "Нет аккаунта? Регистрация" : "Уже есть аккаунт? Войти", "account-switch");
      switcher.type = "button";
      switcher.addEventListener("click", () => render(mode === "login" ? "register" : "login"));
      form.append(status, submit, switcher, note);
      form.addEventListener("submit", async (event) => {
        event.preventDefault();
        if (!form.reportValidity()) return;
        if (!globalThis.crypto?.subtle) {
          status.textContent = "Хэширование недоступно: откройте сайт через HTTPS или localhost.";
          showToast("Не удалось выполнить действие", "error");
          return;
        }
        if (submit.disabled) return;
        submit.disabled = true;
        try {
          await submitCredentials();
        } catch (error) {
          console.error(error);
          status.textContent = "Не удалось выполнить действие. Попробуйте ещё раз.";
          showToast("Ошибка аккаунта", "error");
        } finally {
          submit.disabled = false;
        }
      });

      async function submitCredentials() {
        const email = form.elements["account-email"].value.trim().toLowerCase();
        const password = form.elements["account-password"].value;
        const users = readUsers();
        const existing = users.find((entry) => entry.email === email);
        const storageFailed = () => {
          status.textContent = "Браузер не разрешает сохранять данные, поэтому аккаунт недоступен.";
          showToast("Не удалось сохранить", "error");
        };
        if (mode === "register") {
          if (existing) {
            status.textContent = "Аккаунт с таким email уже есть.";
            showToast("Email уже зарегистрирован", "error");
            return;
          }
          const salt = toHex(crypto.getRandomValues(new Uint8Array(16)));
          const name = form.elements["account-name"].value.trim();
          users.push({ email, name, salt, hash: await hashPassword(password, salt) });
          if (!writeStoredValue(usersStorageKey, JSON.stringify(users)) || !writeStoredValue(sessionStorageKey, email)) return storageFailed();
          showToast("Аккаунт создан в демо-режиме");
        } else {
          if (!existing || (await hashPassword(password, existing.salt)) !== existing.hash) {
            status.textContent = "Неверный email или пароль.";
            showToast("Не удалось войти", "error");
            return;
          }
          if (!writeStoredValue(sessionStorageKey, email)) return storageFailed();
          showToast("Вы вошли в аккаунт");
        }
        refreshButton();
        dialog.close();
      }
    }
    dialog.replaceChildren(form);
  }

  button.addEventListener("click", () => {
    render(currentUser() ? "profile" : "login");
    dialog.showModal();
  });
  dialog.addEventListener("click", (event) => {
    if (event.target === dialog) dialog.close();
  });
  refreshButton();
}
