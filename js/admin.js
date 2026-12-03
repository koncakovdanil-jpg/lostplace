
document.addEventListener("DOMContentLoaded", async () => {

    // Проверка прав администратора
    try {
        const response = await fetch("/api/admin/check");

        if (!response.ok) {
            window.location.href = "login.html";
            return;
        }

    } catch (error) {
        console.error("Ошибка проверки администратора:", error);

        alert("Не удалось проверить доступ к админ-панели.");
        return;
    }


    // Переключение разделов
    const navItems = document.querySelectorAll(".nav-item");
    const sections = document.querySelectorAll(".admin-section");

    navItems.forEach(button => {

        button.addEventListener("click", () => {

            const sectionId = button.dataset.section;

            // Убираем активное состояние у всех кнопок
            navItems.forEach(item => {
                item.classList.remove("active");
            });

            // Активируем выбранную кнопку
            button.classList.add("active");

            // Скрываем все разделы
            sections.forEach(section => {
                section.classList.remove("active");
            });

            // Показываем выбранный раздел
            const selectedSection = document.getElementById(sectionId);

            if (selectedSection) {
                selectedSection.classList.add("active");
            }

            // Загружаем обращения при открытии поддержки
if (sectionId === "support") {
    loadAdminSupportTickets();
}

        });

    });

async function loadAdminStats() {
    try {
        const response = await fetch("/api/admin/stats");

        if (!response.ok) {
            throw new Error("Не удалось загрузить статистику");
        }

        const stats = await response.json();

        document.getElementById("statPlaces").textContent = stats.places;
        document.getElementById("statUsers").textContent = stats.users;
        document.getElementById("statCategories").textContent = stats.categories;
        document.getElementById("statCountries").textContent = stats.countries;

    } catch (error) {
        console.error("Ошибка статистики:", error);
    }
}

loadAdminStats();

// ===== Загрузка пользователей =====

let adminUsers = [];

async function loadAdminUsers() {
    const table = document.getElementById("usersTable");

    try {
        const response = await fetch("/api/admin/users");

        if (!response.ok) {
            throw new Error("Ошибка загрузки пользователей");
        }

        adminUsers = await response.json();

        renderAdminUsers(adminUsers);

    } catch (error) {
        console.error("Ошибка загрузки пользователей:", error);

        table.innerHTML = `
            <tr>
                <td colspan="6">Не удалось загрузить пользователей</td>
            </tr>
        `;
    }
}

// Отображение пользователей в таблице
function renderAdminUsers(users) {
    const table = document.getElementById("usersTable");

    table.innerHTML = "";

    if (users.length === 0) {
        table.innerHTML = `
            <tr>
                <td colspan="6">Пользователи не найдены</td>
            </tr>
        `;
        return;
    }

    users.forEach(user => {
        const row = document.createElement("tr");

        row.innerHTML = `
            <td>${user.id}</td>
            <td>${escapeAdminHTML(user.display_name || "Без имени")}</td>
            <td>${escapeAdminHTML(user.email)}</td>
            <td>${escapeAdminHTML(user.role)}</td>
            <td>
                ${user.is_active ? "Активен" : "Заблокирован"}
            </td>
            <td class="actions-cell">
    <button class="user-info-btn" data-id="${user.id}">
        Подробнее
    </button>

    ${
        user.role !== "admin"
            ? `
                <button
                    class="user-status-btn"
                    data-id="${user.id}"
                    data-active="${user.is_active}"
                >
                    ${user.is_active ? "Заблокировать" : "Разблокировать"}
                </button>
            `
            : ""
    }
</td>
        `;

        table.appendChild(row);
    });
}

loadAdminUsers();

// Поиск пользователей
const userSearch = document.getElementById("userSearch");

userSearch.addEventListener("input", () => {
    const query = userSearch.value.toLowerCase().trim();

    const filteredUsers = adminUsers.filter(user =>
        String(user.id).includes(query) ||
        (user.display_name || "").toLowerCase().includes(query) ||
        (user.email || "").toLowerCase().includes(query) ||
        (user.role || "").toLowerCase().includes(query)
    );

    renderAdminUsers(filteredUsers);
});

// ===== Просмотр информации о пользователе =====
// ===== Действия с пользователями =====

const userInfoModal = document.getElementById("userInfoModal");
const closeUserInfoModal = document.getElementById("closeUserInfoModal");

document.getElementById("usersTable").addEventListener("click", async event => {

    // ===== БЛОКИРОВКА / РАЗБЛОКИРОВКА =====

    const statusButton = event.target.closest(".user-status-btn");

    if (statusButton) {
        const userId = statusButton.dataset.id;
        const isActive = statusButton.dataset.active === "true";

        const action = isActive ? "заблокировать" : "разблокировать";

        if (!confirm(`Вы действительно хотите ${action} этого пользователя?`)) {
            return;
        }

        try {
            const response = await fetch(`/api/admin/users/${userId}/status`, {
                method: "PATCH",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({
                    is_active: !isActive
                })
            });

            const result = await response.json();

            if (!response.ok) {
                throw new Error(result.message || "Ошибка изменения статуса");
            }

            alert(result.message);

            await loadAdminUsers();
            await loadAdminStats();

        } catch (error) {
            console.error("Ошибка изменения статуса:", error);
            alert(error.message);
        }

        return;
    }

    // ===== ПРОСМОТР ИНФОРМАЦИИ =====

    const button = event.target.closest(".user-info-btn");

    if (!button) return;

    const userId = button.dataset.id;

    const user = adminUsers.find(item => String(item.id) === String(userId));

    if (!user) return;

    document.getElementById("userInfoId").textContent = user.id;
    document.getElementById("userInfoName").textContent = user.display_name || "Без имени";
    document.getElementById("userInfoEmail").textContent = user.email;
    document.getElementById("userInfoRole").textContent = user.role;

    document.getElementById("userInfoStatus").textContent =
        user.is_active ? "Активен" : "Заблокирован";

    document.getElementById("userInfoDate").textContent =
        user.created_at
            ? new Date(user.created_at).toLocaleDateString("ru-RU")
            : "Не указана";

    document.getElementById("userInfoAvatar").textContent =
        (user.display_name || "U").charAt(0).toUpperCase();

    userInfoModal.classList.add("active");
});

// Закрытие окна
closeUserInfoModal.addEventListener("click", () => {
    userInfoModal.classList.remove("active");
});

// Закрытие при нажатии на фон
userInfoModal.addEventListener("click", event => {
    if (event.target === userInfoModal) {
        userInfoModal.classList.remove("active");
    }
});
// Загрузка списка мест
async function loadAdminPlaces() {
    const table = document.getElementById("placesTable");

    try {
        const response = await fetch("/api/admin/places");

        if (!response.ok) {
            throw new Error("Ошибка загрузки мест");
        }

        const places = await response.json();

        table.innerHTML = "";

        if (places.length === 0) {
            table.innerHTML = `
                <tr>
                    <td colspan="4">Места пока не добавлены</td>
                </tr>
            `;
            return;
        }

        places.forEach(place => {
            const row = document.createElement("tr");

            row.innerHTML = `
    <td>${place.id}</td>
    <td>${escapeAdminHTML(place.title)}</td>
    <td>${escapeAdminHTML(place.country || "Не указана")}</td>
    <td>${escapeAdminHTML(place.category || "Не указана")}</td>
    <td class="actions-cell">
        <button class="edit-btn" data-id="${place.id}">
            Редактировать
        </button>
        <button class="delete-btn" data-id="${place.id}">
            Удалить
        </button>
    </td>
`;

            table.appendChild(row);
        });

    } catch (error) {
        console.error("Ошибка загрузки мест:", error);
        table.innerHTML = `
            <tr>
                <td colspan="4">Не удалось загрузить места</td>
            </tr>
        `;
    }
}

// Защита текста от вставки HTML
function escapeAdminHTML(value = "") {
    return String(value).replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

loadAdminPlaces();

// Обработчик кнопок редактирования и удаления
document.getElementById("placesTable").addEventListener("click", async event => {

    // ===== УДАЛЕНИЕ =====
    const deleteButton = event.target.closest(".delete-btn");

    if (deleteButton) {
        const placeId = deleteButton.dataset.id;

        if (!confirm("Вы действительно хотите удалить это место? Все связанные данные также будут удалены.")) {
            return;
        }

        try {
            const response = await fetch(`/api/admin/places/${placeId}`, {
                method: "DELETE"
            });

            const text = await response.text();

let data;

try {
    data = JSON.parse(text);
} catch (error) {
    console.error("Ответ сервера вместо JSON:", text);

    throw new Error(
        `Сервер вернул не JSON. Код: ${response.status}. Проверь консоль.`
    );
}

if (!response.ok) {
    throw new Error(data.message || "Ошибка удаления");
}

            alert("Место успешно удалено!");

            await loadAdminPlaces();
            await loadAdminStats();

        } catch (error) {
            console.error("Ошибка удаления:", error);
            alert(error.message || "Не удалось удалить место");
        }

        return;
    }

    // ===== РЕДАКТИРОВАНИЕ =====
    const button = event.target.closest(".edit-btn");

    if (!button) return;

    const id = button.dataset.id;

    try {
        const response = await fetch("/api/admin/places");

        if (!response.ok) {
            throw new Error("Не удалось загрузить места");
        }

        const places = await response.json();
        const place = places.find(item => String(item.id) === String(id));

        if (!place) {
            alert("Место не найдено");
            return;
        }

        await loadDirectories();

        editingPlaceId = place.id;

        addPlaceForm.elements.title.value = place.title || "";
        addPlaceForm.elements.country_id.value = place.country_id || "";
        addPlaceForm.elements.category_id.value = place.category_id || "";
        addPlaceForm.elements.description.value = place.description || "";
        addPlaceForm.elements.history.value = place.history || "";
        addPlaceForm.elements.founded_year.value = place.founded_year || "";
        addPlaceForm.elements.abandoned_year.value = place.abandoned_year || "";
        addPlaceForm.elements.latitude.value = place.latitude ?? "";
        addPlaceForm.elements.longitude.value = place.longitude ?? "";


        modalTitle.textContent = "Редактировать место";
        submitPlaceBtn.textContent = "Сохранить изменения";

        addPlaceModal.classList.add("active");

    } catch (error) {
        console.error("Ошибка редактирования:", error);
        alert("Не удалось открыть место для редактирования.");
    }
});

// Поиск мест
const placeSearch = document.getElementById("placeSearch");

placeSearch.addEventListener("input", async () => {
    const query = placeSearch.value.toLowerCase().trim();

    try {
        const response = await fetch("/api/admin/places");
        const places = await response.json();

        const filteredPlaces = places.filter(place =>
            String(place.id).includes(query) ||
            (place.title || "").toLowerCase().includes(query) ||
            (place.country || "").toLowerCase().includes(query) ||
            (place.category || "").toLowerCase().includes(query)
        );

        const table = document.getElementById("placesTable");
        table.innerHTML = "";

        if (filteredPlaces.length === 0) {
            table.innerHTML = `
                <tr>
                    <td colspan="4">Ничего не найдено</td>
                </tr>
            `;
            return;
        }

        filteredPlaces.forEach(place => {
            const row = document.createElement("tr");

            row.innerHTML = `
    <td>${place.id}</td>
    <td>${escapeAdminHTML(place.title)}</td>
    <td>${escapeAdminHTML(place.country || "Не указана")}</td>
    <td>${escapeAdminHTML(place.category || "Не указана")}</td>
    <td class="actions-cell">
        <button class="edit-btn" data-id="${place.id}">
            Редактировать
        </button>
        <button class="delete-btn" data-id="${place.id}">
            Удалить
        </button>
    </td>
    
`;
table.appendChild(row);
        });

    } catch (error) {
        console.error("Ошибка поиска:", error);
    }
});
// ===== Форма добавления места =====

const addPlaceModal = document.getElementById("addPlaceModal");
const addPlaceBtn = document.getElementById("addPlaceBtn");
const closePlaceModal = document.getElementById("closePlaceModal");
const addPlaceForm = document.getElementById("addPlaceForm");
// Предпросмотр фотографии места
const placeImageInput = document.getElementById("placeImage");
const placeImagePreview = document.getElementById("placeImagePreview");

placeImageInput.addEventListener("change", () => {
    const file = placeImageInput.files[0];

    if (!file) {
        placeImagePreview.innerHTML = "<span>ПРЕДПРОСМОТР ФОТОГРАФИИ</span>";
        return;
    }

    if (!file.type.startsWith("image/")) {
        alert("Выберите файл изображения.");
        placeImageInput.value = "";
        return;
    }

    const imageUrl = URL.createObjectURL(file);

    placeImagePreview.innerHTML = `
        <img src="${imageUrl}" alt="Предпросмотр фотографии">
    `;
});

let editingPlaceId = null;

const modalTitle = addPlaceModal.querySelector(".modal-header h2");
const submitPlaceBtn = addPlaceForm.querySelector('button[type="submit"]');

// Открытие окна
addPlaceBtn.addEventListener("click", async () => {
    addPlaceModal.classList.add("active");
    await loadDirectories();
});

// Закрытие окна
closePlaceModal.addEventListener("click", () => {
    addPlaceModal.classList.remove("active");
});

// Закрытие при клике на фон
addPlaceModal.addEventListener("click", event => {
    if (event.target === addPlaceModal) {
        addPlaceModal.classList.remove("active");
    }
});

// Загрузка стран и категорий
async function loadDirectories() {
    try {
        const response = await fetch("/api/admin/directories");

        if (!response.ok) {
            throw new Error("Ошибка загрузки справочников");
        }

        const data = await response.json();

        const countrySelect = document.getElementById("placeCountry");
        const categorySelect = document.getElementById("placeCategory");

        countrySelect.innerHTML = '<option value="">Выберите страну</option>';
        categorySelect.innerHTML = '<option value="">Выберите категорию</option>';

        data.countries.forEach(country => {
            countrySelect.innerHTML += `
                <option value="${country.id}">
                    ${escapeAdminHTML(country.name)}
                </option>
            `;
        });

        data.categories.forEach(category => {
            categorySelect.innerHTML += `
                <option value="${category.id}">
                    ${escapeAdminHTML(category.name)}
                </option>
            `;
        });

    } catch (error) {
        console.error("Ошибка загрузки справочников:", error);
        alert("Не удалось загрузить страны и категории.");
    }
}
// ===== ОТОБРАЖЕНИЕ СПРАВОЧНИКОВ =====

let adminCategories = [];
let adminCountries = [];

async function loadAdminDirectories() {
    try {
        const response = await fetch("/api/admin/directories");

        if (!response.ok) {
            throw new Error("Ошибка загрузки справочников");
        }

        const data = await response.json();

        adminCategories = data.categories;
        adminCountries = data.countries;

        renderAdminDirectories();

    } catch (error) {
        console.error("Ошибка загрузки справочников:", error);

        document.getElementById("categoriesList").textContent =
            "Не удалось загрузить категории";

        document.getElementById("countriesList").textContent =
            "Не удалось загрузить страны";
    }
}

// Отображение категорий и стран
function renderAdminDirectories() {
    const categoriesList = document.getElementById("categoriesList");
    const countriesList = document.getElementById("countriesList");

    categoriesList.innerHTML = "";
    countriesList.innerHTML = "";

    if (adminCategories.length === 0) {
        categoriesList.textContent = "Категорий пока нет";
    }

    if (adminCountries.length === 0) {
        countriesList.textContent = "Стран пока нет";
    }

    adminCategories.forEach(category => {
        categoriesList.innerHTML += `
            <div class="directory-item">
                <span class="directory-name">
                    ${escapeAdminHTML(category.name)}
                </span>

                <div class="directory-actions">
                    <button class="directory-edit"
                        data-type="category"
                        data-id="${category.id}">
                        Изменить
                    </button>

                    <button class="directory-delete"
                        data-type="category"
                        data-id="${category.id}">
                        Удалить
                    </button>
                </div>
            </div>
        `;
    });

    adminCountries.forEach(country => {
        countriesList.innerHTML += `
            <div class="directory-item">
                <span class="directory-name">
                    ${escapeAdminHTML(country.name)}
                </span>

                <div class="directory-actions">
                    <button class="directory-edit"
                        data-type="country"
                        data-id="${country.id}">
                        Изменить
                    </button>

                    <button class="directory-delete"
                        data-type="country"
                        data-id="${country.id}">
                        Удалить
                    </button>
                </div>
            </div>
        `;
    });
}

loadAdminDirectories();
// ===== ОТКРЫТИЕ ОКНА СПРАВОЧНИКОВ =====

const directoryModal = document.getElementById("directoryModal");
const directoryForm = document.getElementById("directoryForm");

const directoryModalTitle = document.getElementById("directoryModalTitle");
const directoryName = document.getElementById("directoryName");
const directorySubmitBtn = document.getElementById("directorySubmitBtn");

let editingDirectoryType = null;
let editingDirectoryId = null;

// Добавление категории
document.getElementById("addCategoryBtn").addEventListener("click", () => {
    editingDirectoryType = "category";
    editingDirectoryId = null;

    directoryModalTitle.textContent = "Добавить категорию";
    directoryName.value = "";
    directoryName.placeholder = "Введите название категории";
    directorySubmitBtn.textContent = "Добавить";

    directoryModal.classList.add("active");
});

// Добавление страны
document.getElementById("addCountryBtn").addEventListener("click", () => {
    editingDirectoryType = "country";
    editingDirectoryId = null;

    directoryModalTitle.textContent = "Добавить страну";
    directoryName.value = "";
    directoryName.placeholder = "Введите название страны";
    directorySubmitBtn.textContent = "Добавить";

    directoryModal.classList.add("active");
});

// Закрытие окна
document.getElementById("closeDirectoryModal").addEventListener("click", () => {
    directoryModal.classList.remove("active");
});

// Закрытие по нажатию на фон
directoryModal.addEventListener("click", event => {
    if (event.target === directoryModal) {
        directoryModal.classList.remove("active");
    }
});
// ===== СОХРАНЕНИЕ КАТЕГОРИИ ИЛИ СТРАНЫ =====

directoryForm.addEventListener("submit", async event => {
    event.preventDefault();

    const name = directoryName.value.trim();

    if (!name) {
        alert("Введите название");
        return;
    }

    const type = editingDirectoryType;
    const url = editingDirectoryId
        ? `/api/admin/${type === "category" ? "categories" : "countries"}/${editingDirectoryId}`
        : `/api/admin/${type === "category" ? "categories" : "countries"}`;

    try {
        const response = await fetch(url, {
            method: editingDirectoryId ? "PUT" : "POST",
            headers: {
                "Content-Type": "application/json"
            },
            body: JSON.stringify({ name })
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || result.error || "Не удалось сохранить элемент");
        }

        alert(editingDirectoryId
            ? "Изменения сохранены!"
            : "Элемент успешно добавлен!");

        directoryModal.classList.remove("active");
        directoryForm.reset();

        editingDirectoryId = null;
        editingDirectoryType = null;

        await loadAdminDirectories();
        await loadAdminStats();
        await loadDirectories();

    } catch (error) {
        console.error("Ошибка сохранения справочника:", error);
        alert(error.message);
    }
});
// ===== РЕДАКТИРОВАНИЕ СПРАВОЧНИКОВ =====

document.addEventListener("click", event => {
    const button = event.target.closest(".directory-edit");

    if (!button) return;

    const type = button.dataset.type;
    const id = Number(button.dataset.id);

    const items = type === "category"
        ? adminCategories
        : adminCountries;

    const item = items.find(element => element.id === id);

    if (!item) {
        alert("Элемент не найден");
        return;
    }

    editingDirectoryType = type;
    editingDirectoryId = id;

    directoryModalTitle.textContent = type === "category"
        ? "Редактировать категорию"
        : "Редактировать страну";

    directoryName.placeholder = "Введите новое название";
    directoryName.value = item.name;
    directorySubmitBtn.textContent = "Сохранить изменения";

    directoryModal.classList.add("active");
});
// ===== УДАЛЕНИЕ СПРАВОЧНИКОВ =====

document.addEventListener("click", async event => {
    const button = event.target.closest(".directory-delete");

    if (!button) return;

    const type = button.dataset.type;
    const id = button.dataset.id;

    const itemName = type === "category"
        ? adminCategories.find(item => String(item.id) === id)?.name
        : adminCountries.find(item => String(item.id) === id)?.name;

    if (!confirm(`Удалить "${itemName}"?`)) {
        return;
    }

    const endpoint = type === "category"
        ? "categories"
        : "countries";

    try {
        const response = await fetch(`/api/admin/${endpoint}/${id}`, {
            method: "DELETE"
        });

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.message || result.error || "Не удалось удалить элемент");
        }

        alert("Элемент успешно удалён!");

        await loadAdminDirectories();
        await loadAdminStats();
        await loadDirectories();

    } catch (error) {
        console.error("Ошибка удаления справочника:", error);
        alert(error.message);
    }
});
// Сохранение нового места
addPlaceForm.addEventListener("submit", async event => {
    event.preventDefault();

    const formData = new FormData(addPlaceForm);

    try {
        const response = await fetch(
    editingPlaceId
        ? `/api/admin/places/${editingPlaceId}`
        : "/api/admin/places",
    {
        method: editingPlaceId ? "PUT" : "POST",
        body: formData
    }
);

        const result = await response.json();

        if (!response.ok) {
            throw new Error(result.error || "Ошибка добавления места");
        }

        alert(editingPlaceId ? "Место успешно изменено!" : "Место успешно добавлено!");

addPlaceForm.reset();
addPlaceModal.classList.remove("active");

editingPlaceId = null;
modalTitle.textContent = "Добавить новое место";
submitPlaceBtn.textContent = "Сохранить место";

        await loadAdminPlaces();
        await loadAdminStats();

        

    } catch (error) {
        console.error("Ошибка добавления:", error);
        alert(error.message);
    }
});
});

// ==============================
// ADMIN SUPPORT
// ==============================

let adminCurrentTicketId = null;

async function loadAdminSupportTickets() {
    const list = document.getElementById("adminTicketsList");
    if (!list) return;

    try {
        const response = await fetch("/api/admin/support/tickets");

        if (!response.ok) {
            throw new Error("Не удалось загрузить обращения");
        }

        const tickets = await response.json();

        if (!tickets.length) {
            list.innerHTML = `
                <p class="support-loading">Обращений пока нет.</p>
            `;
            return;
        }

        list.innerHTML = tickets.map(ticket => `
            <div class="support-ticket-item ${adminCurrentTicketId === ticket.id ? "active" : ""}"
                 onclick="openAdminSupportTicket(${ticket.id})">

                <h4>${escapeAdminSupportHTML(ticket.subject)}</h4>

                <p>${escapeAdminSupportHTML(ticket.display_name || "Пользователь")}</p>

                <span>${escapeAdminSupportHTML(ticket.status)}</span>

            </div>
        `).join("");

    } catch (error) {
        console.error("Ошибка поддержки:", error);
        list.innerHTML = `<p class="support-loading">Ошибка загрузки обращений.</p>`;
    }
}

async function openAdminSupportTicket(ticketId) {
    adminCurrentTicketId = ticketId;

    const empty = document.getElementById("adminSupportEmpty");
    const chat = document.getElementById("adminSupportChat");

    empty.classList.add("hidden");
    chat.classList.remove("hidden");

    await loadAdminSupportMessages(ticketId);
    await loadAdminSupportTickets();
}

async function loadAdminSupportMessages(ticketId) {
    try {
        const response = await fetch(`/api/support/tickets/${ticketId}/messages`);

        if (!response.ok) {
            throw new Error("Не удалось загрузить сообщения");
        }

        const messages = await response.json();

        const container = document.getElementById("adminSupportMessages");

        container.innerHTML = messages.map(message => `
            <div class="support-message ${message.sender_role === "admin" ? "admin" : "user"}">
                <strong>
                    ${message.sender_role === "admin" ? "Администратор" : "Пользователь"}
                </strong>

                <p>${escapeAdminSupportHTML(message.message)}</p>
            </div>
        `).join("");

        container.scrollTop = container.scrollHeight;

    } catch (error) {
        console.error("Ошибка сообщений:", error);
    }
}

async function sendAdminSupportMessage(event) {
    event.preventDefault();

    if (!adminCurrentTicketId) return;

    const input = document.getElementById("adminSupportMessageInput");
    const message = input.value.trim();

    if (!message) return;

    try {
        const response = await fetch(
            `/api/admin/support/tickets/${adminCurrentTicketId}/messages`,
            {
                method: "POST",
                headers: {
                    "Content-Type": "application/json"
                },
                body: JSON.stringify({ message })
            }
        );

        if (!response.ok) {
            throw new Error("Не удалось отправить ответ");
        }

        input.value = "";

        await loadAdminSupportMessages(adminCurrentTicketId);

    } catch (error) {
        console.error("Ошибка отправки:", error);
        alert("Не удалось отправить ответ.");
    }
}

function escapeAdminSupportHTML(value) {
    return String(value ?? "").replace(/[&<>"']/g, char => ({
        "&": "&amp;",
        "<": "&lt;",
        ">": "&gt;",
        '"': "&quot;",
        "'": "&#039;"
    })[char]);
}

const adminSupportForm = document.getElementById("adminSupportMessageForm");

if (adminSupportForm) {
    adminSupportForm.addEventListener("submit", sendAdminSupportMessage);
}